// FileUpload: what is taken and what is refused, the list and its states. Dropping, the native
// input's own files and form submission need a browser (e2e/run.mjs).

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { accepts, formatSize } from "../internal/files.js";
import { Upload } from "./fixtures/UploadDemo.jsx";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const file = (name, type = "application/pdf", size = 100) => new File(["x".repeat(size)], name, { type, lastModified: 1 });

async function setup(props = {}) {
  const log = [];
  const view = render(Upload, { log: (x) => log.push(x), ...props });
  await tick();
  const input = view.getByLabelText("Receipts");
  const pick = async (...files) => {
    Object.defineProperty(input, "files", { value: files, configurable: true });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
  };
  const refused = () => [...view.container.querySelectorAll(".afw-ui-upload-rejected li")].map((li) => li.textContent);
  return { ...view, log, input, pick, refused, names: () => view.getByTestId("names").textContent };
}

describe("files", () => {
  test("accept: extensions, types and wildcards, any case", () => {
    const pdf = { name: "A.PDF", type: "" };
    const png = { name: "a.png", type: "image/png" };
    expect([accepts(pdf, ".pdf"), accepts(png, ".pdf, image/*"), accepts(png, "image/png"), accepts(png, undefined)]).toEqual([true, true, true, true]);
    expect([accepts(png, ".pdf"), accepts(pdf, "image/*"), accepts({ name: "x", type: "imagery/x" }, "image/*")]).toEqual([false, false, false]);
  });

  test("sizes round to a unit people know", () => {
    expect([formatSize(0), formatSize(1), formatSize(1250), formatSize(999_999), formatSize(5_000_000), formatSize(12_340_000)]).toEqual(["0 bytes", "1 byte", "1.3 kB", "1 MB", "5 MB", "12 MB"]);
  });
});

describe("FileUpload", () => {
  test("a native file input, named and described with its limits", async () => {
    const v = await setup();
    expect([v.input.type, v.input.name, v.input.multiple, v.input.required, v.input.getAttribute("accept")]).toEqual(["file", "receipts", true, true, "image/*,.pdf"]);
    const said = v.input.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent);
    expect(said).toEqual(["Up to 2 files, 2 kB each", "PDF or image."]);
  });

  test("choosing again adds; the same file only once", async () => {
    const v = await setup();
    await v.pick(file("a.pdf"));
    await v.pick(file("a.pdf"), file("b.png", "image/png"));
    expect(v.names()).toBe("a.pdf,b.png");
    expect(v.getByRole("list", { name: "Chosen files" }).children.length).toBe(2);
  });

  test("what doesn't pass is listed with its reason, until the next choice", async () => {
    const v = await setup();
    await v.pick(file("notes.txt", "text/plain"), file("big.pdf", "application/pdf", 2001), file("a.pdf"), file("b.pdf"), file("c.pdf"));
    expect(v.names()).toBe("a.pdf,b.pdf");
    expect(v.refused()).toEqual(["notes.txt: This kind of file isn't accepted", "big.pdf: Larger than 2 kB", "c.pdf: Only 2 files can be added"]);
    expect(v.log).toEqual([["notes.txt type", "big.pdf size", "c.pdf count"]]);
    v.getByRole("button", { name: "Remove a.pdf" }).click();
    await tick();
    expect([v.names(), v.refused()]).toEqual(["b.pdf", []]);
  });

  test("without `multiple`, a new file replaces the one there", async () => {
    const v = await setup({ multiple: false });
    await v.pick(file("a.pdf"));
    await v.pick(file("b.pdf"), file("c.pdf"));
    expect(v.names()).toBe("b.pdf");
    expect(v.refused()).toEqual(["c.pdf: Only one file can be added"]);
  });

  test("removing moves focus to the next file, then to the input", async () => {
    const v = await setup();
    await v.pick(file("a.pdf"), file("b.pdf"));
    v.getByRole("button", { name: "Remove a.pdf" }).click();
    await tick();
    expect(document.activeElement.getAttribute("aria-label")).toBe("Remove b.pdf");
    document.activeElement.click();
    await tick();
    expect(document.activeElement).toBe(v.input);
  });

  test("an upload's progress, error with a retry, and end", async () => {
    const v = await setup();
    await v.pick(file("a.pdf"));
    v.getByTestId("going").click();
    await tick();
    expect(v.getByRole("progressbar", { name: "Uploading a.pdf" }).value).toBe(40);
    v.getByTestId("fail").click();
    await tick();
    expect(v.queryByRole("progressbar")).toBe(null);
    expect(v.getByText("No connection")).toBeTruthy();
    v.getByRole("button", { name: "Try again: a.pdf" }).click();
    expect(v.log).toEqual(["retry a.pdf"]);
    v.getByTestId("done").click();
    await tick();
    expect(v.container.querySelector(".afw-ui-upload-meta").textContent).toContain("Uploaded");
  });
});
