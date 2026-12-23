//! MDX front-end (ARCHITECTURE.md §3, §6): lower `.mdx`/`.md` to **JSX source** so
//! the existing parse → lower → CSR/SSG pipeline consumes it unchanged. We emit
//! literal HTML tag names (`<h1>`, `<p>`) and pass embedded components through by
//! identifier, so the output never contains member-expression components — which
//! afwc rejects by design (SPEC §4.0.1) and which raw `@mdx-js` output would use.
//!
//! Markdown is parsed by the `markdown` crate (markdown-rs) to an mdast tree;
//! fenced code is emitted as plain, escaped `<code class="language-…">` markup for
//! a highlighter downstream (`@opentf/afw-docs` highlights it after compile); YAML
//! frontmatter becomes `export const metadata = {…}` (consumed by the SSG `<head>`
//! pass).

use std::collections::HashMap;

use markdown::mdast::{AttributeContent, AttributeValue, Node};
use markdown::{to_mdast, MdxExpressionKind, MdxSignal, ParseOptions};
use oxc::{allocator::Allocator, parser::Parser, span::SourceType};

/// Lower MDX/Markdown `source` (from `file`, used for the component name) to a JSX
/// module string. The default export is a factory returning a fragment, named after
/// the file basename so an importable `guide.mdx` registers `afw-guide` to match a
/// `<Guide/>` usage; module imports/exports are hoisted, and frontmatter becomes
/// `export const metadata`.
pub fn mdx_to_jsx(source: &str, file: &str) -> Result<String, String> {
    let tree = parse(source)?;
    let mut emit = Emit::default();
    collect_definitions(&tree, &mut emit.definitions);
    let body = emit.node(&tree);

    let mut out = String::new();
    for esm in &emit.esm {
        out.push_str(esm.trim_end());
        out.push('\n');
    }
    if let Some(meta) = &emit.metadata {
        out.push_str(&format!("export const metadata = {meta};\n"));
    }
    // Table of contents (headings) for docs sidebars / "On this page" — a build-time
    // consumer of the same walk, rendered statically by the docs layout (good SEO).
    if !emit.toc.is_empty() {
        let entries: Vec<String> = emit
            .toc
            .iter()
            .map(|(depth, id, text)| {
                format!(
                    "{{ depth: {depth}, id: {}, text: {} }}",
                    js_string(id),
                    js_string(text)
                )
            })
            .collect();
        out.push_str(&format!("export const toc = [{}];\n", entries.join(", ")));
    }
    out.push_str(&format!(
        "export default function {}(props) {{\n  return (<>",
        component_name(file)
    ));
    out.push_str(&body);
    out.push_str("</>);\n}\n");
    Ok(out)
}

/// Parse MDX/Markdown with the constructs AFW supports.
fn parse(source: &str) -> Result<Node, String> {
    let mut options = ParseOptions::mdx();
    // Layer GFM tables/strikethrough/task-lists and frontmatter on top of MDX.
    options.constructs.frontmatter = true;
    options.constructs.gfm_table = true;
    options.constructs.gfm_strikethrough = true;
    options.constructs.gfm_task_list_item = true;
    options.constructs.gfm_autolink_literal = true;
    // markdown-rs only recognizes ESM (`import`/`export`) and validates expressions
    // when parse callbacks are present. A callback only answers whether the code is whole
    // yet: an expression is offered at each `}`, an ESM block at each blank line. Errors
    // inside whole code are reported downstream, where the emitted JSX is parsed.
    options.mdx_esm_parse = Some(Box::new(|code| whole(code, code)));
    options.mdx_expression_parse = Some(Box::new(|code, kind| match kind {
        MdxExpressionKind::AttributeExpression => whole(code, &format!("({{{code}}})")),
        _ => whole(code, &format!("({code})")),
    }));

    to_mdast(source, &options).map_err(|m| m.to_string())
}

/// `Ok` when `code` is whole, `Eof` when more of it follows. `module` is `code` as a module
/// oxc can parse.
///
/// Counting brackets answers most code without a parser. JSX text and regular expressions
/// can fool it (`don't` opens no string), so code that may hold either is parsed. Code that
/// does not parse but has its brackets closed is a mistake (or a lone comment), not a part.
fn whole(code: &str, module: &str) -> MdxSignal {
    let closed = brackets_closed(code);
    if (closed && !code.contains(['<', '/'])) || parses(module) || closed {
        return MdxSignal::Ok;
    }
    MdxSignal::Eof(
        "Unexpected end of file in expression, expected a closing bracket, quote or comment end".into(),
        Box::new("afw".into()),
        Box::new("unexpected-eof".into()),
    )
}

fn parses(module: &str) -> bool {
    let allocator = Allocator::default();
    let parsed = Parser::new(&allocator, module, SourceType::tsx()).parse();
    !parsed.panicked && parsed.diagnostics.is_empty()
}

/// Whether every bracket, string, template and comment opened in `code` is closed.
fn brackets_closed(code: &str) -> bool {
    // Open brackets, with a backtick for a template: a `}` that uncovers one returns to it.
    let mut open: Vec<u8> = Vec::new();
    let bytes = code.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        let (byte, next) = (bytes[i], bytes.get(i + 1).copied());
        if open.last() == Some(&b'`') {
            match (byte, next) {
                (b'\\', _) => i += 1,
                (b'`', _) => drop(open.pop()),
                (b'$', Some(b'{')) => {
                    open.push(b'{');
                    i += 1;
                }
                _ => {}
            }
            i += 1;
            continue;
        }
        match (byte, next) {
            (b'/', Some(b'/')) => match code[i..].find('\n') {
                Some(end) => i += end,
                None => return false, // the bracket that ends the code would be in it
            },
            (b'/', Some(b'*')) => match code[i + 2..].find("*/") {
                Some(end) => i += 2 + end + 1,
                None => return false,
            },
            (b'"' | b'\'', _) => {
                // A string ends at its quote, or at the end of a line.
                i += 1;
                loop {
                    match bytes.get(i) {
                        None => return false,
                        Some(b'\\') => i += 1,
                        Some(b'\n') => break,
                        Some(b) if *b == byte => break,
                        Some(_) => {}
                    }
                    i += 1;
                }
            }
            (b'`' | b'{' | b'(' | b'[', _) => open.push(byte),
            (b'}' | b')' | b']', _) => drop(open.pop()),
            _ => {}
        }
        i += 1;
    }
    open.is_empty()
}

