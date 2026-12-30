import { describe, expect, test } from "runtime:test";

import { resetWarnings } from "../core/dev.js";
import { effect, signal } from "../core/signals.js";
import { bindAttr, bindChild, bindList, bindSpread, bindText, eventHandler, setAttr, setHandler, setProp } from "./dom.js";

function render(items, keyFn) {
  const parent = document.createElement("div");
  bindList(
    parent,
    () => items.value,
    (sig) => {
      const el = document.createElement("section");
      el.dataset.bornAs = sig.value.id ?? String(sig.value);
      return el;
    },
    keyFn,
  );
  return parent;
}

function captureWarnings(fn) {
  resetWarnings();
  const original = console.warn;
  const out = [];
  console.warn = (m) => out.push(m);
  try {
    fn();
  } finally {
    console.warn = original;
  }
  return out;
}

// The index-key fallback (SPEC §5.4.4) silently re-points surviving nodes at
// their neighbour's data on a splice/reorder, so per-node state follows the wrong
// item. It stays the spec'd default; these cover the dev warning that fires at the
// exact reconcile where it goes wrong, and stays quiet when it cannot.
describe("bindList — keyless index-fallback warning", () => {
  test("warns when a keyless list reorders", () => {
    const items = signal([{ id: "W0" }, { id: "W1" }, { id: "W2" }]);
    const warnings = captureWarnings(() => {
      render(items, undefined);
      items.value = [items.value[0], items.value[2]]; // close middle W1
    });
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toContain("moved from index 2 to 1");
    console.log(warnings[0]);
  });

  test("warns only once, however many reorders follow", () => {
    const a = { id: "a" }, b = { id: "b" }, c = { id: "c" };
    const items = signal([a, b, c]);
    const warnings = captureWarnings(() => {
      render(items, undefined);
      items.value = [a, c];
      items.value = [c, a];
      items.value = [c];
    });
    expect(warnings.length).toBe(1);
  });

  test("silent when a key is supplied", () => {
    const items = signal([{ id: "W0" }, { id: "W1" }, { id: "W2" }]);
    const warnings = captureWarnings(() => {
      render(items, (i) => i.id);
      items.value = [items.value[0], items.value[2]];
    });
    expect(warnings).toEqual([]);
  });

  test("silent for append-only keyless lists (indices stay put)", () => {
    const a = { id: "a" }, b = { id: "b" };
    const items = signal([a]);
    const warnings = captureWarnings(() => {
      render(items, undefined);
      items.value = [a, b];
    });
    expect(warnings).toEqual([]);
  });

  test("silent for keyless primitive lists", () => {
    const items = signal(["a", "b", "c"]);
    const warnings = captureWarnings(() => {
      const parent = document.createElement("div");
      bindList(parent, () => items.value, () => document.createElement("li"), undefined);
      items.value = ["c", "a"];
    });
    expect(warnings).toEqual([]);
  });

  test("keyed lists destroy the right node", () => {
    const items = signal([{ id: "W0" }, { id: "W1" }, { id: "W2" }]);
    const parent = render(items, (i) => i.id);
    items.value = [items.value[0], items.value[2]];
    const after = [...parent.querySelectorAll("section")];
    expect(after.map((n) => n.dataset.bornAs)).toEqual(["W0", "W2"]);
  });
});

describe("bindList — the index", () => {
  const list = (keyFn, liveIndex) => {
    const items = signal(["a", "b", "c"]);
    const seen = [];
    const ul = document.createElement("ul");
    bindList(ul, () => items.value, (item, index) => {
      const li = document.createElement("li");
      seen.push(index);
      bindText(li.appendChild(document.createTextNode("")), () => item.value + (liveIndex ? index.value : index));
      return li;
    }, keyFn, liveIndex);
    return { items, seen, ul };
  };

  test("a live index follows a keyed item that moves, and new items get their own", () => {
    const { items, ul } = list((x) => x, true);
    expect(ul.textContent).toBe("a0b1c2");
    const [, b] = ul.children;
    items.value = ["c", "b", "d"];
    expect(ul.textContent).toBe("c0b1d2");
    items.value = ["b"];
    expect(ul.textContent).toBe("b0");
    expect(ul.children[0]).toBe(b);
  });

  test("without it, an item is given a plain number", () => {
    expect(list((x) => x).seen).toEqual([0, 1, 2]);
    expect(list().seen).toEqual([0, 1, 2]);
  });
});

