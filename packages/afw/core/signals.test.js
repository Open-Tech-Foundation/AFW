import { describe, expect, test } from "runtime:test";

import { onError } from "./errors.js";
import { __enterBody, __leaveBody, __onBodyRead, batch, computed, effect, scope, signal, untracked } from "./signals.js";

test("disposing a derived value releases its subscriptions and keeps its last value", () => {
  const source = signal(1);
  const value = computed(() => source.value * 2);
  let runs = 0;
  const stop = effect(() => { value.value; runs++; });
  expect(value.value).toBe(2);
  value.dispose();
  value.dispose();
  source.value = 2;
  expect(runs).toBe(1);
  expect(value.value).toBe(2);
  stop();
});

test("a scope disposes its derived values as well as its effects", () => {
  const source = signal(1);
  const owned = scope(() => computed(() => source.value * 2));
  expect(owned.result.value).toBe(2);
  owned.dispose();
  source.value = 2;
  expect(owned.result.value).toBe(2);
});

test("a throwing effect cleanup still detaches its dependencies", () => {
  const source = signal(1);
  let runs = 0;
  const stop = effect(() => {
    source.value;
    runs++;
    return () => { throw new Error("cleanup failure"); };
  });
  expect(stop).toThrow("cleanup failure");
  source.value = 2;
  expect(runs).toBe(1);
  stop();
});

test("a scope tears down all owned consumers even when a cleanup throws", () => {
  const source = signal(1);
  let runs = 0;
  const owned = scope(() => {
    effect(() => { source.value; return () => { throw new Error("first cleanup"); }; });
    effect(() => { source.value; runs++; });
    const value = computed(() => source.value * 2);
    value.value;
    return value;
  });
  expect(() => owned.dispose()).toThrow("first cleanup");
  source.value = 2;
  expect(runs).toBe(1);
  expect(owned.result.value).toBe(2);
  owned.dispose();
});

describe("signal", () => {
  test("reads and writes a value", () => {
    const count = signal(1);
    expect(count.value).toBe(1);
    count.value = 2;
    expect(count.value).toBe(2);
  });
});

describe("effect", () => {
  test("runs immediately and re-runs on dependency change", () => {
    const count = signal(0);
    const seen = [];
    effect(() => seen.push(count.value));
    count.value = 1;
    count.value = 2;
    expect(seen).toEqual([0, 1, 2]);
  });

  test("does not re-run when the value is unchanged (Object.is)", () => {
    const count = signal(0);
    let runs = 0;
    effect(() => {
      count.value;
      runs++;
    });
    count.value = 0;
    expect(runs).toBe(1);
  });

  test("tracks dependencies dynamically", () => {
    const toggle = signal(true);
    const a = signal("a");
    const b = signal("b");
    const seen = [];
    effect(() => seen.push(toggle.value ? a.value : b.value));

    // Currently depends on `a`, not `b`.
    b.value = "b2";
    expect(seen).toEqual(["a"]);

    toggle.value = false; // now reads b
    a.value = "a2"; // no longer a dependency
    expect(seen).toEqual(["a", "b2"]);
  });

  test("dispose stops further runs and calls cleanup", () => {
    const count = signal(0);
    const seen = [];
    let cleaned = 0;
    const dispose = effect(() => {
      seen.push(count.value);
      return () => cleaned++;
    });
    count.value = 1;
    dispose();
    count.value = 2;
    expect(seen).toEqual([0, 1]);
    // cleanup ran before the re-run at value=1, then again on dispose.
    expect(cleaned).toBe(2);
  });

  test("cleanup runs before each re-run", () => {
    const count = signal(0);
    const order = [];
    effect(() => {
      const v = count.value;
      order.push(`run:${v}`);
      return () => order.push(`cleanup:${v}`);
    });
    count.value = 1;
    expect(order).toEqual(["run:0", "cleanup:0", "run:1"]);
  });
});

describe("computed", () => {
  test("derives and caches until a dependency changes", () => {
    const n = signal(2);
    let calls = 0;
    const double = computed(() => {
      calls++;
      return n.value * 2;
    });

    expect(calls).toBe(0); // lazy: not computed until read
    expect(double.value).toBe(4);
    expect(double.value).toBe(4);
    expect(calls).toBe(1); // cached

    n.value = 3;
    expect(calls).toBe(1); // still lazy: no subscriber forced recompute
    expect(double.value).toBe(6);
    expect(calls).toBe(2);
  });

  test("effect re-runs when a computed dependency changes", () => {
    const n = signal(1);
    const double = computed(() => n.value * 2);
    const seen = [];
    effect(() => seen.push(double.value));
    n.value = 5;
    expect(seen).toEqual([2, 10]);
  });

  test("diamond dependency runs the effect once per change (glitch-free)", () => {
    const a = signal(1);
    const b = computed(() => a.value + 1);
    const c = computed(() => a.value + 2);
    let runs = 0;
    effect(() => {
      b.value;
      c.value;
      runs++;
    });
    expect(runs).toBe(1);
    a.value = 10;
    expect(runs).toBe(2); // not 3
  });
});