/// Link and image definitions (`[id]: /url "title"`), by identifier. They may sit anywhere
/// in the file; the first of a repeated identifier wins, as in CommonMark.
fn collect_definitions(node: &Node, out: &mut HashMap<String, (String, Option<String>)>) {
    if let Node::Definition(d) = node {
        out.entry(d.identifier.clone()).or_insert_with(|| (d.url.clone(), d.title.clone()));
    }
    for child in node.children().into_iter().flatten() {
        collect_definitions(child, out);
    }
}

/// The URL and byte offset of each Markdown link, and of each JSX element with a literal
/// `href`, in document order.
pub(crate) fn markdown_links(source: &str) -> Vec<(String, usize)> {
    fn visit(node: &Node, definitions: &HashMap<String, (String, Option<String>)>, out: &mut Vec<(String, usize)>) {
        let href = |attrs: &[AttributeContent]| {
            attrs.iter().find_map(|a| match a {
                AttributeContent::Property(p) if p.name == "href" => match &p.value {
                    Some(AttributeValue::Literal(url)) => Some(url.clone()),
                    _ => None,
                },
                _ => None,
            })
        };
        let url = match node {
            Node::Link(n) => Some(n.url.clone()),
            Node::LinkReference(n) => definitions.get(&n.identifier).map(|(url, _)| url.clone()),
            Node::MdxJsxFlowElement(n) => href(&n.attributes),
            Node::MdxJsxTextElement(n) => href(&n.attributes),
            _ => None,
        };
        if let (Some(url), Some(position)) = (url, node.position()) {
            out.push((url, position.start.offset));
        }
        for child in node.children().into_iter().flatten() {
            visit(child, definitions, out);
        }
    }
    let Ok(tree) = parse(source) else { return Vec::new() };
    let mut definitions = HashMap::new();
    collect_definitions(&tree, &mut definitions);
    let mut out = Vec::new();
    visit(&tree, &definitions, &mut out);
    out
}

#[derive(Default)]
struct Emit {
    /// Link and image definitions, by identifier: URL and title.
    definitions: HashMap<String, (String, Option<String>)>,
    /// Hoisted module-level `import`/`export` statements (from MDX ESM nodes).
    esm: Vec<String>,
    /// Object literal from frontmatter, if any.
    metadata: Option<String>,
    /// Heading entries `(depth, id, text)` collected for the table of contents.
    toc: Vec<(u8, String, String)>,
    /// How often each heading slug has been handed out, for github-slugger's `-1`, `-2`.
    slugs: HashMap<String, usize>,
}

impl Emit {
    /// The heading's slug, made unique within the page the way github-slugger does it:
    /// the second "Usage" becomes `usage-1`, the third `usage-2`.
    fn unique_slug(&mut self, text: &str) -> String {
        let base = slugify(text);
        let mut slug = base.clone();
        while self.slugs.contains_key(&slug) {
            let n = self.slugs.get_mut(&base).map(|n| {
                *n += 1;
                *n
            });
            slug = format!("{base}-{}", n.unwrap_or(1));
        }
        self.slugs.insert(slug.clone(), 0);
        slug
    }

    fn nodes(&mut self, nodes: &[Node]) -> String {
        nodes.iter().map(|n| self.node(n)).collect()
    }

    /// Render a Markdown `Text` node, collapsing inline whitespace to single spaces —
    /// the way HTML and CommonMark render prose. markdown-rs keeps a soft line break as
    /// a literal newline in the value (`is\n**bold**` → Text "is\n"); left as-is, the
    /// downstream JSX compiler trims that boundary newline and fuses the words into
    /// "isbold". Collapsing runs of whitespace (incl. newlines) to a single space — and
    /// preserving a leading/trailing one — keeps words and inline marks separated.
    /// Code is never routed here (`InlineCode`/`Code` keep their literal whitespace).
    fn text(&self, n: &markdown::mdast::Text) -> String {
        let mut collapsed = String::with_capacity(n.value.len());
        let mut prev_ws = false;
        for c in n.value.chars() {
            if c.is_whitespace() {
                if !prev_ws {
                    collapsed.push(' ');
                }
                prev_ws = true;
            } else {
                collapsed.push(c);
                prev_ws = false;
            }
        }
        jsx_text(&collapsed)
    }

