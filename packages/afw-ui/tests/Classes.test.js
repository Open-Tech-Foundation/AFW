// Your own classes for the parts: they reach them, the types and the guide name them all, and
// layout.css can stand without the theme.
import { describe, expect, test } from "runtime:test";
import { file, readDir } from "runtime:fs";
import { render } from "@opentf/afw-test";
import { clearToasts } from "../components/Toast.jsx";
import { Everything } from "./fixtures/ClassesDemo.jsx";

const HERE = new URL("../", import.meta.url);
const read = (path) => file(new URL(path, HERE)).text();
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/** The parts each component's type names. */
async function typed() {
  const types = await read("types/index.d.ts");
  return Object.fromEntries([...types.matchAll(/export const (\w+): Component<\s*Classes<([^>]*)>/g)].map(([, name, parts]) => [name, parts.match(/\w+/g)]));
}

describe("classes", () => {
  test("reach the parts, also through the components inside", async () => {
    const { container, getByTestId } = render(Everything, {});
    await tick();
    const has = (part, own) => {
      const el = container.querySelector(part) ?? document.querySelector(part);
      expect(`${part} ${el?.classList.contains(own)}`).toBe(`${part} true`);
    };
    has(".afw-ui-field-label", "my-label");
    has(".afw-ui-combobox", "my-root");
    has(".afw-ui-combobox-input", "my-input");
    has(".afw-ui-combobox-clear", "my-clear");
    has(".afw-ui-number", "my-number");
    has(".afw-ui-number-steps", "my-steps");
    has(".afw-ui-tab-icon", "my-icon");
    has(".afw-ui-menu", "my-popup");
    has(".afw-ui-menu-item .afw-ui-item-keys", "my-shortcut");
    has(".afw-ui-tooltip", "my-hint");
    has(".afw-ui-confirm", "my-question");
    has(".afw-ui-confirm-accept", "my-accept");
    has(".afw-ui-avatar-initials", "my-initials");
    has(".afw-ui-table tbody tr", "my-row");
    has(".afw-ui-table tbody td", "my-cell");
    has(".afw-ui-pagination-link", "my-page");
    container.querySelector(".afw-ui-date-button").click();
    await tick(20);
    has(".afw-ui-date-popup", "my-calendar");
    has(".afw-ui-calendar-day", "my-day");
    getByTestId("toast").click();
    await tick();
    has(".afw-ui-toast", "my-toast");
    has(".afw-ui-toast", "this-toast");
    has(".afw-ui-toast-message", "my-message");
    clearToasts();
    await tick();
  });

  test("none is written into the page as an attribute, and leaving them out adds nothing", async () => {
    const { container } = render(Everything, {});
    await tick();
    expect(container.innerHTML).not.toContain('classes="');
    expect(container.innerHTML).not.toMatch(/class="[^"]*(undefined|null)/);
  });

  test("the types name every part the components have, and the guide lists them", async () => {
    const parts = await typed();
    const known = new Set(Object.values(parts).flat());
    const used = new Set();
    for await (const { name } of await readDir(new URL("components/", HERE))) {
      for (const [, part] of (await read(`components/${name}`)).matchAll(/classes\?\.(\w+)/g)) used.add(part);
    }
    expect([...used].filter((p) => !known.has(p))).toEqual([]);
    expect([...known].filter((p) => !used.has(p))).toEqual([]);
    const guide = await read("STYLING.md");
    const listed = Object.fromEntries([...guide.matchAll(/^\| `(\w+)` \| ([^|]+) \|/gm)].map(([, name, cell]) => [name, cell.match(/\w+/g)]));
    expect(listed).toEqual(parts);
  });
});

describe("layout.css", () => {
  test("has every variable it uses, from itself or from a component", async () => {
    const css = (await read("layout.css")).replace(/\/\*[\s\S]*?\*\//g, "");
    let code = "";
    for (const dir of ["components/", "internal/"]) for await (const { name } of await readDir(new URL(dir, HERE))) code += await read(dir + name);
    const missing = [...css.matchAll(/var\((--afw-ui-[\w-]+)\)/g)].map((m) => m[1])
      .filter((v) => !css.includes(`${v}:`) && !code.includes(v.replace(/-(sm|md|lg|xl)$/, ""))); // Grid adds the breakpoint
    expect([...new Set(missing)]).toEqual([]);
  });

  test("draws nothing: no colors, fonts, borders or shadows", async () => {
    const css = (await read("layout.css")).replace(/\/\*[\s\S]*?\*\//g, "");
    const look = [...css.matchAll(/^\s+(color|background[\w-]*|font[\w-]*|box-shadow|border(?!-collapse|-spacing)[\w-]*|outline[\w-]*|fill|stroke)\s*:\s*([^;]+)/gm)].filter((m) => m[2] !== "0 !important");
    expect(look.map((m) => m[0].trim())).toEqual([]);
  });
});
