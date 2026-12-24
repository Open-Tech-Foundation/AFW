// What a component library needs of `register()`: values that are no text, and errors that
// are ready to show.

import { expect, test } from "runtime:test";
import { createForm } from "../index.js";

const required = (keys) => (values) => Object.fromEntries(keys.filter((k) => !values[k]?.length).map((k) => [k, "Required"]));

test("onValueChange writes a value as it is, and validates like typing", () => {
  const seen = [];
  const form = createForm({
    initialValues: { seats: 1, tags: [] },
    validate: (values) => (seen.push(values.seats), values.seats > 3 ? { seats: "Too many" } : {}),
  });
  form.register("seats").onValueChange(5);
  expect(form.values.seats).toBe(5);
  expect(seen).toEqual([]); // onBlur mode: not yet
  form.register("seats").onblur();
  expect(form.errors.seats).toBe("Too many");
  form.register("seats").onValueChange(2);
  expect(form.errors.seats).toBeUndefined();
  form.register("tags").onValueChange(["a", "b"]);
  expect([...form.values.tags]).toEqual(["a", "b"]);
});

test("a refused submit touches fields without a value and empty lists", async () => {
  const form = createForm({ initialValues: { tags: [], name: "" }, validate: required(["tags", "email", "name"]) });
  const touched = (path) => form.register(path).isTouched.value;
  expect([touched("tags"), touched("email"), touched("name")]).toEqual([false, false, false]);
  let sent = false;
  await form.handleSubmit(() => (sent = true))();
  expect(sent).toBe(false);
  expect([touched("tags"), touched("email"), touched("name")]).toEqual([true, true, true]);
  form.reset();
  expect([touched("tags"), touched("email"), touched("name")]).toEqual([false, false, false]);
});

test("a list counts as touched only when a part of it is", () => {
  const form = createForm({ initialValues: { items: [{ qty: 1 }] } });
  const items = form.register("items");
  expect(items.isTouched.value).toBe(false);
  form.register("items.0.qty").onblur();
  expect(items.isTouched.value).toBe(true);
});

test("editing while a submit is being validated does not let it through", async () => {
  const form = createForm({
    initialValues: { name: "", note: "" },
    mode: "onChange",
    validate: async (values) => {
      await new Promise((resolve) => setTimeout(resolve, values.note ? 60 : 20));
      return values.name ? {} : { name: "Required" };
    },
  });
  let sent = false;
  const submit = form.handleSubmit(() => (sent = true))();
  form.register("note").onValueChange("typing");
  await submit;
  expect(sent).toBe(false);
  expect(form.errors.name).toBe("Required");
});

test("reset restores a list that got longer or shorter", () => {
  const form = createForm({ initialValues: { tags: ["a"], sizes: ["s", "m"] } });
  form.values.tags.push("b", "c");
  form.register("sizes").onValueChange([]);
  form.reset();
  expect(JSON.stringify(form.values)).toBe('{"tags":["a"],"sizes":["s","m"]}');
  expect(form.isChanged).toBe(false);
});

test("a refused submit focuses the first field with an error", async () => {
  document.body.innerHTML = `<form><input name="ok"><input type="hidden" name="bad"><input name="user.name"><textarea name="bad"></textarea><button>Go</button></form>`;
  const [formEl, button] = ["form", "button"].map((s) => document.querySelector(s));
  const event = () => ({ preventDefault() {}, currentTarget: formEl });
  const at = () => document.activeElement.name || document.activeElement.tagName;
  const run = async (options, fn = () => {}) => {
    button.focus();
    await createForm({ initialValues: { ok: "x" }, ...options }).handleSubmit(fn)(event());
    return at();
  };
  expect(await run({ validate: () => ({ bad: "Required", user: { name: "Required" } }) })).toBe("user.name");
  expect(await run({ validate: () => ({ bad: "Required" }) })).toBe("bad");
  expect(await run({ validate: () => ({ bad: "Required" }), focusError: false })).toBe("BUTTON");
  expect(await run({})).toBe("BUTTON");
  // The server's refusal.
  const form = createForm({ initialValues: { ok: "x" } });
  button.focus();
  await form.handleSubmit(async () => form.setError("ok", "Taken"))(event());
  expect(at()).toBe("ok");
  document.body.innerHTML = "";
});
