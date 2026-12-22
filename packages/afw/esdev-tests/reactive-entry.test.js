// A store module must load where there is no DOM: a unit test without `--dom`, a script, a
// server. The main entry registers Custom Elements; `@opentf/afw/reactive` does not.
import { expect, test } from "runtime:test";
import { effect } from "@opentf/afw/signals";
import { reactive, snapshot } from "@opentf/afw/reactive";

test("@opentf/afw/reactive works without a DOM and shares signals with ./signals", () => {
  expect(typeof document).toBe("undefined");
  const store = reactive({ items: [{ qty: 1 }], get total() { return this.items.reduce((n, i) => n + i.qty, 0); } });
  const seen = [];
  effect(() => { seen.push(store.total); });
  store.items[0].qty = 3;
  expect(seen).toEqual([1, 3]);
  expect(snapshot(store).total).toBe(3);
});
