import { expect, test } from "runtime:test";
import { copy, file, makeTempDir, mkdir, readDir, remove, stat, write } from "runtime:fs";
import { dirname, fromFileURL, join } from "runtime:path";
import { Command } from "runtime:system";

test("published afw-form types check a strict TS form and reject misuse", async () => {
  const packages = dirname(dirname(fromFileURL(import.meta.url)));
  await mkdir(".cache", { recursive: true });
  const scratch = await makeTempDir({ dir: ".cache", prefix: "form-types-" });
  async function copyPath(source, target) {
    if ((await stat(source)).isDir) {
      await mkdir(target, { recursive: true });
      for (const entry of await readDir(source)) await copyPath(join(source, entry.name), join(target, entry.name));
    } else {
      await mkdir(dirname(target), { recursive: true });
      await copy(source, target);
    }
  }
  try {
    // Only the published files and exports, without workspace aliases.
    for (const name of ["afw", "afw-form"]) {
      const source = join(packages, name);
      const manifest = JSON.parse(await file(join(source, "package.json")).text());
      for (const path of ["package.json", ...manifest.files.filter((path) => !path.startsWith("!"))]) {
        await copyPath(join(source, path), join(scratch, "node_modules/@opentf", name, path));
      }
    }
    await write(join(scratch, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        strict: true, noEmit: true, isolatedModules: true, moduleDetection: "force",
        module: "ESNext", moduleResolution: "bundler", jsx: "preserve",
        jsxImportSource: "@opentf/afw", lib: ["ESNext", "DOM", "DOM.Iterable"],
        skipLibCheck: false, types: [],
      }, include: ["*.tsx"],
    }));
    await write(join(scratch, "form.tsx"), `
      import { z } from "zod";
      import { createForm, signal, type Form, type FormErrors } from "@opentf/afw-form";
      type Login = { email: string; remember: boolean; address: { city: string } };
      export function LoginForm() {
        const form = createForm<Login>({
          initialValues: { email: "", remember: false, address: { city: "" } },
          validate: (values) => (values.email ? {} : { email: "Required" }),
          mode: "onChange", reValidateMode: "onBlur", key: "login",
        });
        const typed: Form<Login> = form;
        const email: string = form.values.email;
        const city: string = form.values.address.city;
        const flags: boolean = form.isValid && form.isChanged && form.isTouched && form.isSubmitting && form.isValidating && form.isSubmitted;
        const count: number = form.submitCount;
        const field = form.register("address.city");
        const fieldError: string | undefined = field.error.value;
        form.setError("email", "Taken"); form.setError("email", "");
        form.reset(); form.reset({ email: "a@b.c", remember: true, address: { city: "x" } });
        // @ts-expect-error the values keep their declared types
        const wrongEmail: number = form.values.email;
        // @ts-expect-error reset takes the form's value shape
        form.reset({ email: 1 });
        // @ts-expect-error mode is one of the validation modes
        createForm({ mode: "later" });
        return (
          <form onsubmit={form.handleSubmit((values) => { const remember: boolean = values.remember; })}>
            <input {...form.register("email")} type="email" />
            <input {...form.register("remember")} type="checkbox" />
            {form.errors.email ? <span>{String(form.errors.email)}</span> : null}
          </form>
        );
      }
      // Async validators, the { errors } resolver shape and a signal-held mode.
      const mode = signal<"onBlur" | "onChange" | "onSubmit" | undefined>("onSubmit");
      const errors: FormErrors = { user: { name: "Too short" }, email: false };
      createForm({ initialValues: { name: "" }, validator: async () => ({ errors }), mode });
      createForm({ validate: async () => null });
      createForm({
        initialValues: { name: "", team: { size: 1 } }, debounce: 300,
        validate: async (values, { signal, path }) => {
          if (path && path !== "name" && path !== "team.size") return {};
          await fetch("/taken?name=" + values.name, { signal });
          // @ts-expect-error not a field
          return path === "nmae" ? {} : null;
        },
      });
      // Without a type argument, the value shape is inferred from initialValues.
      const inferred = createForm({ initialValues: { qty: 1 } });
      const qty: number = inferred.values.qty;
      // @ts-expect-error inferred fields keep their types
      const qtyText: string = inferred.values.qty;
      form2();
      type Row = { id: number; label?: string; born: Date | null; tags: string[] };
      interface Tree { name: string; children: Tree[] }
      function lists(i: number, dynamic: string) {
        const form = createForm<{ rows: Row[]; note?: { text: string }; tree: Tree; prices: Record<string, number> }>();
        form.register("rows"); form.register("rows.0.label"); form.register("rows.0.tags.1"); form.register("note.text");
        form.register(\`rows.\${i}.born\`); form.setError(\`rows.\${i}.label\`, "No"); form.setError("", "No");
        form.register("tree.children.0.children.1.name"); form.register(\`prices.\${dynamic}\`);
        // Deeper than the paths are spelled out.
        form.register("tree.children.0.children.0.children.0.children.0.name");
        form.list("rows").append({ id: 1, born: null, tags: [] });
        form.list(\`rows.\${i}.tags\`).insert(0, "x"); form.list("rows").move(0, 1); form.list("rows").remove(i);
        // @ts-expect-error a row of another shape
        form.list("rows").append({ id: "1" });
        // @ts-expect-error not a list
        form.list("note").append({ text: "" });
        // @ts-expect-error a misspelled path in a row
        form.register(\`rows.\${i}.lable\`);
        // @ts-expect-error a date has no parts
        form.register("rows.0.born.getTime");
        const loose = createForm(); loose.register(dynamic); loose.list(dynamic).append({ any: 1 });
        const empty = createForm({ initialValues: { rows: [] } }); empty.register("rows.0.name");
        const anyForm: Form<any> = form; anyForm.register(dynamic);
      }
      function form2() {
        const schema = z.object({
          email: z.email(), age: z.coerce.number(), plan: z.enum(["free", "team"]),
          user: z.object({ name: z.string(), city: z.string() }), count: z.string().transform((s) => s.length),
        });
        // A choice not made yet and a part of an object may be left out.
        const form = createForm({ schema, initialValues: { email: "", age: "", count: "", user: { name: "" } }, mode: "onBlur" });
        const email: string = form.values.email;
        const raw: string = form.values.count;
        form.handleSubmit((values) => {
          const age: number = values.age; const count: number = values.count; const plan: "free" | "team" = values.plan;
          // @ts-expect-error the handler gets the output, not the input
          const text: string = values.count;
        });
        form.reset({ email: "a@b.co" });
        form.setErrors([{ message: "No", path: ["user", { key: "name" }] }, { message: "Form" }]);
        form.setErrors({ "user.name": "No", "": "Form" });
        const formError: string | undefined = form.formError;
        form.register("user.name").name satisfies "user.name";
        // @ts-expect-error a misspelled path
        form.register("user.nmae");
        // @ts-expect-error nothing below a text
        form.register("email.x");
        // @ts-expect-error a misspelled path
        form.setError("emial", "No");
        // @ts-expect-error the issues of an error that may have none
        form.setErrors(undefined);
        // @ts-expect-error starting values are the schema's input
        createForm({ schema, initialValues: { email: 1 } });
        // @ts-expect-error a schema or a function, not both
        createForm({ schema, validate: () => ({}) });
        // @ts-expect-error not a schema
        createForm({ schema: {} });
      }
    `);
    const checked = await new Command("pnpm", {
      args: ["exec", "tsc", "-p", join(scratch, "tsconfig.json")], inheritEnv: true,
    }).output();
    const output = new TextDecoder().decode(checked.stdout) + new TextDecoder().decode(checked.stderr);
    if (!checked.success) throw new Error(output);
    expect(checked.success).toBe(true);
  } finally {
    await remove(scratch, { recursive: true });
  }
});
