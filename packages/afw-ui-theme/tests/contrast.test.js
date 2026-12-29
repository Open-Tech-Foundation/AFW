// The theme's color pairs meet WCAG in both modes: text 4.5:1 (1.4.3), indicators and control
// boundaries 3:1 (1.4.11). Keeps a token tweak from quietly breaking one.
import { describe, expect, test } from "runtime:test";
import { file } from "runtime:fs";
import { dirname, fromFileURL, join } from "runtime:path";

const TOKENS = join(dirname(dirname(fromFileURL(import.meta.url))), "tokens.css");

/** The hex custom properties of the block opened by `selector` (first match). */
function tokens(css, selector) {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no block for ${selector}`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [foreground, background, minimum] — every pair the theme puts together.
const PAIRS = [
  ["--afw-ui-ink", "--afw-ui-surface", 4.5],
  ["--afw-ui-ink", "--afw-ui-canvas", 4.5],
  ["--afw-ui-ink", "--afw-ui-raised", 4.5],
  ["--afw-ui-ink", "--afw-ui-subtle", 4.5], // also a switch's "Off"
  ["--afw-ui-ink", "--afw-ui-pressed", 4.5], // a pressed button or row
  ["--afw-ui-muted", "--afw-ui-surface", 4.5],
  ["--afw-ui-muted", "--afw-ui-canvas", 4.5],
  ["--afw-ui-muted", "--afw-ui-raised", 4.5],
  ["--afw-ui-accent-ink", "--afw-ui-accent", 4.5], // primary button text, a switch's "On"
  ["--afw-ui-accent-text", "--afw-ui-surface", 4.5],
  ["--afw-ui-accent-text", "--afw-ui-raised", 4.5], // menu check marks
  ["--afw-ui-danger", "--afw-ui-surface", 4.5], // field errors, Text tone="danger"
  ["--afw-ui-danger", "--afw-ui-canvas", 4.5],
  ["--afw-ui-success", "--afw-ui-surface", 4.5], // Text tone="success"
  ["--afw-ui-success", "--afw-ui-canvas", 4.5],
  ["--afw-ui-warning", "--afw-ui-surface", 4.5], // Text tone="warning"
  ["--afw-ui-warning", "--afw-ui-canvas", 4.5],
  ["--afw-ui-accent-text", "--afw-ui-canvas", 4.5], // links on the page background
  ["--afw-ui-on-danger", "--afw-ui-danger", 4.5], // danger button text
  ["--afw-ui-accent-text", "--afw-ui-accent-wash", 4.5], // current side-nav item and page
  ["--afw-ui-accent-edge", "--afw-ui-accent-wash", 3], // its edge
  ["--afw-ui-accent-edge", "--afw-ui-surface", 3], // focus ring, selected tab
  ["--afw-ui-accent-edge", "--afw-ui-raised", 3], // menu item edge
  ["--afw-ui-accent-edge", "--afw-ui-subtle", 3],
  ["--afw-ui-control-border", "--afw-ui-surface", 3], // input/button boundaries
  ["--afw-ui-success", "--afw-ui-raised", 3], // toast tone edges
  ["--afw-ui-warning", "--afw-ui-raised", 3],
  ["--afw-ui-danger", "--afw-ui-raised", 3],
  ["--afw-ui-info", "--afw-ui-raised", 3],
];

describe("theme contrast", () => {
  for (const [mode, selector] of [["light", ":root"], ["dark", '[data-theme="dark"]']]) {
    test(`${mode}: every pair meets its minimum`, async () => {
      const css = await file(TOKENS).text();
      const t = { ...(mode === "dark" ? tokens(css, ":root") : {}), ...tokens(css, selector) };
      const failures = [];
      for (const [fg, bg, min] of PAIRS) {
        expect(t[fg]).toBeDefined();
        expect(t[bg]).toBeDefined();
        const ratio = contrast(t[fg], t[bg]);
        if (ratio < min) failures.push(`${fg} on ${bg}: ${ratio.toFixed(2)} < ${min}`);
      }
      expect(failures).toEqual([]);
    });
  }

  // Buttons, badges and alerts pick their colors from a tone: read the tones the theme
  // declares, so a new one is checked too.
  test("every tone is readable in every variant, hovered and pressed too", async () => {
    const css = await file(TOKENS).text();
    const theme = await file(join(dirname(TOKENS), "theme.css")).text();
    const tones = [...theme.matchAll(/--afw-ui-t-fill: ([^;]+);\s*--afw-ui-t-on: ([^;]+);\s*--afw-ui-t-text: ([^;]+);\s*--afw-ui-t-wash: ([^;]+);\s*--afw-ui-t-line: ([^;]+);\s*--afw-ui-t-shade: ([^;]+);/g)].map((m) => m.slice(1));
    expect(tones.length).toBe(6);
    const shares = [...theme.matchAll(/var\(--afw-ui-t-fill\) (\d+)%, var\(--afw-ui-t-shade\)/g)].map((m) => Number(m[1]) / 100);
    expect(shares.length).toBe(2); // hovered, pressed
    const mix = (a, b, share) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, "0")).join("");
    const light = tokens(css, ":root");
    const failures = [];
    for (const [mode, t] of [["light", light], ["dark", { ...light, ...tokens(css, '[data-theme="dark"]') }]]) {
      const hex = (v) => (v === "black" ? "#000000" : t[/var\((.+)\)/.exec(v)[1]]);
      for (const tone of tones) {
        const [fill, on, text, wash, line, shade] = tone.map(hex);
        const surface = t["--afw-ui-surface"];
        const canvas = t["--afw-ui-canvas"];
        for (const [what, a, b, min] of [
          ["filled", on, fill, 4.5], ["filled hover", on, mix(fill, shade, shares[0]), 4.5], ["filled pressed", on, mix(fill, shade, shares[1]), 4.5], ["soft", text, wash, 4.5],
          ["on surface", text, surface, 4.5], ["on canvas", text, canvas, 4.5], ["edge", line, surface, 3],
        ]) {
          const ratio = contrast(a, b);
          if (ratio < min) failures.push(`${mode} ${tone[0]} ${what}: ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  // The dark divider and hover fill are one color: a press on either would not show.
  test("a press is another color than hover, in both modes", async () => {
    const css = await file(TOKENS).text();
    for (const selector of [":root", '[data-theme="dark"]']) {
      const t = tokens(css, selector);
      expect(contrast(t["--afw-ui-pressed"], t["--afw-ui-subtle"])).toBeGreaterThan(1.15);
    }
  });

  test("a dark table header is readable in both modes", async () => {
    const css = await file(join(dirname(TOKENS), "theme.css")).text();
    const rule = css.match(/\.afw-ui-table\[data-head="dark"\] \{([^}]*)\}/)[1];
    const [, light, dark] = rule.match(/light-dark\((#\w+), (#\w+)\)/);
    const ink = rule.match(/table-head-ink: (#\w+)/)[1];
    for (const back of [light, dark]) expect(contrast(ink, back)).toBeGreaterThan(7);
  });

  test("the system-preference dark block matches the data-theme one", async () => {
    const css = await file(TOKENS).text();
    expect(tokens(css, ':root:not([data-theme="light"])')).toEqual(tokens(css, '[data-theme="dark"]'));
  });
});