describe("bindList — multi-node items", () => {
  // An item that is a fragment holding a conditional: `x => x % 2 ? <li.odd/> : <li.even/>`.
  const parityItem = (x) => {
    const frag = document.createDocumentFragment();
    const anchor = document.createComment("");
    frag.appendChild(anchor);
    bindChild(anchor, () => {
      const li = document.createElement("li");
      li.className = x.value.n % 2 ? "odd" : "even";
      li.textContent = x.value.n;
      return li;
    });
    return frag;
  };
  const shown = (ul) => [...ul.querySelectorAll("li")].map((li) => li.className + li.textContent);

  test("an item whose conditional swapped is removed whole", () => {
    const items = signal([{ n: 1 }, { n: 2 }]);
    const ul = document.createElement("ul");
    bindList(ul, () => items.value, parityItem);
    expect(shown(ul)).toEqual(["odd1", "even2"]);
    items.value = [{ n: 2 }]; // index 0 swaps odd → even; index 1 goes
    expect(shown(ul)).toEqual(["even2"]);
    items.value = [];
    expect(shown(ul)).toEqual([]);
  });

  test("a keyed item whose conditional swapped moves with its new nodes", () => {
    const a = { id: "a", n: 1 };
    const b = { id: "b", n: 2 };
    const items = signal([a, b]);
    const ul = document.createElement("ul");
    bindList(ul, () => items.value, parityItem, (x) => x.id);
    items.value = [{ id: "a", n: 4 }, b]; // a swaps to even
    expect(shown(ul)).toEqual(["even4", "even2"]);
    items.value = [b, { id: "a", n: 4 }]; // and moves after b
    expect(shown(ul)).toEqual(["even2", "even4"]);
    expect(ul.querySelectorAll("li").length).toBe(2);
  });
});

// A component host that does not declare `value`/`disabled`/… gets them as attributes, so
// a `...rest` snapshot (which reads attributes) forwards them to the element it renders.
// `{show ? items.map(…) : <i/>}`: the list branch is a fragment, which empties into the
// page on insert. Swapping it out must remove its items — including ones the list added
// after the branch was built — not leave them beside the next branch.
describe("bindChild — a branch that renders a list", () => {
  const list = (items) => {
    const frag = document.createDocumentFragment();
    bindList(frag, () => items.value, (x) => {
      const b = document.createElement("b");
      b.textContent = x.value;
      return b;
    }, (x) => x);
    return frag;
  };

  test("swapping it out removes every item, even ones added since", () => {
    const show = signal(true);
    const items = signal(["a", "b"]);
    const host = document.createElement("div");
    const anchor = document.createComment("");
    host.appendChild(anchor);
    bindChild(anchor, () => (show.value ? list(items) : document.createElement("i")));
    expect(host.textContent).toBe("ab");
    items.value = ["a", "b", "c"]; // the list grows inside the branch
    expect(host.textContent).toBe("abc");
    show.value = false;
    expect([host.querySelectorAll("b").length, host.querySelectorAll("i").length]).toEqual([0, 1]);
    show.value = true;
    expect(host.textContent).toBe("abc");
    expect(host.querySelectorAll("b").length).toBe(3);
  });

  test("re-running with the list still chosen replaces it, never doubles it", () => {
    const keys = signal(["Ctrl", "K"]);
    const host = document.createElement("kbd");
    const anchor = document.createComment("");
    host.appendChild(anchor);
    bindChild(anchor, () => (keys.value.length ? list(keys) : null));
    keys.value = ["Ctrl", "K"]; // a new array with the same keys
    expect(host.textContent).toBe("CtrlK");
    keys.value = [];
    expect(host.textContent).toBe("");
  });
});

