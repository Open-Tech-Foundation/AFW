//! View IR — see `ARCHITECTURE.md` §4.2.
//!
//! A tree mirroring component structure (kept as a tree, not a flat list, since
//! SSR/SSG walk structure to emit HTML and structural addressing needs a tree).
//! Dynamic holes reference an `ExpressionId` resolved in the Reactivity IR.

use crate::identity::ExpressionId;

/// A node in the view tree.
#[derive(Debug, Clone, PartialEq)]
pub enum ViewNode {
    Element {
        tag: String,
        props: Vec<Prop>,
        children: Vec<ViewNode>,
    },
    Component {
        name: String,
        props: Vec<Prop>,
        children: Vec<ViewNode>,
    },
    Text(String),
    /// A dynamic *text* hole; what fills it and when it updates lives in the
    /// Reactivity IR. Used when the expression cannot yield DOM nodes.
    Dynamic {
        expr: ExpressionId,
    },
    /// A dynamic *node* region: a hole whose expression can evaluate to elements
    /// (`{cond && <p/>}`, `{cond ? <a/> : <b/>}`). `expr` is the expression with
    /// `.value` injected and each embedded JSX replaced by an indexed placeholder
    /// (`\u{0}i\u{0}`); `branches` are the embedded JSX sub-trees, in slot order,
    /// each compiled to a node-builder the placeholder calls.
    DynamicNode {
        expr: ExpressionId,
        branches: Vec<ViewNode>,
    },
    /// The component's children slot (`{children}`): the light-DOM nodes the
    /// parent passed in, captured at connect and placed here (SPEC §4.5).
    Children,
    /// A keyed list from an `array.map(cb)` expression (SPEC §5.4.4). `source` is
    /// the data expression (the chain before `.map`, with `.value` injected on
    /// outer signals); `item` is the callback body rendered per element, with
    /// `item_param` reified as a per-item signal; `key` is an optional `key={…}`
    /// expression evaluated against the plain item. `preamble` holds locals
    /// declared inside the callback before its returned JSX (`const h = item.x`,
    /// with `.value` injected) — re-emitted at the top of the item builder so the
    /// item view can reference them.
    ///
    /// `live_index`: a keyed item keeps its nodes when it moves, so its index changes
    /// under them. The item view then reads `index_param` as a signal, like the item.
    /// Not set where the index cannot change (no key, or the index is the key) or where
    /// only the key reads it: such a list pays nothing for it.
    ///
    /// `source_branches` are JSX sub-trees embedded in the data expression itself
    /// (`[{ icon: <b/> }].map(…)`): like [`ViewNode::DynamicNode`], `source` carries
    /// an indexed placeholder (`\u{0}i\u{0}`) per one, and each branch compiles to a
    /// node-builder whose call replaces the placeholder — so a JSX value in data
    /// position becomes a real DOM node rather than falling through to a host
    /// `jsx-runtime`.
    List {
        source: ExpressionId,
        source_branches: Vec<ViewNode>,
        item_param: String,
        index_param: Option<String>,
        live_index: bool,
        item: Box<ViewNode>,
        key: Option<ExpressionId>,
        preamble: Vec<String>,
    },
    Fragment(Vec<ViewNode>),
}

/// The kind (`"both"`, `"in"`, `"out"`) of a lowered transition prop, or `None`.
///
/// Lowering renames `transition={…}`, `in={…}` and `out={…}` on an HTML element to
/// these reserved names, which JSX source cannot spell, so the backends can tell a
/// transition from an attribute of the same name (SVG filter primitives have an `in`
/// attribute). They never reach the DOM or the server HTML.
pub fn transition_kind(name: &str) -> Option<&'static str> {
    match name {
        "#transition" => Some("both"),
        "#in" => Some("in"),
        "#out" => Some("out"),
        _ => None,
    }
}

/// A property/attribute on an element or component.
///
/// `value` distinguishes static literals from dynamic expressions so a backend
/// can apply static props once and only wire effects for dynamic ones.
#[derive(Debug, Clone, PartialEq)]
pub struct Prop {
    pub name: String,
    pub value: PropValue,
}

#[derive(Debug, Clone, PartialEq)]
pub enum PropValue {
    /// A compile-time constant applied once.
    Static(String),
    /// A valueless boolean prop (`<Foo disabled/>`): present, no written value. On
    /// a DOM element this is the empty-string presence attribute; on a component it
    /// must cross as the JS boolean `true` (an empty string would read falsy in the
    /// component's props). Only produced for components — DOM valueless attributes
    /// stay `Static("")`.
    Boolean,
    /// A dynamic expression resolved via the Reactivity IR.
    Dynamic(ExpressionId),
    /// A dynamic expression that embeds JSX as value(s) — e.g. an array/object
    /// prop carrying elements (`tabs={[{ content: <X/> }]}`) or a bare JSX-valued
    /// prop (`icon={<X/>}`). Like [`ViewNode::DynamicNode`]: `expr` is the
    /// expression with each embedded JSX replaced by an indexed placeholder
    /// (`\u{0}i\u{0}`); `branches` are the embedded JSX sub-trees, in slot order,
    /// each compiled to a node-builder whose call replaces the placeholder.
    DynamicNode {
        expr: ExpressionId,
        branches: Vec<ViewNode>,
    },
}