    fn node(&mut self, node: &Node) -> String {
        match node {
            Node::Root(n) => self.nodes(&n.children),
            Node::Heading(n) => {
                let inner = self.nodes(&n.children);
                let text = node_text(node);
                let id = self.unique_slug(&text);
                let d = n.depth.clamp(1, 6);
                self.toc.push((d, id.clone(), text));
                // A self-linking anchor (the hover `#`) so each heading is shareable.
                // The `#` glyph is drawn by CSS (`::before`), not a text node, so it
                // stays out of any text extraction of the heading — the TOC, Pagefind
                // titles, etc. `aria-hidden` keeps it out of the accessibility tree.
                format!(
                    "<h{d} id=\"{id}\">{inner}<a class=\"afw-heading-anchor\" href=\"#{id}\" aria-hidden=\"true\" tabindex=\"-1\"></a></h{d}>"
                )
            }
            Node::Paragraph(n) => {
                // A "paragraph" whose whole content is raw HTML blocks or JSX elements is
                // not prose — markdown-rs wraps consecutive `<Callout/>` lines (or a raw
                // `<h1>…</h1>`) in one Paragraph, but those render *block-level* markup.
                // Emitting `<p>` around them produces HTML the browser re-parses
                // differently: the parser closes an open `<p>` at any block-level start
                // tag, hoisting the content out. That breaks hydration outright — the
                // adopt walk claims the `<p>` and then looks inside it for children the
                // parser moved elsewhere (`expected <h1>, found nothing`), desyncing the
                // cursor and rebuilding the whole route (docs/HYDRATION.md §3.1: server
                // output must re-parse 1:1). Emit the blocks directly instead, dropping
                // the whitespace-only separators between them.
                if is_block_only(&n.children) {
                    n.children
                        .iter()
                        .filter(|c| !is_whitespace_text(c))
                        .map(|c| self.node(c))
                        .collect()
                } else {
                    format!("<p>{}</p>", self.nodes(&n.children))
                }
            }
            Node::Text(n) => self.text(n),
            Node::Strong(n) => format!("<strong>{}</strong>", self.nodes(&n.children)),
            Node::Emphasis(n) => format!("<em>{}</em>", self.nodes(&n.children)),
            Node::Delete(n) => format!("<del>{}</del>", self.nodes(&n.children)),
            Node::InlineCode(n) => format!("<code>{}</code>", jsx_text(&n.value)),
            Node::Break(_) => "<br/>".into(),
            Node::ThematicBreak(_) => "<hr/>".into(),
            Node::Blockquote(n) => format!("<blockquote>{}</blockquote>", self.nodes(&n.children)),
            Node::Link(n) => {
                let inner = self.nodes(&n.children);
                link(&n.url, n.title.as_deref(), &inner)
            }
            // `[text][id]` / `![alt][id]`: the parser makes a reference only when the
            // definition exists, so the fallback keeps the text for safety.
            Node::LinkReference(n) => {
                let inner = self.nodes(&n.children);
                match self.definitions.get(&n.identifier) {
                    Some((url, title)) => link(url, title.as_deref(), &inner),
                    None => inner,
                }
            }
            Node::Image(n) => image(&n.url, &n.alt, n.title.as_deref()),
            Node::ImageReference(n) => match self.definitions.get(&n.identifier) {
                Some((url, title)) => image(url, &n.alt, title.as_deref()),
                None => jsx_text(&n.alt),
            },
            Node::List(n) => {
                let tag = if n.ordered { "ol" } else { "ul" };
                let start = match n.start {
                    Some(s) if n.ordered && s != 1 => format!(" start={{{s}}}"),
                    _ => String::new(),
                };
                format!("<{tag}{start}>{}</{tag}>", self.nodes(&n.children))
            }
            Node::ListItem(n) => {
                let checkbox = match n.checked {
                    Some(c) => format!(
                        "<input type=\"checkbox\" aria-label=\"{}\" disabled{} /> ",
                        if c { "Completed task" } else { "Incomplete task" },
                        if c { " checked" } else { "" }
                    ),
                    None => String::new(),
                };
                format!("<li>{checkbox}{}</li>", self.nodes(&n.children))
            }
            Node::Code(n) => {
                emit_code(n.value.as_str(), n.lang.as_deref().unwrap_or(""), n.meta.as_deref())
            }
            Node::Table(n) => self.emit_table(n),
            Node::TableRow(n) => format!("<tr>{}</tr>", self.nodes(&n.children)),
            Node::TableCell(n) => format!("<td>{}</td>", self.nodes(&n.children)),
            Node::MdxJsxFlowElement(n) => self.jsx_element(&n.name, &n.attributes, &n.children),
            Node::MdxJsxTextElement(n) => self.jsx_element(&n.name, &n.attributes, &n.children),
            Node::MdxFlowExpression(n) => expression(&n.value),
            Node::MdxTextExpression(n) => expression(&n.value),
            Node::MdxjsEsm(n) => {
                self.esm.push(n.value.clone());
                String::new()
            }
            Node::Yaml(n) => {
                self.metadata.get_or_insert_with(|| frontmatter_object(&n.value));
                String::new()
            }
            Node::Html(n) => format!("<RawHtml html={{{}}} />", js_string(&n.value)),
            // Definitions are used where they are referenced; footnotes and math have no output.
            _ => String::new(),
        }
    }

    /// GFM table: first row is the header (`<th>` cells), the rest are `<td>`.
    /// Per-column alignment (the `:--:` delimiter row) becomes an inline
    /// `style="text-align:…"` on each cell; `AlignKind::None` adds nothing.
    ///
    /// The table ships inside the same `.afw-table-wrap` scroll container the
    /// `<Table>` component uses, so a wide table scrolls itself instead of
    /// overflowing the prose column and running under the "On this page" TOC.
    /// `tabindex="0"` keeps that scroll area reachable by keyboard.
    fn emit_table(&mut self, table: &markdown::mdast::Table) -> String {
        use markdown::mdast::AlignKind;
        let align_attr = |col: usize| match table.align.get(col) {
            Some(AlignKind::Left) => " style=\"text-align:left\"",
            Some(AlignKind::Right) => " style=\"text-align:right\"",
            Some(AlignKind::Center) => " style=\"text-align:center\"",
            _ => "",
        };
        let mut head = String::new();
        let mut body = String::new();
        for (i, row) in table.children.iter().enumerate() {
            let Node::TableRow(r) = row else { continue };
            let tag = if i == 0 { "th" } else { "td" };
            let cells: String = r
                .children
                .iter()
                .enumerate()
                .map(|(col, c)| match c {
                    Node::TableCell(cell) => {
                        format!("<{tag}{}>{}</{tag}>", align_attr(col), self.nodes(&cell.children))
                    }
                    _ => String::new(),
                })
                .collect();
            if i == 0 {
                head = format!("<thead><tr>{cells}</tr></thead>");
            } else {
                body.push_str(&format!("<tr>{cells}</tr>"));
            }
        }
        format!(
            "<div class=\"afw-table-wrap\" tabindex=\"0\"><table>{head}<tbody>{body}</tbody></table></div>"
        )
    }