describe("setProp on a component host", () => {
  class Plain extends HTMLElement {}
  if (!customElements.get("afw-test-plain-host")) customElements.define("afw-test-plain-host", Plain);
  class Declares extends HTMLElement {
    set value(v) { this._v = v; }
    get value() { return this._v; }
  }
  if (!customElements.get("afw-test-declares-host")) customElements.define("afw-test-declares-host", Declares);

  test("undeclared value/disabled/checked land as attributes", () => {
    const el = document.createElement("afw-test-plain-host");
    setProp(el, "value", "delete");
    setProp(el, "disabled", true);
    setProp(el, "checked", false);
    expect(el.getAttribute("value")).toBe("delete");
    expect(el.getAttribute("disabled")).toBe("");
    expect(el.hasAttribute("checked")).toBe(false);
    setProp(el, "disabled", false);
    expect(el.hasAttribute("disabled")).toBe(false);
  });

  test("a declared prop still receives the property, rich values included", () => {
    const el = document.createElement("afw-test-declares-host");
    const rich = { a: 1 };
    setProp(el, "value", rich);
    expect(el.value).toBe(rich);
    expect(el.hasAttribute("value")).toBe(false);
  });

  test("a plain element keeps property semantics", () => {
    const input = document.createElement("input");
    setProp(input, "value", "typed");
    expect(input.value).toBe("typed");
    expect(input.hasAttribute("value")).toBe(false);
  });
});

