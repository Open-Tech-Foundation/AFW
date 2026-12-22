//! Code block — a built-in that renders a code block (plain, or highlighted at build time)
//! and **owns its copy behavior**.
//
//   <CodeFence html={"<div class='afw-code'>…<button class='afw-copy'>…</button><pre>…</pre></div>"} />
//
// The MDX front-end emits this for fenced code (compiles to `afw-internal-code-block`,
// like `<RawHtml>` → `afw-internal-raw-html`). The markup — escaped code, which
// afw-docs' build plugin highlights — is a trusted string from the build, so it's
// assigned to `innerHTML`; the difference from
// `RawHtml` is that on connect this element wires its own `.afw-copy` button to copy
// the `<pre>` text. That keeps copy working wherever a code block is rendered (docs,
// blog, anywhere) — no delegated listener in a layout. SSG renders the string inline
// (server/builtins.js); the behavior wires when the element upgrades in the browser.

import { copyWithFeedback } from "./clipboard.js";
import { afterHydration, isHydrating } from "./hydrate.js";

export class CodeBlockElement extends HTMLElement {
  set html(v) {
    this._html = v;
    if (!this.isConnected) return;
    // First value handed to a host that adopted its server DOM: that markup *is* this
    // string (same compiler, same build), so re-rendering would destroy and re-parse the
    // block we just adopted. Just record it; a genuinely *different* value later still
    // renders. (Markup fixed at build time is not handed over at all: the compiler leaves
    // it out of the adopt walk.)
    if (this._adopted) {
      this._adopted = false;
      this._applied = v;
      return;
    }
    if (v !== this._applied) this.render();
  }
  get html() {
    return this._html;
  }

  connectedCallback() {
    // Server-rendered inline by `server/builtins.js` and adopted on first paint: keep the
    // markup, wire only the behavior (docs/HYDRATION.md §3.4 — the same
    // `isHydrating() && this.firstChild` discriminator a compiled component uses).
    if (isHydrating() && this.firstChild) {
      this._adopted = true;
      afterHydration(() => (this._adopted = false)); // the next value is a real update
      this._rendered = true;
      this._applied = this._html;
      this.wireCopy();
      return;
    }
    // The `html` property is set before append during a CSR build; render once.
    if (this._rendered) return;
    if (this._html === undefined && this.firstChild) {
      // Server markup that connected outside the hydration pass: keep it.
      this._rendered = true;
      this.wireCopy();
    } else this.render();
  }

  render() {
    this.innerHTML = this._html == null ? "" : String(this._html);
    this._applied = this._html;
    this.wireCopy();
    this._rendered = true;
  }

  /** Wire the copy button to the block's `<pre>` text (idempotent). */
  wireCopy() {
    const button = this.querySelector(".afw-copy");
    const pre = this.querySelector("pre");
    if (button && pre && !button._afwWired) {
      button._afwWired = true;
      button.addEventListener("click", () => copyWithFeedback(button, pre.innerText));
    }
  }
}

// Exported so the bare import in runtime/index.js retains the registration side
// effect; JSX addresses it by the `afw-internal-code-block` tag (no import needed).
export const CodeFence = CodeBlockElement;
if (typeof customElements !== "undefined" && !customElements.get("afw-internal-code-block")) {
  customElements.define("afw-internal-code-block", CodeBlockElement);
}
