import { describe, expect, test } from "runtime:test";

import { hydratableNode } from "./dom.js";
import "./error-boundary.js";

const tick = () => new Promise((resolve) => queueMicrotask(resolve));

/** A connected boundary that has caught `message`, with `fallback` set. */
async function failWith(fallback, message = "boom") {
  const boundary = document.createElement("afw-internal-error-boundary");
  boundary.fallback = fallback;
  boundary.appendChild(document.createElement("p"));
  document.body.appendChild(boundary);
  boundary.catch(new Error(message));
  await tick();
  return boundary;
}

describe("ErrorBoundary fallback values", () => {
  test("a compiled JSX value renders its nodes, with the error and reset in scope", async () => {
    let resets = 0;
    const boundary = await failWith((error, reset) => hydratableNode(() => {
      const div = document.createElement("div");
      div.className = "custom";
      div.textContent = `Oops ${error.message}`;
      div.onclick = () => { resets++; reset(); };
      return div;
    }, () => null));
    expect(boundary.querySelector("[data-afw-fallback]")).toBe(null); // not the built-in alert
    expect(boundary.querySelector(".custom").textContent).toBe("Oops boom");
    boundary.querySelector(".custom").click();
    expect(resets).toBe(1);
    boundary.remove();
  });

  test("a node renders as is", async () => {
    const node = document.createElement("section");
    const boundary = await failWith(() => node);
    expect(boundary.firstChild).toBe(node);
    boundary.remove();
  });

  test("an array (a fragment) renders every node in order", async () => {
    const boundary = await failWith((error) => [
      document.createElement("h2"),
      hydratableNode(() => document.createTextNode(error.message), () => null),
    ]);
    expect(boundary.childNodes.length).toBe(2);
    expect(boundary.firstChild.tagName).toBe("H2");
    expect(boundary.lastChild.data).toBe("boom");
    boundary.remove();
  });

  test("a string is the message inside the built-in fallback", async () => {
    const boundary = await failWith((error) => `caught: ${error.message}`);
    expect(boundary.querySelector("[data-afw-fallback]").textContent).toContain("caught: boom");
    boundary.remove();
  });

  test("the built-in fallback is readable whatever page it is on", async () => {
    const boundary = await failWith(null);
    const box = boundary.querySelector("[data-afw-fallback]");
    // Three channels and no alpha: an opaque color, so the page behind it does not matter.
    const channels = (css) => {
      const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(css);
      return rgb ? rgb.slice(1).map(Number) : /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(css).slice(1).map((c) => parseInt(c, 16));
    };
    const luminance = (css) => {
      const [r, g, b] = channels(css).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const el of [box, box.querySelector("button")]) {
      const background = el.style.backgroundColor || el.style.background;
      const [hi, lo] = [luminance(background), luminance(el.style.color)].sort((a, b) => b - a);
      expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThan(4.5);
    }
    boundary.remove();
  });

  test("nothing to render, or a throwing fallback, falls back to the built-in alert", async () => {
    for (const fallback of [() => null, () => [], () => false, () => { throw new Error("bad fallback"); }, undefined]) {
      const boundary = await failWith(fallback, "original");
      expect(boundary.querySelector("[data-afw-fallback]").textContent).toContain("original");
      boundary.remove();
    }
  });
});