    /// Re-serialize an MDX JSX element (or a fragment when `name` is `None`).
    fn jsx_element(
        &mut self,
        name: &Option<String>,
        attrs: &[AttributeContent],
        children: &[Node],
    ) -> String {
        let inner = self.nodes(children);
        match name {
            None => format!("<>{inner}</>"),
            Some(n) => {
                let attrs = emit_attrs(attrs);
                if children.is_empty() {
                    format!("<{n}{attrs} />")
                } else {
                    format!("<{n}{attrs}>{inner}</{n}>")
                }
            }
        }
    }
}

fn title_attr(title: Option<&str>) -> String {
    title.map(|t| format!(" title=\"{}\"", attr_escape(t))).unwrap_or_default()
}

fn link(url: &str, title: Option<&str>, inner: &str) -> String {
    format!("<a href=\"{}\"{}>{inner}</a>", attr_escape(url), title_attr(title))
}

fn image(url: &str, alt: &str, title: Option<&str>) -> String {
    format!("<img src=\"{}\" alt=\"{}\"{}/>", attr_escape(url), attr_escape(alt), title_attr(title))
}

/// Re-serialize MDX JSX attributes: `name`, `name="literal"`, `name={expr}`, `{...spread}`.
fn emit_attrs(attrs: &[AttributeContent]) -> String {
    let mut s = String::new();
    for a in attrs {
        match a {
            AttributeContent::Property(p) => match &p.value {
                None => s.push_str(&format!(" {}", p.name)),
                Some(AttributeValue::Literal(v)) => {
                    s.push_str(&format!(" {}=\"{}\"", p.name, attr_escape(v)))
                }
                Some(AttributeValue::Expression(e)) => {
                    s.push_str(&format!(" {}={{{}}}", p.name, e.value))
                }
            },
            // Spread: `e.value` already includes the leading `...`.
            AttributeContent::Expression(e) => s.push_str(&format!(" {{{}}}", e.value)),
        }
    }
    s
}

/// An MDX expression `{…}`. Comment-only expressions (`{/* … */}`) are dropped.
fn expression(value: &str) -> String {
    let trimmed = value.trim();
    if trimmed.is_empty() || (trimmed.starts_with("/*") && trimmed.ends_with("*/")) {
        return String::new();
    }
    format!("{{{value}}}")
}

/// SVGs for the copy button rendered into each code block's header. Both ship in the
/// markup; CSS swaps the clipboard glyph for the green check when `.is-copied` is set
/// (toggled at runtime by the docs layout's delegated click handler).
const COPY_SVG: &str = "<svg class=\"afw-copy-icon\" viewBox=\"0 0 24 24\" width=\"13\" height=\"13\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"9\" y=\"9\" width=\"11\" height=\"11\" rx=\"2\"/><path d=\"M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1\"/></svg>";
const CHECK_SVG: &str = "<svg class=\"afw-check-icon\" viewBox=\"0 0 24 24\" width=\"13\" height=\"13\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20 6 9 17l-5-5\"/></svg>";

/// Human-readable label for a fenced language, shown in a code block's header.
/// Returns `None` for an empty token (no language chip); an unknown token is shown
/// uppercased.
fn display_lang(lang: &str) -> Option<String> {
    let label = match lang.trim().to_ascii_lowercase().as_str() {
        "" => return None,
        "js" | "javascript" | "mjs" | "cjs" => "JavaScript",
        "jsx" => "JSX",
        "ts" | "typescript" => "TypeScript",
        "tsx" => "TSX",
        "json" => "JSON",
        "bash" | "sh" | "shell" | "zsh" | "console" => "Shell",
        "html" => "HTML",
        "css" => "CSS",
        "toml" => "TOML",
        "yaml" | "yml" => "YAML",
        "md" | "markdown" => "Markdown",
        "mdx" => "MDX",
        "rust" | "rs" => "Rust",
        other => return Some(other.to_uppercase()),
    };
    Some(label.to_string())
}

/// A titled code block: a header (language label, optional filename from the fence
/// info string, and a copy button) above a plain `<pre class="afw-code-pre">`. The
/// code is HTML-escaped, unhighlighted text in a `<code class="language-…">` (the
/// fence language, lowercased; no class without one), so any highlighter that knows
/// the `language-*` convention can color it — `@opentf/afw-docs` does so after
/// compile, and an app without it shows readable plain code.
fn emit_code(code: &str, lang: &str, meta: Option<&str>) -> String {
    let token = lang.trim().to_ascii_lowercase();
    let class = if token.is_empty() {
        String::new()
    } else {
        format!(" class=\"language-{}\"", html_attr_escape(&token))
    };
    // `tabindex`: a long line scrolls sideways, and the keyboard has to reach it to do so.
    let pre = format!("<pre class=\"afw-code-pre\" tabindex=\"0\"><code{class}>{}</code></pre>", html_escape(code));

    // The fence info string after the language is treated as a filename/title, e.g.
    // ```json package.json. A line-range meta (`{1,3}`) is not a filename.
    let filename = meta
        .map(str::trim)
        .filter(|m| !m.is_empty() && !m.starts_with('{'));

    let mut head = String::from("<div class=\"afw-code-head\">");
    if let Some(label) = display_lang(lang) {
        head.push_str(&format!("<span class=\"afw-code-lang\">{}</span>", html_escape(&label)));
    }
    if let Some(name) = filename {
        head.push_str(&format!("<span class=\"afw-code-name\">{}</span>", html_escape(name)));
    }
    head.push_str(&format!(
        "<button class=\"afw-copy\" type=\"button\" aria-label=\"Copy code\">{COPY_SVG}{CHECK_SVG}<span class=\"afw-copy-label\">Copy</span></button></div>"
    ));

    // Emitted as the `CodeFence` built-in (→ `afw-internal-code-block`), not a plain
    // `RawHtml`: same trusted-HTML rendering, but the element wires its own copy
    // button on connect, so copy works wherever the block is rendered.
    let html = format!("<div class=\"afw-code\">{head}{pre}</div>");
    format!("<CodeFence html={{{}}} />", js_string(&html))
}

