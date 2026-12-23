// WCAG 2.2 A and AA checks for the browser suites, with axe-core. It holds no toolchain's
// APIs, so both the esdev and the Node suites use it: each passes its own DevTools
// `evaluate` and `send`, and the text of `axe-core/axe.min.js`.
//
//   const audit = axeAudit({ evaluate, send, source });
//   const problems = await audit(); // [] when the page as it is now passes
//
// axe finds the mistakes a program can see (names, roles, contrast, list structure,
// keyboard access to scroll areas). It does not replace trying the keyboard or a screen
// reader.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
export const THEMES = ["light", "dark"];

export function axeAudit({ evaluate, send, source }) {
  const pause = (ms) => evaluate(`new Promise((r) => setTimeout(r, ${ms}))`);

  // A color half way through a transition is not one the design has.
  const prepare = () =>
    evaluate(`(() => {
      if (window.axe) return;
      const style = document.createElement("style");
      style.textContent = "*, *::before, *::after { transition: none !important; animation: none !important; }";
      document.head.append(style);
      (0, eval)(${JSON.stringify(source)});
    })()`);

  const setTheme = (theme) =>
    evaluate(`for (const el of [document.documentElement, ...document.querySelectorAll("[data-theme]")]) el.setAttribute("data-theme", ${JSON.stringify(theme)})`);

  /** The violations in the page as it is now, one line each, in every theme. */
  async function audit({ themes = THEMES } = {}) {
    await prepare();
    const problems = [];
    for (const theme of themes) {
      await setTheme(theme);
      await pause(50);
      const found = await evaluate(`axe.run(document, { runOnly: { type: "tag", values: ${JSON.stringify(TAGS)} }, resultTypes: ["violations"] })
        .then((r) => ({ checked: r.passes.length, lines: r.violations.flatMap((v) => v.nodes.map((n) => v.id + ": " + n.html.slice(0, 120) + " (" + n.any.concat(n.all, n.none).map((c) => c.message).join("; ").slice(0, 160) + ")")) }))`);
      // No result is a broken check, not a clean page.
      if (!found?.checked) problems.push(`${theme}: axe did not run`);
      else problems.push(...found.lines.map((line) => `${theme}: ${line}`));
    }
    return problems;
  }

  /** What makes the page scroll sideways at 320 CSS pixels (WCAG 1.4.10), or []. */
  async function reflow() {
    await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 700, deviceScaleFactor: 1, mobile: false });
    await pause(300);
    return evaluate(`(() => {
      const root = document.documentElement;
      if (root.scrollWidth <= innerWidth + 1) return [];
      const wide = (el) => el.getBoundingClientRect().right > innerWidth + 1;
      const inScroller = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true; return false; };
      const widest = [...document.querySelectorAll("body *")].filter((el) => wide(el) && !inScroller(el) && ![...el.children].some(wide));
      return ["the page is " + root.scrollWidth + "px wide", ...widest.slice(0, 3).map((el) => el.outerHTML.slice(0, 120))];
    })()`);
  }

  return Object.assign(audit, { reflow });
}