// `on*` props on a child component: a declared callback or standard handler is a
// property; any other event is a listener on the host (it bubbles up from the content).
describe("select and textarea values", () => {
  const option = (value, disabled = false) => {
    const el = document.createElement("option");
    el.value = value;
    el.textContent = value.toUpperCase();
    el.disabled = disabled;
    return el;
  };
  const selectOf = (...values) => {
    const el = document.createElement("select");
    el.append(...values.map((v) => option(v)));
    return el;
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const choose = (el, value) => {
    el.value = value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  test("follows its signal", () => {
    const el = selectOf("a", "b", "c");
    const value = signal("b");
    bindAttr(el, "value", () => value.value);
    expect(el.value).toBe("b");
    value.value = "c";
    expect(el.value).toBe("c");
  });

  test("options that arrive or are replaced later still show the value", async () => {
    const el = document.createElement("select");
    bindAttr(el, "value", () => "b");
    el.append(option("a"), option("b"));
    await settle();
    expect(el.value).toBe("b");
    el.replaceChildren(option("x"), option("a"), option("b"));
    await settle();
    expect(el.value).toBe("b");
  });

  test("a user's choice survives new options, until the value is set again", async () => {
    const el = selectOf("a", "b");
    const value = signal("a");
    bindAttr(el, "value", () => value.value);
    choose(el, "b");
    el.append(option("c"));
    await settle();
    expect(el.value).toBe("b");
    value.value = "c";
    expect(el.value).toBe("c");
  });

  test("a choice the app stores is the new value, not a stray one", async () => {
    const el = selectOf("a", "b");
    const value = signal("a");
    bindAttr(el, "value", () => value.value);
    el.onchange = () => (value.value = el.value);
    choose(el, "b");
    el.replaceChildren(option("a"), option("b"));
    await settle();
    expect(el.value).toBe("b");
  });

  test("a value no option has falls back to the first enabled one, as the server HTML does", () => {
    const el = document.createElement("select");
    el.append(option("a", true), option("b"), option("c"));
    const value = signal("c");
    bindAttr(el, "value", () => value.value);
    value.value = "zz";
    expect(el.value).toBe("b");
  });

  test("an absent value leaves the options' own selection alone", () => {
    const el = selectOf("a", "b");
    el.options[1].selected = true;
    bindAttr(el, "value", () => undefined);
    expect(el.value).toBe("b");
  });

  test("multiple takes a list", () => {
    const el = selectOf("a", "b", "c");
    el.multiple = true;
    const value = signal(["a", "c"]);
    bindAttr(el, "value", () => value.value);
    const chosen = () => [...el.options].filter((o) => o.selected).map((o) => o.value);
    expect(chosen()).toEqual(["a", "c"]);
    value.value = ["b"];
    expect(chosen()).toEqual(["b"]);
  });

  test("an undefined value is an empty field, not the word", () => {
    for (const tag of ["input", "textarea"]) {
      const el = document.createElement(tag);
      bindAttr(el, "value", () => undefined);
      expect(el.value).toBe("");
    }
  });
});

/** One spread of a constant object, as the compiler emits it. */
const spread = (el, obj, asProps) => bindSpread(el, () => obj, asProps);

describe("spread", () => {
  test("skips keys that would throw or run as code on a host element, and says so once", () => {
    const el = document.createElement("div");
    const data = JSON.parse('{"x><script>":"v","a b":"v","onclick":"alert(1)","ONERROR":"alert(1)","id":"ok"}');
    const warnings = captureWarnings(() => {
      spread(el, data, false);
      spread(el, data, false);
    });
    expect([...el.attributes].map((a) => a.name)).toEqual(["id"]);
    expect(warnings.length).toBe(4);
    expect(warnings[0]).toContain("skipped the key");
  });

  test("a function handler still works", () => {
    const el = document.createElement("button");
    let clicks = 0;
    spread(el, { onclick: () => clicks++ }, false);
    el.click();
    expect(clicks).toBe(1);
  });

  test("data cannot set a component host's markup or prototype", () => {
    const el = document.createElement("afw-spread-host");
    const proto = Object.getPrototypeOf(el);
    captureWarnings(() => spread(el, JSON.parse('{"innerHTML":"<img src=x>","__proto__":{"a":1},"label":"ok"}'), true));
    expect(el.childNodes.length).toBe(0);
    expect(Object.getPrototypeOf(el)).toBe(proto);
    expect(el.getAttribute("label")).toBe("ok");
  });

  test("keys a component does not declare land as attributes, for its ...rest", () => {
    const el = document.createElement("afw-spread-rest");
    spread(el, { class: ["a", { b: true }], name: "n", "aria-label": "x", autocomplete: "off", count: 2, gone: null }, true);
    expect(Object.fromEntries([...el.attributes].map((a) => [a.name, a.value]))).toEqual({ class: "a b", name: "n", "aria-label": "x", autocomplete: "off", count: "2" });
    setProp(el, "class", "after"); // written after the spread, it wins
    expect(el.getAttribute("class")).toBe("after");
  });

  test("rich or unsafe values a component does not declare stay off its attributes", () => {
    const el = document.createElement("afw-spread-rich");
    const row = { id: 1 };
    const pick = () => {};
    spread(el, { row, pick, "a b": "v", onfocusout: "alert(1)" }, true);
    expect(el.attributes.length).toBe(0);
    expect(el.row).toBe(row);
    expect(el.pick).toBe(pick);
  });

  test("an object style on a component is applied, and cleared", () => {
    const el = document.createElement("afw-spread-style");
    setProp(el, "style", { width: 8, color: "red" });
    expect([el.style.width, el.style.color]).toEqual(["8px", "red"]);
    setProp(el, "style", undefined);
    expect(el.hasAttribute("style")).toBe(false);
  });

  test("a forwarded flag is on, and an empty value stays empty", () => {
    const el = document.createElement("input");
    spread(el, { disabled: "", checked: "", value: "" }, false);
    expect([el.disabled, el.checked, el.value]).toEqual([true, true, ""]);
    spread(el, { disabled: false }, false);
    expect(el.disabled).toBe(false);
  });

  test("setting a component's prop in an effect does not subscribe to it", () => {
    const prop = signal("a");
    const el = document.createElement("afw-spread-reactive");
    Object.defineProperty(el, "html", { get: () => prop.value, set: (v) => (prop.value = v) });
    let runs = 0;
    const stop = effect(() => {
      runs++;
      if (runs > 5) return; // a loop, not a hang, when this breaks
      setProp(el, "html", `<b>${runs}</b>`);
      spread(el, { html: `<i>${runs}</i>` }, true);
    });
    expect(runs).toBe(1);
    stop();
  });

  test("a string for a boolean property keeps its attribute meaning", () => {
    const el = document.createElement("afw-spread-boolean");
    spread(el, { hidden: "", spellcheck: "false" }, true);
    expect(el.hasAttribute("hidden")).toBe(true);
    expect(el.getAttribute("spellcheck")).toBe("false");
    setProp(el, "hidden", false);
    expect(el.hasAttribute("hidden")).toBe(false);
  });

  test("a component may declare a prop with such a name", () => {
    const el = document.createElement("afw-spread-declared");
    el._props = { innerHTML: {} };
    let got;
    Object.defineProperty(el, "innerHTML", { set: (v) => (got = v) });
    spread(el, { innerHTML: "x" }, true);
    expect(got).toBe("x");
  });
});

describe("setHandler", () => {
  class WithCallback extends HTMLElement {
    set onPick(fn) { this._pick = fn; }
    get onPick() { return this._pick; }
  }
  if (!customElements.get("afw-test-handler-host")) customElements.define("afw-test-handler-host", WithCallback);

  test("a declared callback prop receives the function", () => {
    const el = document.createElement("afw-test-handler-host");
    const fn = () => {};
    setHandler(el, "onPick", fn);
    expect(el._pick).toBe(fn);
  });

  test("a standard handler is the property; focusout and custom events are listeners", () => {
    const el = document.createElement("afw-test-handler-host");
    const inner = document.createElement("input");
    el.append(inner);
    document.body.append(el);
    const seen = [];
    setHandler(el, "onclick", () => seen.push("click"));
    setHandler(el, "onfocusout", () => seen.push("focusout"));
    setHandler(el, "onsaved", () => seen.push("saved"));
    expect(typeof el.onclick).toBe("function");
    inner.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    inner.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    inner.dispatchEvent(new CustomEvent("saved", { bubbles: true }));
    expect(seen).toEqual(["click", "focusout", "saved"]);
    el.remove();
  });
});

describe("eventHandler", () => {
  const no = () => false;

  test("drops the result, and passes on the event and `this`", () => {
    const el = document.createElement("a");
    const seen = [];
    el.onclick = eventHandler(function (e) { seen.push(this === el, e.type); return false; });
    expect(el.onclick(new Event("click"))).toBe(undefined);
    expect(seen).toEqual([true, "click"]);
  });

  test("leaves anything but a function alone", () => {
    for (const value of [null, undefined, "x"]) expect(eventHandler(value)).toBe(value);
  });

  test("setAttr, setProp and setHandler use it for the browser's own handlers", () => {
    for (const set of [setAttr, setProp, setHandler]) {
      const el = document.createElement("div");
      set(el, "onclick", no);
      expect(el.onclick(new Event("click"))).toBe(undefined);
    }
  });

  test("a callback prop a component declares keeps its result, whatever its name", () => {
    const el = document.createElement("div");
    el._props = { onclick: null };
    for (const set of [setProp, setHandler]) {
      set(el, "onclick", no);
      expect(el.onclick).toBe(no);
    }
  });
});

// `bindChild(anchor, fn, conds)`: the compiler lifts the tests of a `? :` / `&&` chain into
// `conds`, and the region rebuilds only when a test's result changes — not on every change
// to what the tests read. `{items.length === 0 ? <Empty/> : <ul>…</ul>}` keeps its `<ul>`.
describe("bindChild — lifted conditions", () => {
  const mount = (fn, conds) => {
    const host = document.createElement("div");
    const anchor = document.createComment("");
    host.appendChild(anchor);
    bindChild(anchor, fn, conds);
    return host;
  };

  test("keeps the branch while the condition's result holds", () => {
    const items = signal(["a"]);
    let builds = 0;
    const host = mount(
      (m) => (m[0] ? document.createElement("p") : (builds++, document.createElement("ul"))),
      [() => !!(items.value.length === 0)],
    );
    const ul = host.querySelector("ul");
    items.value = ["a", "b"];
    expect(host.querySelector("ul")).toBe(ul);
    expect(builds).toBe(1);
    items.value = [];
    expect(host.querySelector("p")).toBeTruthy();
    expect(host.querySelector("ul")).toBe(null);
    items.value = ["c"];
    expect(builds).toBe(2);
  });

  test("an && left side renders its own falsy value", () => {
    const count = signal(0);
    const host = mount(
      (m) => m[0] && document.createElement("b"),
      [() => { const v = count.value; return v ? true : v; }],
    );
    expect(host.textContent).toBe("0");
    count.value = 3;
    expect(host.querySelectorAll("b").length).toBe(1);
    const b = host.querySelector("b");
    count.value = 4;
    expect(host.querySelector("b")).toBe(b);
  });

  test("a branch still follows what it reads itself", () => {
    const ok = signal(true);
    const name = signal("Ada");
    const host = mount((m) => (m[0] ? name.value : document.createElement("i")), [() => !!ok.value]);
    expect(host.textContent).toBe("Ada");
    name.value = "Grace";
    expect(host.textContent).toBe("Grace");
  });

  test("flipping the condition disposes the old branch before its bindings run", () => {
    const user = signal({ name: "Ada" });
    const seen = [];
    const host = mount(
      (m) => {
        if (!m[0]) return null;
        const b = document.createElement("b");
        effect(() => { seen.push(user.value.name); b.textContent = user.value.name; });
        return b;
      },
      [() => { const v = user.value; return v ? true : v; }],
    );
    user.value = { name: "Grace" };
    expect(host.textContent).toBe("Grace");
    user.value = null; // the branch's effect would throw on `null.name`
    expect(host.textContent).toBe("");
    expect(seen).toEqual(["Ada", "Grace"]);
  });
});