/// Is this a text node with nothing but whitespace? Those are the line breaks between
/// stacked JSX elements in a paragraph — significant between inline marks, noise between
/// blocks.
fn is_whitespace_text(node: &Node) -> bool {
    matches!(node, Node::Text(t) if t.value.trim().is_empty())
}

/// Does this paragraph hold only block-level content — raw HTML and/or JSX elements,
/// separated by whitespace? Such a paragraph must not be wrapped in `<p>` (see
/// `Node::Paragraph`). A paragraph mixing prose with an inline element
/// (`text <Badge/> text`) is *not* block-only and keeps its `<p>`.
fn is_block_only(children: &[Node]) -> bool {
    let mut saw_block = false;
    for child in children {
        match child {
            Node::Html(_) | Node::MdxJsxFlowElement(_) | Node::MdxJsxTextElement(_) => {
                saw_block = true;
            }
            c if is_whitespace_text(c) => {}
            _ => return false,
        }
    }
    saw_block
}

/// Concatenated text of a node's descendants (for heading ids).
fn node_text(node: &Node) -> String {
    match node {
        Node::Text(t) => t.value.clone(),
        Node::InlineCode(c) => c.value.clone(),
        _ => node
            .children()
            .map(|ch| ch.iter().map(node_text).collect())
            .unwrap_or_default(),
    }
}

/// PascalCase component name from a file path basename (`a/guide.mdx` → `Guide`,
/// `my-doc.md` → `MyDoc`). Falls back to `MDXContent` if nothing usable remains.
fn component_name(file: &str) -> String {
    let stem = file
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(file)
        .split('.')
        .next()
        .unwrap_or("");
    let mut out = String::new();
    let mut upper = true;
    for c in stem.chars() {
        if c.is_alphanumeric() {
            if upper {
                out.extend(c.to_uppercase());
            } else {
                out.push(c);
            }
            upper = false;
        } else {
            upper = true;
        }
    }
    if out.is_empty() || !out.chars().next().unwrap().is_alphabetic() {
        "MDXContent".to_string()
    } else {
        out
    }
}

/// GitHub-style heading slug: lowercased, non-alphanumerics collapsed to `-`.
fn slugify(text: &str) -> String {
    // github-slugger, the de facto standard (GitHub, rehype-slug, Docusaurus, VitePress):
    // lowercase, drop punctuation and symbols except `-` and `_`, and turn each space
    // into `-`. `mongodb+srv` → `mongodbsrv`, `a — b` → `a--b`. Letters, digits and
    // combining marks of every script are kept.
    let mut out = String::new();
    for c in text.chars().flat_map(char::to_lowercase) {
        if c == ' ' {
            out.push('-');
        } else if c == '-' || c == '_' {
            out.push(c);
        } else if c.is_ascii_punctuation()
            || markdown::PUNCTUATION.contains(&c)
            || c.is_control()
            || c.is_whitespace()
        {
            continue;
        } else {
            out.push(c);
        }
    }
    out
}

/// Minimal frontmatter → JS object literal: flat `key: value` scalar lines. Values
/// are emitted as strings (unquoted booleans/numbers passed through). Good enough for docs
/// metadata (title/description/…); richer YAML is a follow-up.
///
/// One conventional mapping: a `cover` image (the afw-docs blog frontmatter field)
/// is also exposed as `openGraph.image`, so link unfurlers pick up the post visual
/// without every post hand-writing nested metadata (which flat frontmatter cannot
/// express). Explicit `openGraph` handling downstream merges over it.
fn frontmatter_object(yaml: &str) -> String {
    let mut fields = Vec::new();
    let mut cover: Option<String> = None;
    for line in yaml.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        let key = key.trim();
        if key.is_empty() {
            continue;
        }
        let value = value.trim();
        let quoted = value.len() >= 2 && (
            (value.starts_with('"') && value.ends_with('"')) ||
            (value.starts_with('\'') && value.ends_with('\''))
        );
        let value = if quoted { &value[1..value.len() - 1] } else { value };
        if key == "cover" && !value.is_empty() {
            cover = Some(value.to_string());
        }
        let rendered = if !quoted && (matches!(value, "true" | "false") || value.parse::<f64>().is_ok()) {
            value.to_string()
        } else {
            js_string(value)
        };
        fields.push(format!("{}: {rendered}", js_string(key)));
    }
    if let Some(image) = cover {
        fields.push(format!("\"openGraph\": {{ \"image\": {} }}", js_string(&image)));
    }
    format!("{{ {} }}", fields.join(", "))
}

