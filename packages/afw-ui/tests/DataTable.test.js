// DataTable: what it sorts by, who sorts, selection keys, and the empty and loading rows.

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Bar, Broken, Controlled, Own, Sized, States } from "./fixtures/DataTableDemo.jsx";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const ids = (c) => [...c.querySelectorAll("tbody tr")].map((r) => r.lastElementChild.textContent.trim()).join();
const sortBy = async (c, label) => {
  [...c.querySelectorAll("thead button")].find((b) => b.textContent.trim() === label).click();
  await tick();
};

describe("DataTable", () => {
  test("a table named by its caption, with column and row headers", async () => {
    const { container } = render(Own);
    await tick();
    const table = container.querySelector("table.afw-ui-data-table.mine");
    expect(table.caption.textContent).toBe("Files");
    expect(table.querySelectorAll('thead th[scope="col"]').length).toBe(5);
    expect(table.querySelectorAll('tbody th[scope="row"]').length).toBe(3);
    expect(table.querySelectorAll("thead button").length).toBe(4); // "Id" is not sortable
    expect([...table.querySelectorAll("thead th")].map((t) => t.getAttribute("data-align"))).toEqual([null, null, "end", "center", null]);
    expect(ids(container)).toBe("2,1,3"); // as given
    expect(container.querySelector("[aria-sort]")).toBe(null);
  });

  test("it sorts by the value: text, dates, numbers in strings, and a computed one", async () => {
    const { container } = render(Own);
    await tick();
    await sortBy(container, "Name");
    expect(ids(container)).toBe("1,2,3"); // B9 before b10, no name last
    await sortBy(container, "Name");
    expect(ids(container)).toBe("2,1,3"); // still last
    await sortBy(container, "Date");
    expect(ids(container)).toBe("1,2,3");
    await sortBy(container, "Count");
    expect(ids(container)).toBe("1,2,3"); // 4, 30, not a number
    await sortBy(container, "Double");
    await sortBy(container, "Double");
    expect(ids(container)).toBe("3,2,1");
    expect(container.querySelectorAll("[aria-sort]").length).toBe(1);
    expect(container.querySelector("[aria-sort]").getAttribute("aria-sort")).toBe("descending");
    expect(container.querySelector("tbody b").textContent).toBe("x6");
  });

  test("with onSortChange it reports the order and leaves the rows alone", async () => {
    const seen = [];
    const { container } = render(Controlled, { log: (s) => seen.push(s) });
    await tick();
    await sortBy(container, "Name");
    await sortBy(container, "Name");
    expect(seen).toEqual([{ key: "name", direction: "ascending" }, { key: "name", direction: "descending" }]);
    expect(ids(container)).toBe("2,1,3");
    expect(container.querySelector("[aria-sort]").getAttribute("aria-sort")).toBe("descending");
  });

  test("selection reports row keys, and works without a `selected` prop", async () => {
    const seen = [];
    const { container } = render(Own, { log: (keys) => seen.push(keys) });
    await tick();
    const [all, first] = container.querySelectorAll("input");
    first.click();
    await tick();
    expect(all.indeterminate).toBe(true);
    all.click();
    await tick();
    expect(all.checked).toBe(true);
    all.click();
    await tick();
    expect(seen).toEqual([[2], [2, 1, 3], []]);
    expect(container.querySelectorAll("[data-selected]").length).toBe(0);
  });

  test("placeholders until rows arrive, then the rows; and a message without any", async () => {
    const view = render(States);
    await tick();
    const rows = () => view.container.querySelectorAll("tbody tr");
    expect(rows().length).toBe(3);
    expect(rows()[0].textContent.trim()).toBe("Wait");
    view.getByTestId("arrive").click();
    await tick();
    expect(ids(view.container)).toBe("2,1,3");
    expect(view.container.querySelector("table").getAttribute("aria-busy")).toBe("true"); // still loading more
    view.getByTestId("fail").click();
    await tick();
    expect(rows().length).toBe(1);
    expect(rows()[0].textContent.trim()).toBe("Nothing here");
    expect(view.container.querySelector("table").hasAttribute("aria-busy")).toBe(false);
    expect(rows()[0].firstElementChild.getAttribute("colspan")).toBe("5");
  });

  test("every column has a named resize line, and the header keeps its own name", async () => {
    const { container } = render(Own);
    await tick();
    const lines = [...container.querySelectorAll('thead [role="separator"]')];
    expect(lines.map((l) => l.getAttribute("aria-label"))).toEqual(["Resize Name", "Resize Date", "Resize Count", "Resize Double", "Resize Id"]);
    expect(lines.every((l) => l.tabIndex === 0 && l.hasAttribute("aria-valuenow"))).toBe(true);
    expect(container.querySelector("thead th").getAttribute("aria-label")).toBe("Name");
    expect(container.querySelector("table").hasAttribute("data-fixed")).toBe(false); // by content until resized
  });

  test("given widths apply from the start; the last column takes what is left", async () => {
    const { container } = render(Sized);
    await tick();
    const table = container.querySelector("table");
    expect(table.hasAttribute("data-fixed")).toBe(true);
    expect(table.getAttribute("style")).toContain("290px");
    expect([...container.querySelectorAll("col")].map((c) => c.style.width)).toEqual(["120px", "90px", ""]);
    expect(container.querySelectorAll('[role="separator"]').length).toBe(2); // not "Date"
  });

  test("actions get the selected keys, and focus goes to the table when their bar empties", async () => {
    const seen = [];
    const view = render(Bar, { log: (keys) => seen.push(keys) });
    await tick();
    expect(view.container.querySelector('[role="status"]').textContent).toBe("1 selected");
    view.getByTestId("remove").focus();
    view.getByTestId("remove").click();
    await tick();
    expect(seen).toEqual([[1]]);
    expect(view.container.querySelector('[role="status"]').textContent).toBe("None selected");
    expect(view.queryByTestId("remove")).toBe(null);
    expect(document.activeElement).toBe(view.container.querySelector(".afw-ui-table-region"));
  });

  test("the column menu hides and shows; what it doesn't offer stays as the app set it", async () => {
    const seen = [];
    const { container } = render(Bar, { log: (keys) => seen.push(keys) });
    await tick();
    const heads = () => [...container.querySelectorAll("thead th")].map((t) => t.textContent.trim()).join();
    const boxes = [...container.querySelectorAll(".afw-ui-popover input")];
    expect(heads()).toBe("Name,Date,Id");
    expect(boxes.map((b) => [b.value, b.checked])).toEqual([["at", true], ["size", false], ["id", true]]); // not the first, nor "n"
    boxes[1].click();
    await tick();
    expect(heads()).toBe("Name,Date,Double,Id");
    boxes[0].click();
    await tick();
    expect(heads()).toBe("Name,Double,Id");
    expect(seen).toEqual([["n"], ["n", "at"]]);
    expect(container.querySelectorAll("tbody tr:first-child > *").length).toBe(4); // with the checkbox
  });

  test("hiding a column keeps the other columns' own cells, without a warning about keys", async () => {
    const warn = console.warn;
    const warned = [];
    console.warn = (...args) => warned.push(args.join(" "));
    try {
      const { container } = render(Bar, { log: () => {} });
      await tick();
      const row = container.querySelector("tbody tr");
      const before = [...row.children]; // the checkbox, Name, Date, Id
      container.querySelector(".afw-ui-popover input").click(); // Date
      await tick();
      expect([...row.children].map((c) => before.indexOf(c))).toEqual([0, 1, 3]);
      expect(row.children[1].tagName).toBe("TH");
      expect(warned.filter((w) => w.includes("without `key`"))).toEqual([]);
    } finally {
      console.warn = warn;
    }
  });

  test("an error takes the rows' place; retrying shows placeholders, then the rows", async () => {
    const view = render(Broken);
    await tick();
    const alert = view.getByRole("alert");
    expect(alert.textContent).toContain("Couldn't load files.");
    expect(view.container.querySelectorAll("tbody tr").length).toBe(1);
    alert.querySelector("button").click();
    await tick();
    expect(view.queryByRole("alert")).toBe(null);
    expect(view.container.querySelectorAll("tbody tr").length).toBe(2);
    expect(document.activeElement).toBe(view.container.querySelector(".afw-ui-table-region"));
    view.getByTestId("arrive").click();
    await tick();
    expect(ids(view.container)).toBe("2,1,3");
  });
});
