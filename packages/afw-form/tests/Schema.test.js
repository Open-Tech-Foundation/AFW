import { describe, expect, test } from "runtime:test";
import { z } from "zod";
import { createForm } from "../index.js";

const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));
/** A minimal Standard Schema: no library, so only the interface is relied on. */
const standard = (validate) => ({ "~standard": { version: 1, vendor: "test", validate } });
const type = (form, path, value) => form.register(path).oninput({ target: { type: "text", value } });

async function submit(form) {
  const calls = [];
  await form.handleSubmit((values) => calls.push(values))();
  return calls;
}

describe("schema", () => {
  test("zod: refuses invalid values, then hands the submit handler the schema's output", async () => {
    const form = createForm({
      schema: z.object({ email: z.email("Invalid email"), age: z.coerce.number().min(18, "Too young"), plan: z.string().default("free") }),
      initialValues: { email: "", age: "7" },
    });
    expect(await submit(form)).toEqual([]);
    expect(form.errors.email).toBe("Invalid email");
    expect(form.errors.age).toBe("Too young");
    expect(form.isValid).toBe(false);

    type(form, "email", "a@b.co");
    type(form, "age", "42");
    expect(await submit(form)).toEqual([{ email: "a@b.co", age: 42, plan: "free" }]);
    expect(form.values.age).toBe("42"); // the form keeps what was typed
    expect(form.isSubmitted).toBe(true);
  });

  test("errors reach nested fields and list items, and blur checks one field", () => {
    const form = createForm({
      schema: z.object({ user: z.object({ name: z.string().min(1, "Name?") }), tags: z.array(z.string().min(1, "Tag?")) }),
      initialValues: { user: { name: "" }, tags: ["ok", ""] },
    });
    form.register("tags.1").onblur();
    expect(form.register("tags.1").error.value).toBe("Tag?");
    expect(form.register("user.name").error.value).toBe(undefined);
    form.register("user.name").onblur();
    expect(form.register("user.name").error.value).toBe("Name?");
    type(form, "user.name", "Ada");
    expect(form.register("user.name").error.value).toBe(undefined);
  });

  test("a list's own error is not read as the error of its items", async () => {
    const form = createForm({ schema: z.object({ tags: z.array(z.string()).max(1, "Only one") }), initialValues: { tags: ["a", "b"] } });
    await submit(form);
    expect(form.errors.tags).toBe("Only one");
    expect(form.register("tags.0").error.value).toBe(undefined);
  });

  test("a schema can be async", async () => {
    const form = createForm({
      schema: z.object({ name: z.string().refine(async (v) => later(5, v !== "taken"), "Taken") }),
      initialValues: { name: "taken" },
    });
    const sent = submit(form);
    expect(form.isValidating).toBe(true);
    expect(await sent).toEqual([]);
    expect(form.isValidating).toBe(false);
    expect(form.errors.name).toBe("Taken");
    type(form, "name", "free");
    expect(await submit(form)).toEqual([{ name: "free" }]);
  });

  test("any Standard Schema: path segments as objects, the first issue of a field, a missing message", async () => {
    const issues = [
      { message: "First", path: [{ key: "a" }, { key: 0 }] },
      { message: "Second", path: ["a", 0] },
      { message: "", path: ["b"] },
    ];
    const form = createForm({ schema: standard(() => ({ issues })), initialValues: { a: ["x"], b: "" } });
    expect(await submit(form)).toEqual([]);
    expect(form.register("a.0").error.value).toBe("First");
    expect(form.errors.b).toBe("Invalid value");
  });

  test("a failure is never lost: an empty issue list, or a path that cannot be a field", async () => {
    for (const issues of [[], [{ message: "Bad key", path: ["__proto__", "x"] }]]) {
      const form = createForm({ schema: standard(() => ({ issues })) });
      expect(await submit(form)).toEqual([]);
      expect(form.isValid).toBe(false);
      expect({}.x).toBe(undefined);
    }
  });

  test("an output that is not an object, even undefined, reaches the handler", async () => {
    const form = createForm({ schema: standard(() => ({ value: undefined })), initialValues: { a: "x" } });
    expect(await submit(form)).toEqual([undefined]);
  });

  test("says what is wrong with the options", () => {
    const schema = z.object({});
    expect(() => createForm({ schema: {} })).toThrow("Standard Schema");
    expect(() => createForm({ validate: schema })).toThrow("as `schema`");
    expect(() => createForm({ validator: schema })).toThrow("as `schema`");
    expect(() => createForm({ schema, validate: () => ({}) })).toThrow("not both");
    // ArkType's schemas are functions.
    expect(() => createForm({ validate: Object.assign(() => ({}), schema["~standard"] && { "~standard": schema["~standard"] }) })).toThrow("as `schema`");
  });
});

