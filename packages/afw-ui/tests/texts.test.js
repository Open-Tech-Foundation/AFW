// The kit's own texts, translated by the app's function.
import { afterEach, describe, expect, test } from "runtime:test";
import { file, readDir } from "runtime:fs";
import { setLocale } from "@opentf/afw";
import { createI18n, t } from "@opentf/afw-i18n";
import { render } from "@opentf/afw-test";
import { connectTexts, english, TEXTS, uiText } from "../internal/texts.js";
import { toast } from "../components/Toast.jsx";
import { Everything, Own } from "./fixtures/TextsDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const VALUES = { name: "Ada", names: "Ada, Bo", page: 3, column: "Amount", size: "2 MB", pixels: 64, value: "3.5", max: 5 };

afterEach(() => {
  connectTexts(null);
  setLocale(null);
});

describe("connectTexts", () => {
  test("the kit's English reads the same through afw-i18n", () => {
    createI18n({ locales: ["en"], defaultLocale: "en", messages: { en: { ui: TEXTS } } });
    for (const key of Object.keys(TEXTS)) {
      for (const count of [0, 1, 2, 1200]) {
        const values = { ...VALUES, count };
        // `{count}` alone is a plain number for both.
        expect(`${key}: ${t(`ui.${key}`, values)}`).toBe(`${key}: ${english(key, values)}`);
      }
    }
  });

  test("plurals, and the English for what isn't translated", () => {
    createI18n({
      locales: ["en", "pl"],
      defaultLocale: "en",
      messages: { en: {}, pl: { ui: { close: "Zamknij", results: "{count, plural, one {# wynik} few {# wyniki} many {# wyników} other {# wyniku}}" } } },
    });
    connectTexts(t);
    setLocale("pl");
    expect(uiText("close")).toBe("Zamknij");
    expect([1, 3, 5].map((count) => uiText("results", { count }))).toEqual(["1 wynik", "3 wyniki", "5 wyników"]);
    expect(uiText("rowsSelected", { count: 0 })).toBe("None selected");
    setLocale("en");
    expect(uiText("close")).toBe("Close");
  });

  test("empty or missing answers fall back; anything but a function is refused", () => {
    for (const answer of ["", undefined, null]) {
      connectTexts(() => answer);
      expect(uiText("close")).toBe("Close");
    }
    expect(() => connectTexts({ close: "Fermer" })).toThrow("must be a function");
    connectTexts(undefined);
    expect(uiText("close")).toBe("Close");
  });

  test("a page follows a function connected later, and the language; a prop wins", async () => {
    const view = render(Own);
    await tick();
    const name = (id) => view.getByTestId(id).getAttribute("aria-label");
    const next = () => [...view.getByTestId("calendar").querySelectorAll(".afw-ui-calendar-turn")].map((b) => b.getAttribute("aria-label"));
    expect(name("kit")).toBe("Loading");
    createI18n({ locales: ["en", "fr"], defaultLocale: "en", messages: { en: {}, fr: { ui: { loading: "Chargement", previousMonth: "Mois précédent", nextMonth: "Mois suivant" } } } });
    connectTexts(t);
    setLocale("fr");
    await tick();
    expect(name("kit")).toBe("Chargement");
    expect(name("own")).toBe("Fetching");
    expect(name("none")).toBe(null);
    expect(next()).toEqual(["Mois précédent", "Onwards"]);
    setLocale("en");
    await tick();
    expect(name("kit")).toBe("Loading");
  });

  test("no component keeps a text in English", async () => {
    const asked = new Set();
    connectTexts((key) => (asked.add(key), `⟦${key}⟧`));
    const view = render(Everything);
    toast("Ω");
    await tick(20);
    const left = [];
    const look = (where, text) => {
      if (/[A-Za-z]/.test(String(text ?? "").replace(/⟦[^⟧]*⟧/g, ""))) left.push(`${where}: ${text}`);
    };
    const walk = (node) => {
      if (node.nodeType === 3) look(node.parentElement?.className || node.parentElement?.localName, node.data);
      if (node.nodeType !== 1 || node.localName === "style" || node.localName === "script") return;
      for (const a of ["aria-label", "title", "placeholder", "aria-valuetext", "aria-description", "aria-roledescription", "data-on", "data-off"]) look(`${node.className} ${a}`, node.getAttribute(a));
      for (const child of node.childNodes) walk(child);
    };
    walk(view.container);
    expect(left).toEqual([]);
    // Every text exists, and none is asked for by a name that doesn't.
    expect([...asked].filter((key) => !(key.slice(3) in TEXTS))).toEqual([]);
  });

  test("every text is used, and no component has a default text of its own", async () => {
    const dir = new URL("../components/", import.meta.url).pathname;
    let source = await file(new URL("../internal/dates.js", import.meta.url).pathname).text(); // the names of the date presets
    const own = [];
    for await (const entry of await readDir(dir)) {
      const { name } = entry;
      if (!name.endsWith(".jsx")) continue;
      const code = await file(`${dir}${name}`).text();
      source += code;
      for (const [text] of code.replace(/^\s*(\/\/|\*).*$/gm, "").matchAll(/(?<!\.)\b\w*([lL]abel|Text) = (\([^)]*\) => )?["`][^"`]*["`]/g)) own.push(`${name}: ${text}`);
    }
    expect(own).toEqual([]);
    expect(Object.keys(TEXTS).filter((key) => !source.includes(`"${key}"`))).toEqual([]);
  });
});