describe("batch", () => {
  test("coalesces multiple writes into a single effect run", () => {
    const a = signal(1);
    const b = signal(2);
    let runs = 0;
    let sum = 0;
    effect(() => {
      sum = a.value + b.value;
      runs++;
    });
    batch(() => {
      a.value = 10;
      b.value = 20;
    });
    expect(sum).toBe(30);
    expect(runs).toBe(2); // initial + one batched run
  });
});

describe("scope", () => {
  test("dispose stops every effect created inside", () => {
    const s = signal(0);
    let runsA = 0;
    let runsB = 0;
    const sc = scope(() => {
      effect(() => { runsA++; s.value; });
      effect(() => { runsB++; s.value; });
      return "result";
    });
    expect(sc.result).toBe("result");

    s.value = 1;
    expect(runsA).toBe(2);
    expect(runsB).toBe(2);

    sc.dispose();
    s.value = 2;
    expect(runsA).toBe(2); // no re-run after dispose
    expect(runsB).toBe(2);
  });

  test("an inner scope claims its effects away from the outer one", () => {
    const s = signal(0);
    let outerRuns = 0;
    let innerRuns = 0;
    let inner;
    const outer = scope(() => {
      effect(() => { outerRuns++; s.value; });
      inner = scope(() => {
        effect(() => { innerRuns++; s.value; });
      });
    });

    outer.dispose(); // must not touch the inner scope's effect
    s.value = 1;
    expect(outerRuns).toBe(1);
    expect(innerRuns).toBe(2);

    inner.dispose();
    s.value = 2;
    expect(innerRuns).toBe(2);
  });

  test("effects created during a flush re-run don't join an ambient scope", () => {
    // A region effect creating children on re-run manages them itself; the
    // scope that happened to be open when the *write* occurred must not adopt
    // them (it would dispose another region's live bindings).
    const trigger = signal(0);
    const s = signal(0);
    let childRuns = 0;
    effect(() => {
      if (trigger.value > 0) {
        effect(() => { childRuns++; s.value; });
      }
    });

    const ambient = scope(() => {
      trigger.value = 1; // re-runs the outer effect, which creates the child
    });
    ambient.dispose();

    s.value = 1; // child must still be alive — ambient never owned it
    expect(childRuns).toBe(2);
  });
});

test("a body's one-time read of a watched value is noticed; a tracked read is not", () => {
  let reads = 0;
  __onBodyRead(() => reads++);
  const count = (fn) => { const before = reads; scope(fn); return reads - before; };
  try {
    const query = signal(1, { watched: true });
    const other = signal(1);
    const derived = computed(() => query.value + 1);
    const chained = computed(() => derived.value + other.value);
    expect(count(() => other.value)).toBe(0);
    expect(count(() => query.value)).toBe(1);
    expect(count(() => chained.value)).toBe(1);
    expect(count(() => { effect(() => { query.value; chained.value; }); computed(() => query.value).value; })).toBe(1); // the derived value itself
    // What an effect derives from it, as a component's prop is, counts too.
    const prop = signal(0);
    effect(() => { prop.value = query.value * 2; });
    expect(count(() => prop.value)).toBe(1);
    // Also when the body read it, directly or through a derived value, before the effect ran.
    const early = signal(0);
    expect(count(() => { computed(() => early.value).value; })).toBe(0);
    expect(count(() => { effect(() => { early.value = query.value * 3; }); })).toBe(1);
    // A region built inside an effect is a body again.
    expect(count(() => { effect(() => { scope(() => query.value); }); })).toBe(1);
    // Component bodies outside a scope; event handlers are neither.
    const prev = __enterBody();
    query.value;
    __leaveBody(prev);
    query.value;
    expect(reads).toBe(7);
  } finally {
    __onBodyRead(null);
  }
});

test("a one-time read reports what it copied and whose body it was", () => {
  const seen = [];
  __onBodyRead((mask, owner) => seen.push([mask, owner]));
  const taken = () => seen.splice(0);
  const inside = (owner, fn) => { const prev = __enterBody(owner); try { return fn(); } finally { __leaveBody(prev); } };
  try {
    const query = signal(1, { watched: 1 });
    const path = signal("/", { watched: 4 });
    const both = computed(() => `${path.value}${query.value}`);
    inside("a", () => { query.value; inside("b", () => both.value); path.value; });
    expect(taken()).toEqual([[1, "a"], [5, "b"], [4, "a"]]);
    // A region an effect builds later still belongs to the body that made the effect.
    const open = signal(false);
    inside("a", () => effect(() => { if (open.value) scope(() => path.value); }));
    expect(taken()).toEqual([]);
    open.value = true;
    expect(taken()).toEqual([[4, "a"]]);
    // On purpose, once.
    expect(inside("a", () => untracked(() => path.value))).toBe("/");
    expect(taken()).toEqual([]);
  } finally {
    __onBodyRead(null);
  }
});

