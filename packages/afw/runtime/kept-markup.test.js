// `<RawHtml>` and code blocks whose markup is fixed at build time: the server's copy is the
// only one a first visit gets, so hydration must keep it without being told what it is.
import { afterEach, describe, expect, test } from "runtime:test";

import { beginHydrationCollect, endHydrationCollect, ssgComponent } from "../server/ssg-runtime.js";
import "../server/builtins.js";
import { __resetHydrationPayload, beginHydration, endHydration } from "./hydrate.js";
import "./code-block.js";
import "./raw-html.js";

const CODE = '<div class="afw-code"><button class="afw-copy" type="button">c</button><pre>x = 1</pre></div>';
const TAGS = [["afw-internal-raw-html", "<b>hi</b>"], ["afw-internal-code-block", CODE]];
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Put the server's HTML for `tag` in the page, as a first visit does. */
function serve(tag, html, { hydrating = true } = {}) {
  if (hydrating) beginHydration();
  const root = document.createElement("div");
  root.innerHTML = ssgComponent(tag, { html });
  document.body.append(root);
  return root.firstElementChild;
}

afterEach(() => {
  endHydration();
  __resetHydrationPayload();
  document.body.replaceChildren();
});

describe("markup the browser keeps", () => {
  for (const [tag, html] of TAGS) {
    test(`${tag}: the payload carries no copy of it, inside a route render or outside one`, () => {
      expect(ssgComponent(tag, { html })).toBe(`<${tag}>${html}</${tag}>`);
      beginHydrationCollect();
      expect(ssgComponent(tag, { html })).toBe(`<${tag}>${html}</${tag}>`);
      expect(endHydrationCollect()).toBe("");
    });

    test(`${tag}: hydration keeps the same nodes when no value is handed over`, async () => {
      const el = serve(tag, html);
      const first = el.firstChild;
      endHydration();
      await tick();
      expect(el.firstChild).toBe(first);
      expect(el.innerHTML).toBe(html);
      // Moved, or put back by an error boundary: still there.
      const parent = el.parentNode;
      el.remove();
      await tick();
      parent.append(el);
      expect(el.innerHTML).toBe(html);
    });

    test(`${tag}: the first value set after hydration is an update, not the adopted markup`, () => {
      const el = serve(tag, html);
      endHydration();
      el.html = "<i>new</i>";
      expect(el.innerHTML).toBe("<i>new</i>");
    });

    test(`${tag}: a value handed over while hydrating adopts, and a later one renders`, () => {
      const el = serve(tag, html);
      const first = el.firstChild;
      el.html = html;
      expect(el.firstChild).toBe(first);
      endHydration();
      el.html = "<i>new</i>";
      expect(el.innerHTML).toBe("<i>new</i>");
    });

    test(`${tag}: server markup that connects after hydration is not blanked`, () => {
      expect(serve(tag, html, { hydrating: false }).innerHTML).toBe(html);
    });

    test(`${tag}: a client build renders its value`, () => {
      const el = document.createElement(tag);
      el.html = html;
      document.body.append(el);
      expect(el.innerHTML).toBe(html);
    });
  }

  test("an adopted code block has a working copy button", () => {
    const el = serve("afw-internal-code-block", CODE);
    expect(el.querySelector(".afw-copy")._afwWired).toBe(true);
  });
});