/// Escape markdown text for use as JSX **text** (entity-encode JSX specials so it
/// stays a static text node — `{`/`}` would otherwise open an expression).
fn jsx_text(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '{' => out.push_str("&#123;"),
            '}' => out.push_str("&#125;"),
            _ => out.push(c),
        }
    }
    out
}

/// Escape a double-quoted HTML attribute value.
fn attr_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('<', "&lt;")
}

/// Plain HTML text escape (code block contents).
fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

/// HTML escape for a double-quoted attribute value.
fn html_attr_escape(s: &str) -> String {
    html_escape(s).replace('"', "&quot;")
}

/// A JS double-quoted string literal for an arbitrary value.
fn js_string(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            _ => out.push(c),
        }
    }
    out.push('"');
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn heading_gets_a_slug_id() {
        let out = mdx_to_jsx("# Hello World", "doc.mdx").unwrap();
        assert!(out.contains("<h1 id=\"hello-world\">Hello World"), "{out}");
    }

    #[test]
    fn heading_gets_a_self_link_anchor() {
        let out = mdx_to_jsx("## Get Started", "doc.mdx").unwrap();
        assert!(
            out.contains("<a class=\"afw-heading-anchor\" href=\"#get-started\""),
            "{out}"
        );
    }

    #[test]
    fn table_columns_carry_alignment() {
        let src = "| A | B | C |\n| :-- | :-: | --: |\n| 1 | 2 | 3 |";
        let out = mdx_to_jsx(src, "doc.mdx").unwrap();
        assert!(out.contains("<th style=\"text-align:left\">A</th>"), "{out}");
        assert!(out.contains("<th style=\"text-align:center\">B</th>"), "{out}");
        assert!(out.contains("<th style=\"text-align:right\">C</th>"), "{out}");
        assert!(out.contains("<td style=\"text-align:center\">2</td>"), "{out}");
    }

    #[test]
    fn task_list_checkboxes_are_labelled() {
        let out = mdx_to_jsx("- [x] Ship it\n- [ ] Celebrate", "doc.mdx").unwrap();
        assert!(out.contains("<input type=\"checkbox\" aria-label=\"Completed task\" disabled checked />"), "{out}");
        assert!(out.contains("<input type=\"checkbox\" aria-label=\"Incomplete task\" disabled />"), "{out}");
    }

    #[test]
    fn table_sits_in_a_scroll_wrapper() {
        let src = "| A | B |\n| --- | --- |\n| 1 | 2 |";
        let out = mdx_to_jsx(src, "doc.mdx").unwrap();
        assert!(
            out.contains("<div class=\"afw-table-wrap\" tabindex=\"0\"><table>"),
            "{out}"
        );
        assert!(out.contains("</table></div>"), "{out}");
    }

    #[test]
    fn paragraph_and_inline_marks() {
        let out = mdx_to_jsx("a **b** and *c*", "doc.mdx").unwrap();
        assert!(out.contains("<p>"));
        assert!(out.contains("<strong>b</strong>"));
        assert!(out.contains("<em>c</em>"));
    }

    // A `<p>` around block-level content is HTML the parser re-nests (it closes the open
    // `<p>` at the first block-level start tag), which desyncs the hydration cursor walk
    // and rebuilds the whole route. These three lock the shape of the emitted markup.
    #[test]
    fn raw_html_blocks_are_not_wrapped_in_a_paragraph() {
        // Prose first: that's what makes markdown-rs put the following stacked tags in a
        // Paragraph rather than at root (the shape the docs site actually hit).
        let out = mdx_to_jsx("Hello\n\n<h1>Raw</h1>\n<h2>Raw2</h2>", "doc.mdx").unwrap();
        assert!(out.contains("<p>Hello</p>"), "{out}");
        assert!(!out.contains("<p><h1>"), "{out}");
        assert!(out.contains("<h1>Raw</h1><h2>Raw2</h2>"), "{out}");
    }

    #[test]
    fn stacked_jsx_elements_are_not_wrapped_in_a_paragraph() {
        let out = mdx_to_jsx("<Callout>one</Callout>\n<Callout>two</Callout>", "doc.mdx").unwrap();
        assert!(!out.contains("<p>"), "{out}");
        assert_eq!(out.matches("<Callout").count(), 2, "{out}");
    }

    #[test]
    fn an_inline_element_keeps_its_paragraph() {
        let out = mdx_to_jsx("text with <Badge/> inline", "doc.mdx").unwrap();
        assert!(out.contains("<p>text with <Badge"), "{out}");
    }

    #[test]
    fn soft_line_break_before_inline_mark_keeps_a_space() {
        // A wrapped paragraph (`is\n**bold**`) must not fuse into "isbold": the soft
        // line break collapses to a single space, like HTML/CommonMark rendering.
        let out = mdx_to_jsx("code is\n**highlighted** now", "doc.mdx").unwrap();
        assert!(out.contains("code is <strong>highlighted</strong> now"), "{out}");
        // A literal space at the boundary stays a single space (not doubled).
        let lit = mdx_to_jsx("code is **highlighted**", "doc.mdx").unwrap();
        assert!(lit.contains("code is <strong>highlighted</strong>"), "{lit}");
        assert!(!lit.contains("is  <strong>"), "{lit}");
    }

    #[test]
    fn fenced_code_becomes_a_code_fence() {
        let out = mdx_to_jsx("```js\nconst x = 1;\n```", "doc.mdx").unwrap();
        // The self-wiring code-block built-in, not a plain RawHtml (so its copy
        // button works without a delegated listener in the layout).
        assert!(out.contains("<CodeFence html={\""), "{out}");
        assert!(out.contains("<pre"), "{out}");
    }

    #[test]
    fn code_block_has_a_header_with_language_and_copy_button() {
        let out = mdx_to_jsx("```json\n{}\n```", "doc.mdx").unwrap();
        assert!(out.contains("afw-code-head"), "{out}");
        assert!(out.contains("afw-code-lang"), "{out}");
        assert!(out.contains("JSON"), "{out}");
        assert!(out.contains("afw-copy"), "{out}");
        // Both the clipboard and the confirmation check glyph ship; CSS swaps them.
        assert!(out.contains("afw-copy-icon"), "{out}");
        assert!(out.contains("afw-check-icon"), "{out}");
    }

    #[test]
    fn fence_info_string_becomes_a_filename() {
        let out = mdx_to_jsx("```json package.json\n{}\n```", "doc.mdx").unwrap();
        assert!(out.contains("afw-code-name"), "{out}");
        assert!(out.contains("package.json"), "{out}");
    }

    #[test]
    fn fenced_code_is_plain_escaped_text_with_a_language_class() {
        let out = mdx_to_jsx("```JSX\nconst a = \"<b>\" && x;\n```", "doc.mdx").unwrap();
        // Unhighlighted: the code is escaped text in a `language-*` code element,
        // the language lowercased, for the highlighter downstream.
        assert!(
            out.contains("<pre class=\\\"afw-code-pre\\\" tabindex=\\\"0\\\"><code class=\\\"language-jsx\\\">const a = \\\"&lt;b&gt;\\\" &amp;&amp; x;</code></pre>"),
            "{out}"
        );
        assert!(!out.contains("style=\\\"color"), "no inline colors: {out}");
    }

    #[test]
    fn fence_without_a_language_has_no_language_class() {
        let out = mdx_to_jsx("```\nplain\n```", "doc.mdx").unwrap();
        assert!(out.contains("<pre class=\\\"afw-code-pre\\\" tabindex=\\\"0\\\"><code>plain"), "{out}");
        assert!(!out.contains("language-"), "{out}");
    }

    #[test]
    fn fence_language_is_attribute_escaped() {
        let out = mdx_to_jsx("```a\"b\nx\n```", "doc.mdx").unwrap();
        assert!(out.contains("language-a&quot;b"), "{out}");
    }

    #[test]
    fn components_and_expressions_pass_through() {
        let out = mdx_to_jsx("text {2 + 2}\n\n<Counter start={3} />", "doc.mdx").unwrap();
        assert!(out.contains("{2 + 2}"), "{out}");
        assert!(out.contains("<Counter start={3} />"), "{out}");
    }

    #[test]
    fn an_expression_ends_at_its_own_closing_brace() {
        for source in [
            // Objects, on one line and over several.
            "<Tabs tabs={[{ label: \"npm\" }, { label: \"pnpm\" }]} />",
            "<Tabs\n  tabs={[\n  { label: \"npm\" },\n  { label: \"pnpm\" },\n]}\n/>",
            "<Box style={{ color: \"red\" }} {...{ id: \"a\", b: { c: 1 } }} />",
            // Braces that are not code.
            "<A b={\"}\"} />",
            "<A b={'{'} />",
            "<A b={`${x}}`} />",
            "<A b={/[}]/} />",
            "<A b={1 /* } */} />",
            "<A\n  b={\n    1 // }\n  }\n/>",
            // JSX in an expression: an apostrophe in its text is not a string.
            "<A b={<p>don't {x} stop</p>} c={{ d: 1 }} />",
            "{items.map((i) => { return <b>{i.name}</b>; })}",
        ] {
            let out = mdx_to_jsx(source, "doc.mdx").unwrap_or_else(|e| panic!("{source}: {e}"));
            let flat = |s: &str| s.split_whitespace().collect::<String>();
            assert!(flat(&out).contains(&flat(source)), "{source}\n{out}");
        }
        // Text after an expression is still Markdown.
        let out = mdx_to_jsx("a {f({ b: 1 })} **c** {/* } */} d", "doc.mdx").unwrap();
        assert!(out.contains("{f({ b: 1 })} <strong>c</strong>"), "{out}");
    }

    #[test]
    fn an_export_may_hold_blank_lines() {
        let out = mdx_to_jsx("export const tabs = [\n  { a: 1 },\n\n  { a: 2 },\n];\n\n# Title", "doc.mdx").unwrap();
        assert!(out.contains("{ a: 2 },\n];"), "{out}");
        assert!(out.contains("<h1"), "{out}");
    }

    #[test]
    fn an_unclosed_expression_is_an_error() {
        assert!(mdx_to_jsx("<A b={[{ c: 1 }] />\n\ntext", "doc.mdx").is_err());
        assert!(mdx_to_jsx("a {b", "doc.mdx").is_err());
    }

    #[test]
    fn esm_is_hoisted_above_the_factory() {
        let out = mdx_to_jsx("import Counter from \"./Counter.jsx\";\n\n# Title", "doc.mdx").unwrap();
        let import_at = out.find("import Counter").unwrap();
        let factory_at = out.find("export default function").unwrap();
        assert!(import_at < factory_at, "{out}");
    }

    #[test]
    fn frontmatter_becomes_metadata() {
        let out = mdx_to_jsx("---\ntitle: Intro\ndescription: A page\n---\n\n# Hi", "doc.mdx").unwrap();
        assert!(out.contains("export const metadata = {"), "{out}");
        assert!(out.contains("\"title\": \"Intro\""), "{out}");
        assert!(out.contains("\"description\": \"A page\""), "{out}");
    }

    #[test]
    fn frontmatter_quoted_scalars_keep_string_types() {
        let out = mdx_to_jsx(
            "---\ntitle: \"001\"\ndescription: 'false'\nflag: \"true\"\namount: '1.25'\nexponent: \"1e3\"\nempty: ''\n---\n# Hi",
            "doc.mdx",
        ).unwrap();
        for field in [
            r#""title": "001""#, r#""description": "false""#,
            r#""flag": "true""#, r#""amount": "1.25""#,
            r#""exponent": "1e3""#, r#""empty": """#,
        ] {
            assert!(out.contains(field), "missing {field}: {out}");
        }
    }

    #[test]
    fn frontmatter_strips_only_one_matching_quote_pair() {
        let out = frontmatter_object(r##"title: "'quoted'"
description: '"quoted"'
incomplete: "001'
marker: "
"##);
        assert!(out.contains(r#""title": "'quoted'""#), "{out}");
        assert!(out.contains(r#""description": "\"quoted\"""#), "{out}");
        assert!(out.contains(r#""incomplete": "\"001'""#), "{out}");
        assert!(out.contains(r#""marker": "\"""#), "{out}");
    }

    #[test]
    fn frontmatter_unquoted_scalars_keep_existing_types() {
        let out = frontmatter_object("enabled: true\nhidden: false\norder: 2\namount: 1.25\nempty:\ndate: 2026-10-03");
        for field in [
            r#""enabled": true"#, r#""hidden": false"#, r#""order": 2"#,
            r#""amount": 1.25"#, r#""empty": """#, r#""date": "2026-10-03""#,
        ] {
            assert!(out.contains(field), "missing {field}: {out}");
        }
    }

    #[test]
    fn heading_ids_follow_github_slugger() {
        let out = mdx_to_jsx(
            "## mongodb+srv\n\n## FsFile — the file(path) handle\n\n## snake_case & co.\n\n## சொல் தமிழ்",
            "a.mdx",
        )
        .unwrap();
        assert!(out.contains("id=\"mongodbsrv\""), "{out}");
        assert!(out.contains("id=\"fsfile--the-filepath-handle\""), "{out}");
        assert!(out.contains("id=\"snake_case--co\""), "{out}");
        // Combining vowel signs stay, so non-Latin headings keep readable slugs.
        assert!(out.contains("id=\"சொல்-தமிழ்\""), "{out}");
    }

    #[test]
    fn repeated_headings_get_numbered_ids() {
        let out = mdx_to_jsx("## Usage\n\n## Usage\n\n## Usage-1\n\n## Usage", "a.mdx").unwrap();
        for id in ["usage", "usage-1", "usage-1-1", "usage-2"] {
            assert!(out.contains(&format!("<h2 id=\"{id}\">")), "{id}: {out}");
        }
    }

    #[test]
    fn frontmatter_cover_maps_to_opengraph_image() {
        let out =
            mdx_to_jsx("---\ntitle: Post\ncover: /blog/cover.svg\n---\n\n# Hi", "post.mdx").unwrap();
        assert!(out.contains("\"cover\": \"/blog/cover.svg\""), "{out}");
        assert!(out.contains("\"openGraph\": { \"image\": \"/blog/cover.svg\" }"), "{out}");
    }

    #[test]
    fn output_has_no_member_expression_components() {
        // Plain markdown must never emit `<_components.x>` (would violate SPEC §4.0.1).
        let out = mdx_to_jsx("# H\n\npara\n\n- a\n- b\n", "doc.mdx").unwrap();
        assert!(!out.contains("_components."), "{out}");
        assert!(!out.contains(".h1"), "{out}");
    }

    #[test]
    fn default_export_is_named_after_the_file() {
        // So an importable `guide.mdx` registers `afw-guide` for a `<Guide/>` usage.
        let out = mdx_to_jsx("# Hi", "app/docs/guide.mdx").unwrap();
        assert!(out.contains("export default function Guide(props)"), "{out}");
        let dashed = mdx_to_jsx("# Hi", "my-doc.md").unwrap();
        assert!(dashed.contains("export default function MyDoc(props)"), "{dashed}");
    }

    #[test]
    fn headings_are_collected_into_a_toc_export() {
        let out = mdx_to_jsx("# Title\n\n## First\n\n### Nested\n\n## Second", "doc.mdx").unwrap();
        assert!(out.contains("export const toc = ["), "{out}");
        assert!(out.contains("{ depth: 1, id: \"title\", text: \"Title\" }"), "{out}");
        assert!(out.contains("{ depth: 2, id: \"first\", text: \"First\" }"), "{out}");
        assert!(out.contains("{ depth: 3, id: \"nested\", text: \"Nested\" }"), "{out}");
        // toc export precedes the component factory.
        assert!(out.find("export const toc").unwrap() < out.find("export default function").unwrap());
    }

    #[test]
    fn no_headings_means_no_toc_export() {
        let out = mdx_to_jsx("just a paragraph", "doc.mdx").unwrap();
        assert!(!out.contains("export const toc"), "{out}");
    }

    #[test]
    fn jsx_specials_in_text_are_escaped() {
        let out = mdx_to_jsx("use a `{}` brace and a < sign", "doc.mdx").unwrap();
        assert!(!out.contains(" < sign"), "{out}");
        assert!(out.contains("&lt;"), "{out}");
    }

    #[test]
    fn reference_links_and_images_use_their_definitions() {
        let out = mdx_to_jsx(
            "A [full][1], [collapsed][], [Short Cut] and ![pic][img].\n\n> [1]: /first \"T\"\n\n[1]: /second\n[collapsed]: /col\n[short cut]: /short\n[img]: /p.png\n",
            "x.mdx",
        )
        .unwrap();
        assert!(out.contains("<a href=\"/first\" title=\"T\">full</a>"), "{out}");
        assert!(out.contains("<a href=\"/col\">collapsed</a>"), "{out}");
        assert!(out.contains("<a href=\"/short\">Short Cut</a>"), "{out}");
        assert!(out.contains("<img src=\"/p.png\" alt=\"pic\"/>"), "{out}");
    }
}
