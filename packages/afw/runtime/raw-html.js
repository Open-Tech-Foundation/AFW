//! RawHtml — render a trusted HTML string as light-DOM content.
//
//   <RawHtml html={"<pre>…</pre>"} />   // compiles to the built-in `afw-internal-raw-html`
//
// Used by the MDX front-end for build-time syntax-highlighted code blocks: the
// highlighted markup is static (no reactivity), so the element just assigns its
// `html` property to `innerHTML`. The string is treated as trusted — it comes from
// the compiler, not user input. SSG renders the string inline (server/builtins.js).

import { afterHydration, isHydrating } from "./hydrate.js";

export class RawHtmlElement extends HTMLElement {
  set html(v) {
    this._html = v;
    if (!this.isConnected) return;
    // The server already rendered this exact string inline and we adopted it; the adopt
    // walk re-applies the prop right after claiming the host, and re-assigning innerHTML
    // there would tear out the DOM we just adopted (see code-block.js for the same case).
    if (this._adopted) {
      this._adopted = false;
      this._value = v;
      return;
    }
    if (v !== this._value) {
      this.innerHTML = v == null ? "" : String(v);
      this._value = v;
    }
  }
  get html() {
    return this._html;
  }

  connectedCallback() {
    // Server-rendered inline (server/builtins.js) and adopted on first paint — keep it.
    if (isHydrating() && this.firstChild) {
      this._adopted = true;
      afterHydration(() => (this._adopted = false)); // the next value is a real update
      this._applied = true;
      this._value = this._html;
      return;
    }
    // Apply once on connect (the property is set before append during CSR build).
    if (this._html != null && !this._applied) {
      this.innerHTML = String(this._html);
      this._value = this._html;
      this._applied = true;
    }
  }
}

// Exported so `import { RawHtml } from "@opentf/afw"` resolves; the import side
// effect registers the element (JSX uses the `afw-internal-raw-html` tag).
export const RawHtml = RawHtmlElement;
if (typeof customElements !== "undefined" && !customElements.get("afw-internal-raw-html")) {
  customElements.define("afw-internal-raw-html", RawHtmlElement);
}
