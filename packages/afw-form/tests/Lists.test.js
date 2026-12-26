import { describe, expect, test } from "runtime:test";
import { createForm } from "../index.js";
import { click, mount } from "./dom.js";
import RowsForm from "./RowsForm.jsx";

const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));
const make = (options) => createForm({ initialValues: { tags: ["a", "b", "c"] }, ...options });
const tags = (form) => [...form.values.tags];
const error = (form, i) => form.register(`tags.${i}`).error.value;
const touched = (form, i) => form.register(`tags.${i}`).isTouched.value;

describe("list()", () => {
  test("appends, inserts, removes and moves", () => {
    const form = make();
    const list = form.list("tags");
    list.append("d");
    list.insert(0, "z");
    expect(tags(form)).toEqual(["z", "a", "b", "c", "d"]);
    list.remove(1);
    list.move(0, 3);
    expect(tags(form)).toEqual(["b", "c", "d", "z"]);
    list.move(3, 1);
    expect(tags(form)).toEqual(["b", "z", "c", "d"]);
    expect(form.isChanged).toBe(true);
  });

  test("an index outside the list changes nothing", () => {
    const form = make();
    const list = form.list("tags");
    for (const index of [-1, 3, 1.5, NaN, undefined, "1"]) {
      list.remove(index);
      list.move(0, index);
      list.move(index, 0);
    }
    expect(tags(form)).toEqual(["a", "b", "c"]);
  });

  test("starts a list that has no value yet, also a nested one", () => {
    const form = createForm({ initialValues: { empty: null } });
    form.list("empty").remove(0);
    expect(form.values.empty).toBe(null);
    form.list("empty").append("x");
    form.list("team.members").append({ name: "Ada" });
    expect([...form.values.empty]).toEqual(["x"]);
    expect(form.values.team.members[0].name).toBe("Ada");
  });

  test("rows added from one blank object are separate", () => {
    const form = createForm({ initialValues: { rows: [] } });
    const blank = { name: "" };
    form.list("rows").append(blank);
    form.list("rows").append(blank);
    form.values.rows[0].name = "Ada";
    expect(form.values.rows[1].name).toBe("");
    expect(blank.name).toBe("");
  });

  test("errors and touched flags stay with their row", () => {
    const form = make();
    form.register("tags.1").onblur();
    form.setError("tags.1", "B is wrong");
    const list = form.list("tags");
    const at = (i) => [0, 1, 2, 3].filter((n) => error(form, n) || touched(form, n)).join() === String(i) && error(form, i) === "B is wrong";
    list.insert(0, "z");
    expect(at(2)).toBe(true);
    list.move(2, 0);
    expect(at(0)).toBe(true);
    list.move(0, 3);
    expect(at(3)).toBe(true);
    list.remove(0);
    expect(at(2)).toBe(true);
    list.remove(2);
    expect(form.isValid).toBe(true);
    expect(form.isTouched).toBe(false);
    expect(form.errors.tags).toBe(undefined);
  });

  test("adding a row answers the list's own error without checking the new row", async () => {
    const validate = ({ tags }) => ({ tags: tags.length ? Object.fromEntries(tags.map((t, i) => [i, t ? null : "Empty"])) : "Add one" });
    const form = createForm({ initialValues: { tags: [] }, validate });
    await form.handleSubmit(() => {})();
    expect(form.errors.tags).toBe("Add one");
    form.list("tags").append("");
    expect(form.isValid).toBe(true);
    await form.handleSubmit(() => {})();
    expect(error(form, 0)).toBe("Empty");
    form.list("tags").append("");
    expect(error(form, 0)).toBe("Empty");
    expect(error(form, 1)).toBe(undefined);
  });

  test("a list's own error that still holds stays, and so does one without a validator until the edit", () => {
    const form = make({ validate: ({ tags }) => (tags.length > 1 ? { tags: `Remove ${tags.length - 1}` } : {}) });
    form.register("tags").onblur();
    expect(form.errors.tags).toBe("Remove 2");
    form.list("tags").remove(0);
    expect(form.errors.tags).toBe("Remove 1");
    form.list("tags").remove(0);
    expect(form.isValid).toBe(true);

    const plain = make();
    plain.setErrors({ tags: "Refused", "": "Refused" });
    plain.list("tags").remove(0);
    expect(plain.isValid).toBe(true);
  });

  test("onChange mode checks once per change", () => {
    let runs = 0;
    const form = make({ mode: "onChange", validate: ({ tags }) => (runs++, tags[1] === "c" ? { "tags.1": "No c" } : {}) });
    runs = 0;
    form.list("tags").remove(1);
    expect(error(form, 1)).toBe("No c");
    form.list("tags").move(0, 1);
    expect(form.isValid).toBe(true);
    expect(runs).toBe(2);
  });

  test("a row's async check that is still running does not land on another row", async () => {
    const form = make({ validate: ({ tags }) => later(5, { tags: { 1: tags[1] === "b" ? "B is wrong" : null } }) });
    form.register("tags.1").onblur();
    form.list("tags").remove(0);
    await later(15);
    expect(error(form, 1)).toBe(undefined);
  });
});

describe("rows with a key", () => {
  test("keep their element, value and error when others are moved or removed", async () => {
    const { getByTestId, queryByTestId } = mount(RowsForm);
    const type = (id, value) => {
      getByTestId(id).value = value;
      getByTestId(id).dispatchEvent(new Event("input", { bubbles: true }));
    };
    const c = getByTestId("c");
    type("c", "");
    c.focus();
    c.blur();
    expect(getByTestId("error-c").textContent).toBe("c needs a name");

    await click(getByTestId("up-c"));
    expect(getByTestId("values").textContent).toBe("aA,c,bB");
    await click(getByTestId("remove-a"));
    expect(queryByTestId("a")).toBe(null);
    expect(getByTestId("c")).toBe(c);
    expect(getByTestId("error-c").textContent).toBe("c needs a name");
    expect(getByTestId("error-b").textContent).toBe("");

    type("b", "Bee"); // reaches its own row at the new place
    expect(getByTestId("values").textContent).toBe("c,bBee");
    type("c", "Cee");
    expect(getByTestId("values").textContent).toBe("cCee,bBee");
    expect(getByTestId("error-c").textContent).toBe("");
  });
});