describe("formError", () => {
  const schema = z
    .object({ password: z.string().min(1, "Required"), again: z.string() })
    .refine((v) => v.password === v.again, "Passwords do not match");

  test("holds an issue without a path, only after a check of the whole form", async () => {
    const form = createForm({ schema, initialValues: { password: "a", again: "" } });
    form.register("password").onblur();
    expect(form.formError).toBe(undefined);
    expect(await submit(form)).toEqual([]);
    expect(form.formError).toBe("Passwords do not match");
    expect(form.isValid).toBe(false);
    type(form, "again", "a"); // re-validates, as for a field's error
    expect(form.formError).toBe(undefined);
    expect(form.isValid).toBe(true);
  });

  test("validate can return it under an empty key, and setError sets it", async () => {
    const form = createForm({ initialValues: { a: "" }, validate: (v) => (v.a ? {} : { "": "Fill something in" }) });
    await submit(form);
    expect(form.formError).toBe("Fill something in");
    form.setError("", "");
    expect(form.formError).toBe(undefined);
    form.setError("", "Service down");
    expect(form.isValid).toBe(false);
    form.reset();
    expect(form.formError).toBe(undefined);
  });
});

describe("setErrors", () => {
  test("puts a server function's issues on the fields and the form", async () => {
    const form = createForm({ initialValues: { user: { email: "x" }, note: "" } });
    form.setError("note", "Old");
    await form.handleSubmit(() =>
      form.setErrors([{ message: "In use", path: ["user", "email"] }, { message: "Try again later" }]),
    )();
    expect(form.errors.user.email).toBe("In use");
    expect(form.errors.note).toBe(undefined);
    expect(form.formError).toBe("Try again later");
    expect(form.isSubmitted).toBe(false);
  });

  test("marks a field that has no value yet as touched, so its error shows", async () => {
    const form = createForm({});
    await form.handleSubmit(() => form.setErrors([{ message: "Pick one", path: ["plan"] }]))();
    expect(form.register("plan").isTouched.value).toBe(true);
  });

  test("takes an errors object, clears with an empty list, and refuses nothing at all", () => {
    const form = createForm({ initialValues: { user: { name: "" } } });
    form.setErrors({ "user.name": "Required" });
    expect(form.errors.user.name).toBe("Required");
    form.setErrors([]);
    expect(form.isValid).toBe(true);
    // `error.issues` of an error that has none: silence would hide the failure.
    expect(() => form.setErrors(undefined)).toThrow(TypeError);
  });
});

describe("validator functions", () => {
  test("an errors object may use dotted paths, also next to nested ones", async () => {
    const errors = { user: { name: "Nested" }, "user.email": "Dotted", "tags.0": "Item", "user.age": false };
    const form = createForm({ initialValues: { user: { name: "", email: "" }, tags: [""] }, validator: () => ({ errors }) });
    await submit(form);
    expect(form.errors.user.name).toBe("Nested");
    expect(form.register("user.email").error.value).toBe("Dotted");
    expect(form.register("tags.0").error.value).toBe("Item");
    expect(errors.user).toEqual({ name: "Nested" }); // the validator's object is left alone
  });

  test("async: checks of different fields do not discard each other", async () => {
    const waits = [20, 5];
    const form = createForm({ initialValues: { a: "", b: "" }, validate: () => later(waits.shift(), { a: "A bad", b: "B bad" }) });
    form.register("a").onblur();
    form.register("b").onblur();
    await later(10);
    expect(form.errors.b).toBe("B bad");
    expect(form.isValidating).toBe(true); // a's is still running
    await later(25);
    expect(form.errors.a).toBe("A bad");
    expect(form.isValidating).toBe(false);
  });

  test("async: an older result for the same field is discarded, and so is one from before reset()", async () => {
    const answers = [later(20, { a: "Old" }), later(5, {})];
    const form = createForm({ initialValues: { a: "" }, validate: () => answers.shift() ?? later(5, { a: "Late" }) });
    form.register("a").onblur();
    form.register("a").onblur();
    await later(35);
    expect(form.errors.a).toBe(undefined);
    form.register("a").onblur();
    form.reset();
    await later(15);
    expect(form.errors.a).toBe(undefined);
  });

  test("async: the submit handler gets the values that were checked", async () => {
    const form = createForm({ initialValues: { a: "checked" }, validate: () => later(5, {}) });
    const sent = submit(form);
    form.values.a = "edited";
    expect(await sent).toEqual([{ a: "checked" }]);
  });
});

describe("a form without a validator", () => {
  test("can be submitted again after setError", async () => {
    const form = createForm({ initialValues: { a: "", b: "" } });
    let calls = 0;
    const send = form.handleSubmit(() => {
      if (++calls === 1) form.setErrors({ a: "Taken", b: "Also", "": "Refused" });
    });
    await send();
    type(form, "a", "new");
    expect(form.errors.a).toBe(undefined); // the edit answers it
    expect(form.formError).toBe(undefined);
    expect(form.errors.b).toBe("Also");
    await send();
    expect(calls).toBe(2);
    expect(form.isValid).toBe(true);
    expect(form.isSubmitted).toBe(true);
  });
});
