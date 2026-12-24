// `{...form.register("name")}` of @opentf/afw-form on every field of the kit: each shows the
// form's value and its error once it is due. What each reports is tested in Chrome (e2e/run.mjs):
// this DOM also calls a component's `oninput` prop as the browser's own event handler.

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { BoundForm } from "./fixtures/BoundForm.jsx";

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const FULL = {
  email: "ada@example.com", password: "secret", about: "Hi", country: "fr", seats: 3, volume: 20, price: [50, 200], city: "par", skills: ["maa", "tyo"],
  due: "2026-12-24", stay: { start: "2026-12-24", end: "2026-12-26" }, view: "grid", files: [], plan: "team", topics: ["security"], alerts: true, terms: true,
};

async function setup(props) {
  let form;
  const view = render(BoundForm, { ...props, onForm: (f) => (form = f) });
  await tick();
  const $ = (selector) => view.container.querySelector(selector);
  const change = async (el, value) => {
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
  };
  const tags = () => [...view.container.querySelectorAll(".afw-ui-tag-label")].map((t) => t.textContent);
  const errors = () => [...view.container.querySelectorAll(".afw-ui-field-error")].map((e) => e.textContent.trim());
  const shown = () => ({
    email: $('[name="email"]').value, password: $('[name="password"]').value, about: $("textarea").value, country: $("select").value, seats: $('[name="seats"]').value,
    volume: $('[name="volume"]').value, price: [...view.container.querySelectorAll("[data-thumb]")].map((e) => e.value), city: $(".afw-ui-combobox-input").value, skills: tags(),
    due: $('input[name="due"]').value, stay: [...view.container.querySelectorAll(".afw-ui-date-range input")].map((e) => e.value), view: $('[name="view"]:checked')?.value,
    plan: $('[name="plan"]:checked')?.value, topics: [...view.container.querySelectorAll('[name="topics"]:checked')].map((e) => e.value), alerts: $('[name="alerts"]').checked, terms: $('[name="terms"]').checked,
  });
  return { ...view, form, $, change, errors, shown };
}

const leave = async (el) => {
  el.dispatchEvent(new FocusEvent("blur"));
  el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  await tick();
};

describe("A form's fields", () => {
  test("show the form's values, also after a reset", async () => {
    const view = await setup({ initialValues: FULL });
    const expected = {
      email: "ada@example.com", password: "secret", about: "Hi", country: "fr", seats: "3", volume: "20", price: ["50", "200"], city: "Paris", skills: ["Chennai", "Tokyo"],
      due: "2026-12-24", stay: ["2026-12-24", "2026-12-26"], view: "grid", plan: "team", topics: ["security"], alerts: true, terms: true,
    };
    expect(view.shown()).toEqual(expected);
    view.form.reset({ ...FULL, email: "b", skills: ["par"], plan: "free", topics: [] });
    await tick();
    expect(view.shown()).toEqual({ ...expected, email: "b", skills: ["Paris"], plan: "free", topics: [] });
    view.form.reset(FULL);
    await tick();
    expect(view.shown()).toEqual(expected);
  });

  test("an error waits until the field was left, and names its control", async () => {
    const { $, change, errors, form } = await setup({ mode: "onChange" });
    expect(form.errors.email).toBe("email is required"); // known from the start
    expect(errors()).toEqual([]);
    const input = $('[name="email"]');
    expect(input.getAttribute("aria-invalid")).toBe(null);
    await leave(input);
    expect(errors()).toEqual(["email is required"]);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const described = input.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent.trim());
    expect(described).toEqual(["For receipts", "email is required"]);
    await change(input, "a@b.c");
    expect(errors()).toEqual([]);
    expect(input.getAttribute("aria-invalid")).toBe(null);
  });

  test("a refused submit shows every error", async () => {
    const { $, errors, form } = await setup({ initialValues: {} });
    await form.handleSubmit(() => {})();
    await tick();
    expect(errors()).toEqual(["email", "password", "about", "country", "seats", "volume", "price", "city", "skills", "due", "stay", "view", "files", "plan", "topics", "terms"].map((k) => `${k} is required`));
    expect($('[name="terms"]').getAttribute("aria-invalid")).toBe("true");
  });

  test("leaving any of them is noticed", async () => {
    const { container, form } = await setup({ initialValues: FULL });
    const first = (name) => container.querySelector(`[name="${name}"]`);
    const parts = {
      email: first("email"), password: first("password"), about: first("about"), country: first("country"), seats: first("seats"), volume: first("volume"),
      price: container.querySelector("[data-thumb]"), city: container.querySelector(".afw-ui-combobox-input"), skills: container.querySelector(".afw-ui-multiselect-input"),
      due: first("due"), stay: container.querySelector(".afw-ui-date-range input"), view: first("view"), files: container.querySelector('[type="file"]'),
      plan: first("plan"), topics: first("topics"), alerts: first("alerts"), terms: first("terms"),
    };
    for (const [name, el] of Object.entries(parts)) {
      expect([name, form.register(name).isTouched.value]).toEqual([name, false]);
      await leave(el);
      expect([name, form.register(name).isTouched.value]).toEqual([name, true]);
    }
  });

  test("a Field without a label has no empty one", async () => {
    const { $ } = await setup({});
    expect($('[name="terms"]').closest(".afw-ui-field").querySelector(".afw-ui-field-label")).toBe(null);
  });
});
