//! The internal links a module writes out, for the build's broken-link check: a literal
//! `href` on `<a>`, `<area>` or a component, the path given to `navigate()`, `prefetch()`,
//! `router.push()` or `router.replace()`, and every Markdown link.
//!
//! Only paths from the site root (`/about`) are listed. A URL built at run time, a
//! relative one and one on another site cannot be checked against the app's pages.

use std::collections::{HashMap, HashSet, VecDeque};
use std::path::Path;

use oxc::ast::ast::{
    Argument, CallExpression, Expression, ImportDeclarationSpecifier, JSXAttributeItem, JSXAttributeName, JSXAttributeValue,
    JSXElementName, JSXOpeningElement, Statement,
};
use oxc::ast_visit::{walk, Visit};

use crate::mdx::{markdown_links, mdx_to_jsx};
use crate::parse::ParseSession;

/// One link: the URL as written, and its 1-based position in the source file.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SourceLink {
    pub url: String,
    pub line: usize,
    pub column: usize,
}

/// The internal links of the module at `path`, in source order. A module that does not
/// parse has none: compiling it reports the error.
pub fn links(path: &Path, source: &str) -> Vec<SourceLink> {
    let markdown = path.extension().is_some_and(|e| e == "mdx" || e == "md");
    let mut found: Vec<(String, usize)> = if markdown {
        let Ok(jsx) = mdx_to_jsx(source, &path.to_string_lossy()) else { return Vec::new() };
        // The JSX holds every link, but its offsets are not the file's: take those from
        // the Markdown tree, else from where the URL is first written.
        let mut offsets: HashMap<String, VecDeque<usize>> = HashMap::new();
        for (url, offset) in markdown_links(source) {
            offsets.entry(url).or_default().push_back(offset);
        }
        scan(path, &jsx)
            .into_iter()
            .map(|(url, _)| {
                let known = offsets.get_mut(&url).and_then(VecDeque::pop_front);
                let offset = known.or_else(|| source.find(&url)).unwrap_or(0);
                (url, offset)
            })
            .collect()
    } else {
        scan(path, source)
    };
    found.sort_by_key(|(_, offset)| *offset);
    found
        .into_iter()
        .map(|(url, offset)| {
            let before = source.get(..offset).unwrap_or("");
            let line_start = before.rfind('\n').map_or(0, |i| i + 1);
            SourceLink {
                url,
                line: before.matches('\n').count() + 1,
                column: before[line_start..].chars().count() + 1,
            }
        })
        .collect()
}

fn is_internal(url: &str) -> bool {
    url.starts_with('/') && !url.starts_with("//")
}

fn scan(path: &Path, source: &str) -> Vec<(String, usize)> {
    let session = ParseSession::new();
    let parsed = session.parse(path, source);
    if !parsed.is_clean() {
        return Vec::new();
    }
    let mut finder = Finder::default();
    for stmt in &parsed.program.body {
        let Statement::ImportDeclaration(decl) = stmt else { continue };
        if !matches!(decl.source.value.as_str(), "@opentf/afw" | "@opentf/afw/runtime") {
            continue;
        }
        for spec in decl.specifiers.iter().flatten() {
            let ImportDeclarationSpecifier::ImportSpecifier(s) = spec else { continue };
            let local = s.local.name.as_str().to_string();
            match s.imported.name().as_str() {
                "navigate" | "prefetch" => finder.functions.insert(local),
                "router" => finder.routers.insert(local),
                _ => false,
            };
        }
    }
    finder.visit_program(&parsed.program);
    finder.found
}

#[derive(Default)]
struct Finder {
    /// Local names of `navigate` / `prefetch`, and of `router`.
    functions: HashSet<String>,
    routers: HashSet<String>,
    found: Vec<(String, usize)>,
}

impl Finder {
    fn add(&mut self, url: &str, offset: u32) {
        if is_internal(url) {
            self.found.push((url.to_string(), offset as usize));
        }
    }

    /// The literal paths `expr` can be: a string, a template without values, or either
    /// side of a conditional.
    fn expression(&mut self, expr: &Expression) {
        match expr {
            Expression::StringLiteral(s) => self.add(s.value.as_str(), s.span.start),
            Expression::TemplateLiteral(t) if t.expressions.is_empty() => {
                if let Some(text) = t.quasis.first().and_then(|q| q.value.cooked.as_ref()) {
                    self.add(text.as_str(), t.span.start);
                }
            }
            Expression::ConditionalExpression(c) => {
                self.expression(&c.consequent);
                self.expression(&c.alternate);
            }
            Expression::ParenthesizedExpression(p) => self.expression(&p.expression),
            _ => {}
        }
    }
}