/** Run `fn` with errors collected instead of logged. */
function collectErrors(fn) {
  const errors = [];
  const stop = onError((error, context) => errors.push({ message: error.message, phase: context.phase }));
  try { fn(errors); } finally { stop(); }
  return errors;
}

describe("a derived value that throws", () => {
  test("its readers recover when the cause is gone", () => {
    const user = signal({ name: "ann" });
    const name = computed(() => user.value.name.toUpperCase());
    const greeting = computed(() => `Hi ${name.value}`);
    const seen = [];
    effect(() => { seen.push(greeting.value); });
    const errors = collectErrors(() => { user.value = null; });
    expect(errors.length).toBe(1);
    expect(errors[0].phase).toBe("effect");
    user.value = { name: "bob" };
    user.value = { name: "cy" };
    expect(seen).toEqual(["Hi ANN", "Hi BOB", "Hi CY"]);
  });

  test("throws the same error to every reader, computing once", () => {
    let runs = 0;
    const on = signal(false);
    const value = computed(() => { runs++; if (!on.value) throw new Error("off"); return 1; });
    expect(() => value.value).toThrow("off");
    expect(() => value.value).toThrow("off");
    expect(runs).toBe(1);
    on.value = true;
    expect(value.value).toBe(1);
  });

  test("a reader that catches runs again on failure and on recovery", () => {
    const n = signal(1);
    const value = computed(() => { if (n.value === 2) throw new Error("two"); return 1; });
    const seen = [];
    effect(() => { try { seen.push(value.value); } catch (e) { seen.push(e.message); } });
    n.value = 2;
    n.value = 3; // the same result as before the failure
    expect(seen).toEqual([1, "two", 1]);
  });
});

describe("unchanged derived values", () => {
  test("do not re-run their readers, through a chain too", () => {
    const n = signal(0);
    const big = computed(() => n.value > 5);
    let labels = 0;
    const label = computed(() => { labels++; return big.value ? "big" : "small"; });
    const seen = [];
    effect(() => { seen.push(label.value); });
    for (let i = 1; i <= 8; i++) n.value = i;
    expect(seen).toEqual(["small", "big"]);
    expect(labels).toBe(2);
  });

  test("an object result always counts as a change: it may be altered in place", () => {
    const n = signal(1);
    const list = [];
    const all = computed(() => { list.push(n.value); return list; });
    const seen = [];
    effect(() => { seen.push(all.value.length); });
    n.value = 2;
    expect(seen).toEqual([1, 2]);
  });

  test("a later source is not computed once an earlier one settled that the reader runs", () => {
    const user = signal({ name: "ann" });
    const signedIn = computed(() => user.value !== null);
    const name = computed(() => user.value.name);
    const seen = [];
    effect(() => { seen.push(signedIn.value ? name.value : "guest"); });
    expect(collectErrors(() => { user.value = null; })).toEqual([]);
    expect(seen).toEqual(["ann", "guest"]);
  });
});

describe("effects that feed themselves", () => {
  test("are stopped with an error, and the others still run", () => {
    const n = signal(0);
    const other = signal(0);
    const seen = [];
    let armed = false;
    effect(() => { if (n.value >= 0 && armed) { n.value++; other.value = 1; } });
    effect(() => { seen.push(other.value); });
    armed = true;
    const errors = collectErrors(() => { n.value = 1; });
    expect(errors.length).toBe(1);
    expect(errors[0].message).toContain("writes a value it also reads");
    expect(seen).toEqual([0, 1]);
  });

  test("two effects writing each other's source are stopped", () => {
    const a = signal(0), b = signal(0);
    let armed = false;
    effect(() => { const v = a.value; if (armed) b.value = v + 1; });
    effect(() => { const v = b.value; if (armed) a.value = v + 1; });
    armed = true;
    expect(collectErrors(() => { a.value = 1; }).length > 0).toBe(true);
  });

  test("one that settles is left alone, and runs again later", () => {
    const n = signal(0);
    const errors = collectErrors(() => {
      effect(() => { if (n.value % 500 !== 0) n.value++; });
      n.value = 1;
      expect(n.peek()).toBe(500);
      n.value = 501;
      expect(n.peek()).toBe(1000);
    });
    expect(errors).toEqual([]);
  });
});

test("an effect that throws as it is created does not stay subscribed", () => {
  const n = signal(0);
  let runs = 0;
  expect(() => effect(() => { runs++; n.value; throw new Error("no"); })).toThrow("no");
  n.value = 1;
  expect(runs).toBe(1);
});

test("a derived value first read by a component's setup still follows its sources", () => {
  const n = signal(1);
  const double = computed(() => n.value * 2);
  let runs = 0;
  // A parent's effect inserts the component, whose setup reads the derived value.
  effect(() => {
    runs++;
    const prev = __enterBody(null, true);
    try { double.value; } finally { __leaveBody(prev); }
  });
  n.value = 5;
  expect(double.value).toBe(10);
  expect(runs).toBe(1); // what the setup read is not the parent's business
});
