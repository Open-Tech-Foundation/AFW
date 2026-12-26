import { describe, expect, test } from "runtime:test";
import { createForm } from "../index.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const type = (form, path, value) => form.register(path).oninput({ target: { type: "text", value } });

/** A form whose checks are answered by hand: `checks[n].answer(errors)`. */
function manual(options) {
  const checks = [];
  const validate = (values, { path, signal }) =>
    new Promise((answer, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
      checks.push({ values, path, signal, answer });
    });
  const form = createForm({ initialValues: { a: "", b: "", user: { name: "" } }, validate, ...options });
  return { form, checks };
}

describe("signal and path", () => {
  test("a validator learns which field is checked", async () => {
    const { form, checks } = manual();
    form.register("user.name").onblur();
    form.handleSubmit(() => {})();
    expect(checks.map((c) => c.path)).toEqual(["user.name", ""]);
  });

  test("a new check of the field, of its parent or of the form aborts the one under way", async () => {
    for (const next of ["user.name", "user", ""]) {
      const { form, checks } = manual();
      form.register("user.name").onblur();
      if (next) form.register(next).onblur();
      else form.handleSubmit(() => {})();
      expect(checks.map((c) => c.signal.aborted)).toEqual([true, false]);
      expect(form.isValidating).toBe(true);
      checks[1].answer({ user: { name: "Taken" } });
      await wait(0);
      expect(form.register("user.name").error.value).toBe("Taken");
      expect(form.isValidating).toBe(false);
    }
  });

  test("another field's check, or one with a similar name, goes on", () => {
    const { form, checks } = manual({ initialValues: { a: "", ab: "" } });
    form.register("ab").onblur();
    form.register("a").onblur();
    expect(checks.map((c) => c.signal.aborted)).toEqual([false, false]);
  });

  test("editing the field, reset() and a list change abort", async () => {
    for (const change of [
      (form) => type(form, "a", "new"),
      (form) => form.reset(),
    ]) {
      const { form, checks } = manual();
      form.register("a").onblur();
      expect(form.isValidating).toBe(true);
      change(form);
      expect(checks[0].signal.aborted).toBe(true);
      expect(form.isValidating).toBe(false);
      await wait(0); // the validator's AbortError goes nowhere
      expect(form.isValid).toBe(true);
    }
    const { form, checks } = manual({ initialValues: { rows: ["x", "y"] } });
    form.register("rows.1").onblur();
    form.list("rows").remove(0);
    expect(checks[0].signal.aborted).toBe(true);
  });

  test("a submit's own check is not aborted by an edit", async () => {
    const { form, checks } = manual();
    const sent = [];
    const done = form.handleSubmit((values) => sent.push(values.a))();
    type(form, "a", "later");
    form.register("a").onblur();
    expect(checks[0].signal.aborted).toBe(false);
    checks[0].answer({});
    await done;
    expect(sent).toEqual([""]);
  });

  test("a validator that ignores the signal still cannot bring an old result in", async () => {
    const answers = [];
    const form = createForm({ initialValues: { a: "" }, validate: () => new Promise((resolve) => answers.push(resolve)) });
    form.register("a").onblur();
    type(form, "a", "new");
    answers[0]({ a: "Old" });
    await wait(0);
    expect(form.errors.a).toBe(undefined);
  });

  test("a signal asked for after the check was cancelled is aborted", async () => {
    let late;
    const form = createForm({
      initialValues: { a: "" },
      validate: async (_, context) => {
        await wait(1);
        late = context.signal.aborted;
      },
    });
    form.register("a").onblur();
    form.reset();
    await wait(10);
    expect(late).toBe(true);
  });

  test("a validator that fails by itself still rejects the submit", async () => {
    const form = createForm({ validate: async () => { throw new Error("offline"); } });
    await expect(form.handleSubmit(() => {})()).rejects.toThrow("offline");
    expect(form.isValidating).toBe(false);
    expect(form.isSubmitting).toBe(false);
  });
});

describe("debounce", () => {
  const counted = (options) => {
    const checked = [];
    const form = createForm({
      initialValues: { a: "", b: "" },
      debounce: 20,
      validate: (values, { path }) => (checked.push([path, values.a]), values.a === "ok" ? {} : { a: "Bad", b: "Bad" }),
      ...options,
    });
    return { form, checked };
  };

  test("onChange checks on creation, then once after the typing", async () => {
    const { form, checked } = counted({ mode: "onChange" });
    expect(checked.length).toBe(1);
    for (const value of ["o", "ok"]) type(form, "a", value);
    expect(form.errors.a).toBe("Bad");
    await wait(50);
    expect(checked).toEqual([["", ""], ["", "ok"]]);
    expect(form.isValid).toBe(true);
  });

  test("fields wait separately, and leaving one checks it at once", async () => {
    const { form, checked } = counted();
    form.register("a").onblur();
    type(form, "a", "x");
    type(form, "b", "y");
    expect(checked.length).toBe(1);
    form.register("a").onblur();
    expect(checked).toEqual([["a", ""], ["a", "x"]]);
    await wait(50);
    expect(checked.slice(2)).toEqual([["b", "x"]]);
  });

  test("submitting checks at once, and no late check follows; nor after reset()", async () => {
    const { form, checked } = counted();
    form.setError("a", "Bad");
    type(form, "a", "ok");
    const sent = [];
    await form.handleSubmit((values) => sent.push(values.a))();
    expect(sent).toEqual(["ok"]);
    form.setError("a", "Bad");
    type(form, "a", "x");
    form.reset();
    await wait(50);
    expect(checked).toEqual([["", "ok"]]);
    expect(form.isValid).toBe(true);
  });

  test("typing aborts the check of the old value before the pause is over", async () => {
    const { form, checks } = manual({ debounce: 20 });
    form.setError("a", "Taken");
    form.register("a").onblur();
    type(form, "a", "new");
    expect(checks[0].signal.aborted).toBe(true);
    expect(checks.length).toBe(1);
    await wait(50);
    expect(checks[1].values.a).toBe("new");
  });
});
