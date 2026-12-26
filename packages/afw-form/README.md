<div align="center">

# @opentf/afw-form

***Path-based reactive forms for AFW***

[Docs](https://afw.opentechf.org/packages/afw-form) | [API](https://afw.opentechf.org/packages/afw-form/api) | [Changelog](https://github.com/Open-Tech-Foundation/afw/blob/main/packages/afw-form/CHANGELOG.md) | [GitHub](https://github.com/Open-Tech-Foundation/afw)

</div>

<div align="right">

*An [Open Tech Foundation](https://opentechf.org/) project*

</div>

> Fields bind straight to reactive stores, addressed by dot-path. Typing in one
> field re-runs only the bindings that read that field: per-keystroke work grows
> with the path, not with the number of fields.

```jsx
import { createForm } from "@opentf/afw-form";

export default function SignupForm() {
  const form = createForm({
    initialValues: { username: "", email: "" },
    validate: (values) => {
      const errors = {};
      if (!values.username) errors.username = "Username required";
      if (!values.email.includes("@")) errors.email = "Invalid email";
      return errors;
    },
  });

  return (
    <form onsubmit={form.handleSubmit((values) => console.log(values))}>
      <input {...form.register("username")} placeholder="Username" />
      {form.errors.username && <span class="error">{form.errors.username}</span>}

      <input {...form.register("email")} placeholder="Email" />
      {form.errors.email && <span class="error">{form.errors.email}</span>}

      <button type="submit" disabled={form.isSubmitting}>Sign up</button>
    </form>
  );
}
```

`register(path)` returns everything an input needs: `name`, `value`, `checked`,
`oninput` and `onblur`, plus the field's `error` and `isTouched` state. `handleSubmit` validates first and calls your handler only
when the form is valid.

> [!NOTE]
> **Alpha.** The API can change between minor versions; see the
> [changelog](https://github.com/Open-Tech-Foundation/afw/blob/main/packages/afw-form/CHANGELOG.md).

## Why afw-form

| Need | How afw-form meets it |
| --- | --- |
| 🎯 **Fine-grained** | `form.values`, `form.errors`, `form.touched` and `form.changed` are reactive stores; only the nodes that read a changed path update |
| 🌲 **Nested state and arrays** | Any depth by dot-path (`"user.profile.firstName"`, `"tags.0"`); arrays are mutated directly |
| 🛡️ **Validation your way** | A plain function, an async check, or any Standard Schema library such as Zod or Valibot |
| ⏱️ **Validation timing** | `onChange`, `onBlur` or `onSubmit`, with a separate mode for re-validation |
| 🔌 **No provider** | The form is a plain object; pass it down or read it where it was created |

## Install

```sh
pnpm add @opentf/afw-form
```

`@opentf/afw` is a peer dependency.

## Nested state and arrays

```jsx
const form = createForm({
  initialValues: { user: { name: "Ada" }, skills: ["JavaScript"] },
});

<input {...form.register("user.name")} />

{form.values.skills.map((skill, i) => (
  <div>
    <input {...form.register(`skills.${i}`)} />
    <button type="button" onclick={() => form.list("skills").remove(i)}>Remove</button>
  </div>
))}

<button type="button" onclick={() => form.list("skills").append("")}>Add skill</button>
```

Editing one row never re-renders the others. `list(path)` has `append`, `insert`, `remove` and
`move`, and keeps errors and touched flags with their rows.
Give rows that are objects a `key`.

## With `@opentf/afw-ui`

Every field of the UI kit takes the same spread. `Field` shows the error:

```jsx
<form novalidate onsubmit={form.handleSubmit(save)}>
  <Field label="Email"><TextField {...form.register("email")} type="email" /></Field>
  <Field label="Seats"><NumberField {...form.register("seats")} min={1} /></Field>
  <RadioGroup label="Plan" {...form.register("plan")}>
    <Radio value="free">Free</Radio>
    <Radio value="team">Team</Radio>
  </RadioGroup>
  <Field><Checkbox {...form.register("terms")}>I accept the terms</Checkbox></Field>
  <Button type="submit" loading={form.isSubmitting}>Save</Button>
</form>
```

- Values are what they are: `NumberField` gives a number or `null`, `MultiSelect` a list,
  `DateRangePicker` `{ start, end }`, `FileUpload` a list of files.
- An error shows once the person has left the field or tried to submit. A refused submit moves the
  focus to the first one.
- `novalidate` keeps the browser from showing its own messages as well.

Your own components can do the same: call `onValueChange(value)` and `onblur()`, and read
`error.value` and `isTouched.value`.

## Validation

Pass a schema of any [Standard Schema](https://standardschema.dev) library: Zod, Valibot, ArkType…

```js
import { z } from "zod";

const form = createForm({
  schema: z.object({ email: z.email("Invalid email"), age: z.coerce.number().min(18, "Too young") }),
  initialValues: { email: "", age: "" },
});

form.handleSubmit(async (values) => { // the schema's output: values.age is a number
  try {
    await createAccount(values);
  } catch (error) {
    if (error.issues) form.setErrors(error.issues); // refused by a server function
    else form.setError("", "Try again later"); // shown as form.formError
  }
});
```

Or a function: `validate(values)` returns an errors object keyed by field path, and
`validator(values)` returns `{ errors }`. The key `""` is the error of the form as a whole.

All of them may be async; `form.isValidating` is `true` while one runs. A function also gets the
`path` being checked and a `signal` that aborts once its result is no longer needed:

```js
const form = createForm({
  initialValues: { username: "", email: "" },
  debounce: 300, // while typing, wait for a pause
  validate: async (values, { path, signal }) => {
    if (path && path !== "username") return {}; // "" is the whole form
    const response = await fetch(`/api/taken?name=${encodeURIComponent(values.username)}`, { signal });
    return (await response.json()) ? { username: "Taken" } : {};
  },
});
```

| Option | Values | Default | Validates |
| --- | --- | --- | --- |
| `mode` | `"onChange"`, `"onBlur"`, `"onSubmit"` | `"onBlur"` | On every edit (and on mount), on blur, or only on submit |
| `reValidateMode` | `"onChange"`, `"onBlur"` | `"onChange"` | Once an error exists, when to check again |

## API

`createForm(options)` returns a stable form object. When the same component instance
remounts, each `createForm` call gets its form back, matched by `key` or else by call
order in the component body. Several forms in one component stay independent.

| Option | Purpose |
| --- | --- |
| `initialValues` | Starting values; also the baseline for `isChanged` |
| `schema` | A Standard Schema that checks the values |
| `validate` / `validator` | Validation function, instead of a schema |
| `mode` / `reValidateMode` | Validation timing, as above |
| `debounce` | Milliseconds without an edit before checking after one |
| `focusError` | `false` keeps the focus where it is when a submit is refused |
| `key` | Names the form within its component, instead of its call order |

| Member | Purpose |
| --- | --- |
| `register(path)` | Props to spread onto an input |
| `list(path)` | `append`, `insert`, `remove` and `move` the rows of a list |
| `handleSubmit(fn)` | Submit handler: validates, then calls `fn(values)` when valid, with the schema's output if there is one |
| `reset(values?)` | Restore `initialValues`, or reset to new baseline values |
| `setError(path, message)` | Set a field's error from outside the validator (a server refusing the submit); an empty message clears it. The path `""` is the form |
| `setErrors(errors)` | Replace all errors, with a server function's `issues` or an errors object |
| `formError` | The error of the form as a whole |
| `values`, `errors`, `touched`, `changed` | Reactive stores, read by path |
| `isValid`, `isChanged`, `isTouched` | Form-wide status |
| `isSubmitting`, `isValidating`, `isSubmitted`, `submitCount` | Submission status |

## License

MIT — see [LICENSE](https://github.com/Open-Tech-Foundation/afw/blob/main/LICENSE).