impl<'a> Visit<'a> for Finder {
    fn visit_jsx_opening_element(&mut self, el: &JSXOpeningElement<'a>) {
        // Other elements' `href` is not a link to a page (`<link>`, SVG `<use>`).
        let links = match &el.name {
            JSXElementName::Identifier(id) => matches!(id.name.as_str(), "a" | "area"),
            _ => true,
        };
        for item in el.attributes.iter().filter(|_| links) {
            let JSXAttributeItem::Attribute(attr) = item else { continue };
            let JSXAttributeName::Identifier(name) = &attr.name else { continue };
            if name.name.as_str() != "href" {
                continue;
            }
            match &attr.value {
                Some(JSXAttributeValue::StringLiteral(s)) => self.add(s.value.as_str(), s.span.start),
                Some(JSXAttributeValue::ExpressionContainer(c)) => {
                    if let Some(expr) = c.expression.as_expression() {
                        self.expression(expr);
                    }
                }
                _ => {}
            }
        }
        walk::walk_jsx_opening_element(self, el);
    }

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        let navigates = match &call.callee {
            Expression::Identifier(id) => self.functions.contains(id.name.as_str()),
            Expression::StaticMemberExpression(m) => {
                matches!(m.property.name.as_str(), "push" | "replace")
                    && matches!(&m.object, Expression::Identifier(id) if self.routers.contains(id.name.as_str()))
            }
            _ => false,
        };
        if navigates {
            if let Some(expr) = call.arguments.first().and_then(Argument::as_expression) {
                self.expression(expr);
            }
        }
        walk::walk_call_expression(self, call);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(file: &str, source: &str) -> Vec<(String, usize, usize)> {
        links(Path::new(file), source).into_iter().map(|l| (l.url, l.line, l.column)).collect()
    }
    fn urls(file: &str, source: &str) -> Vec<String> {
        links(Path::new(file), source).into_iter().map(|l| l.url).collect()
    }

    #[test]
    fn literal_hrefs_on_anchors_and_components() {
        let found = at(
            "/app/page.jsx",
            "export default () => <nav>\n  <a href=\"/a?q=1#top\">a</a>\n  <Link href={'/b'}>b</Link>\n  <ui.Card href={`/c`} />\n  <Link href={on ? \"/d\" : (\"/e\")}>x</Link>\n</nav>;\n",
        );
        assert_eq!(found, vec![
            ("/a?q=1#top".into(), 2, 11), ("/b".into(), 3, 15), ("/c".into(), 4, 18), ("/d".into(), 5, 20), ("/e".into(), 5, 28),
        ]);
    }

    #[test]
    fn what_cannot_be_checked_is_left_out() {
        let source = "export default () => <p><a href=\"https://x.dev\"/><a href=\"//cdn/x\"/><a href=\"#top\"/><a href=\"rel\"/>\
            <a href={`/u/${id}`}/><a href={path}/><link href=\"/style\"/><use href=\"/sprite\"/><a title=\"/t\"/><a {...rest}/></p>;";
        assert!(urls("/app/page.jsx", source).is_empty());
    }

    #[test]
    fn navigation_calls_from_afw_only() {
        let source = "import { navigate as go, prefetch, router } from \"@opentf/afw\";\n\
            go(\"/a\"); prefetch(\"/b\"); router.push(\"/c\"); router.replace(\"/d\"); router.other(\"/no\"); list.push(\"/no\"); navigate(\"/no\");";
        assert_eq!(urls("/app/nav.tsx", source), ["/a", "/b", "/c", "/d"]);
        assert!(urls("/app/nav.tsx", "import { navigate } from \"./mine\"; navigate(\"/no\");").is_empty());
    }

    #[test]
    fn markdown_links_have_their_place_in_the_file() {
        let source = "---\ntitle: T\n---\nimport { Card } from \"x\";\n\n# Hé [a](/a)\n\n`[code](/a)` then [again](/a) and [ref][1]\n\n```md\n[x](/fenced)\n```\n\n<Card href=\"/card\" />\n\n{on && <a href=\"/expr\">e</a>}\n\n[1]: /ref\n";
        assert_eq!(at("/app/page.mdx", source), vec![
            ("/a".into(), 6, 6), ("/a".into(), 8, 19), ("/ref".into(), 8, 35), ("/card".into(), 14, 1), ("/expr".into(), 16, 17),
        ]);
    }

    #[test]
    fn a_module_that_does_not_parse_has_none() {
        assert!(urls("/app/page.jsx", "export default () => <a href=\"/a\">").is_empty());
    }
}
