// A component that upgrades inside a `<ContextProvider>` whose value the hydration walk has
// not set yet must wait for it, or its body reads `undefined` from `$context`.
import { afterEach, describe, expect, test } from "runtime:test";

import { createContext, enterHost, exitHost, readContext } from "../core/context.js";
import { effect } from "../core/signals.js";
import "./context.js";
import { __resetHydrationPayload, awaitHydrationProps, beginHydration, endHydration, hydrationPropSet, isHydrating } from "./hydrate.js";

const Ctx = createContext("default");

function provider(payload) {
  const el = document.createElement("afw-internal-context-provider");
  el.setAttribute("data-afw-ctx", Ctx.id); // as the server writes it
  if (payload) el.setAttribute("data-hp", JSON.stringify(payload));
  return el;
}

/** A host shaped like a compiled component that reads `Ctx`. */
function consumer(parent) {
  const el = document.createElement("div");
  el.append("server");
  el.log = [];
  el.connectedCallback = function () {
    if (awaitHydrationProps(this)) return;
    enterHost(this);
    this.log.push([readContext(Ctx).value, isHydrating() ? "adopt" : "build", this.childNodes.length]);
    exitHost();
  };
  parent.append(el);
  return el;
}

afterEach(() => {
  endHydration();
  __resetHydrationPayload();
  document.body.replaceChildren();
});

describe("a consumer inside a provider without its value", () => {
  test("waits, then adopts with the value inside the pass, once", () => {
    beginHydration();
    const p = provider({ context: {}, value: "a" });
    document.body.append(p);
    const el = consumer(p);
    el.connectedCallback();
    expect(el.log).toEqual([]);
    p.value = "a";
    p.value = "b";
    expect(el.log).toEqual([["a", "adopt", 1]]);
    endHydration();
    expect(el.log.length).toBe(1);
  });

  test("a function value and one the payload could not carry are waited for too", () => {
    beginHydration();
    for (const p of [provider({ context: {}, __afwFn: ["value"] }), provider()]) {
      document.body.append(p);
      const el = consumer(p);
      el.connectedCallback();
      expect(el.log).toEqual([]);
      p.value = "late";
      expect(el.log).toEqual([["late", "adopt", 1]]);
    }
  });

  test("a provider rendered without a value, or already given one, holds nothing up", () => {
    beginHydration();
    const none = provider({ context: {} });
    const set = provider({ context: {}, value: "a" });
    set.value = "a";
    document.body.append(none, set);
    const [first, second] = [consumer(none), consumer(set)];
    first.connectedCallback();
    second.connectedCallback();
    expect(first.log).toEqual([[undefined, "adopt", 1]]);
    expect(second.log).toEqual([["a", "adopt", 1]]);
  });

  test("a value that never comes: the consumer builds from scratch after the pass", () => {
    beginHydration();
    const p = provider({ context: {}, value: "a" });
    document.body.append(p);
    const el = consumer(p);
    el.connectedCallback();
    endHydration();
    expect(el.log).toEqual([[undefined, "build", 0]]);
    p.value = "later";
    expect(el.log.length).toBe(1);
  });

  test("a consumer removed while waiting never runs", () => {
    beginHydration();
    const p = provider({ context: {}, value: "a" });
    document.body.append(p);
    const el = consumer(p);
    el.connectedCallback();
    el.remove();
    p.value = "a";
    endHydration();
    expect(el.log).toEqual([]);
  });

  test("a function prop is still waited for after the value arrives", () => {
    beginHydration();
    const p = provider({ context: {}, value: "a" });
    document.body.append(p);
    const el = consumer(p);
    el.setAttribute("data-hp", JSON.stringify({ __afwFn: ["onSave"] }));
    el._props = { onSave: null };
    el.onSave = null;
    el.connectedCallback();
    p.value = "a";
    expect(el.log).toEqual([]);
    el.onSave = () => {};
    hydrationPropSet(el, "onSave");
    expect(el.log).toEqual([["a", "adopt", 1]]);
  });

  test("the effect that sets the value does not subscribe to what the consumer reads", () => {
    beginHydration();
    const p = provider({ context: {}, value: "a" });
    document.body.append(p);
    consumer(p).connectedCallback();
    let runs = 0;
    effect(() => {
      runs++;
      p.value = "a";
    });
    p.value = "b";
    expect(runs).toBe(1);
  });

  test("outside hydration nothing waits", () => {
    const p = provider();
    document.body.append(p);
    const el = consumer(p);
    el.connectedCallback();
    expect(el.log).toEqual([[undefined, "build", 1]]);
  });
});
