// A browser runs a component's setup while its parent inserts it, inside the parent's effect.
// What the setup reads must not make that effect run again and rebuild the component.

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { SetupDemo } from "./fixtures/SetupDemo.jsx";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("a component shown later", () => {
  for (const kind of ["cond", "item"]) {
    test(`keeps its element when state its setup read changes (${kind})`, async () => {
      let born = 0;
      const view = render(SetupDemo, { born: () => born++ });
      await tick();
      view.getByTestId("show").click();
      await tick();
      const button = view.container.querySelector(`.${kind}`);
      button.focus();
      button.click();
      await tick();
      expect([view.container.querySelector(`.${kind}`) === button, document.activeElement === button, button.textContent, born]).toEqual([true, true, "2/10", 2]);
    });
  }
});
