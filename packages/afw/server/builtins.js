//! SSG renderers for the built-in runtime components (the ones that are
//! hand-written Custom Elements, not compiled). Registered on import so the SSG
//! bundle can render `<Link>`, `<ContextProvider>`, `<Portal>`, `<ErrorBoundary>`.

import { attr, defineSSG, ssgText } from "./ssg-runtime.js";
import { localizePath } from "../runtime/router.js";

// Passthrough: their effect is structural/client-side; SSG renders children inline.
//
// The children are a `{children}` slot the compiler adopts on hydration via `hydrateSlot`,
// which locates the slotted content by the `<!--c[-->…<!--c]-->` markers (hydrate.js
// SLOT_START/SLOT_END) — the same markers the compiler emits around `{children}` in a normal
// component's SSG view. These hand-written renderers must emit them too, or the slotted
// content never gets its reactivity wired on first paint (dead bindings until a CSR rebuild).
// The markers carry the host's own tag, exactly as the compiled components' do — slot
// regions nest, and the label is what lets each side find its own pair (see ssg.rs).
const slot = (tag, children) => `<!--c[${tag}-->${children ?? ""}<!--c]${tag}-->`;
const register = (tag, render) => {
  render.tag = tag;
  return defineSSG(tag, render);
};
const passthrough = (tag) => register(tag, (_props, children) => slot(tag, children));
// Match Link.jsx's static view without importing its browser registration barrel.
export const Link = register("afw-link", (props, children) =>
  `<a${attr("href", localizePath(props.href))}${attr("class", props.class)}${attr("aria-label", props["aria-label"] || props.ariaLabel)}${attr("aria-current", props["aria-current"] || props.ariaCurrent)}>${slot("afw-link", children)}</a>`);
Link.hostClass = "afw-link";
// The provider has to carry its context token in the *served HTML*. Consumers are
// Custom Elements that upgrade the moment their definition is registered — which
// happens before the enclosing component's hydrate code runs and assigns the
// `context` prop. `readContext` resolves the provider with `closest()`, so if the
// attribute is not already in the markup at upgrade time, every consumer on the page
// silently binds to the context *default* and never sees a provided value again.
export const ContextProvider = passthrough("afw-internal-context-provider");
ContextProvider.hostAttrs = (props) =>
  props && props.context && props.context.id ? ` data-afw-ctx="${props.context.id}"` : "";
export const Portal = passthrough("afw-internal-portal");
export const ErrorBoundary = passthrough("afw-internal-error-boundary");
// Pending: resources don't fetch on the server, so the boundary is still waiting — render
// the fallback through a declarative shadow root (the client's PendingElement reuses it),
// with the children in the light DOM, hidden until the client's resources settle.
export const Pending = register("afw-internal-pending", (props, children) => {
  const fallback = props && props.fallback != null
    ? `<span slot="fallback" style="display:contents">${ssgText(props.fallback)}</span>`
    : "";
  return '<template shadowrootmode="open"><style>:host{display:contents}</style><slot name="fallback"></slot></template>' +
    fallback + slot("afw-internal-pending", children);
});
/**
 * Server half of `lazyComponent` (runtime/lazy.js). A lazy component renders in the
 * browser only, so the server sends its placeholder: a declarative shadow root that
 * displays nothing, with the children in the light DOM (hidden), marked so hydration
 * adopts them. The props travel in the hydration payload like any island's.
 */
export function lazyComponent(loader, tag) {
  const lazy = () => loader();
  Object.defineProperty(lazy, "tag", { value: tag });
  if (!registered.has(tag)) {
    registered.add(tag);
    register(tag, (_props, children) =>
      '<template shadowrootmode="open"><style>:host{display:contents}</style></template>' + slot(tag, children));
  }
  return lazy;
}
const registered = new Set();

// RawHtml: emit the trusted HTML string inline (MDX highlighted code blocks).
export const RawHtml = register("afw-internal-raw-html", (props) => (props && props.html != null ? String(props.html) : ""));
// The browser keeps this markup and never reads the props back, so they stay out of the
// hydration payload, where they would be a second copy of it on the page.
RawHtml.keepsMarkup = true;
// CodeFence: same inline HTML as RawHtml; the copy button wires up on the client
// when the element upgrades (SSG output is static, the behavior is CSR-only).
export const CodeFence = register("afw-internal-code-block", (props) => (props && props.html != null ? String(props.html) : ""));
CodeFence.keepsMarkup = true;
