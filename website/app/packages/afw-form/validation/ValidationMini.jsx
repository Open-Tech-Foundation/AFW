import { createForm } from "@opentf/afw-form";
import { Alert, Button, Field, TextField, ToggleGroup, ToggleItem } from "@opentf/afw-ui";
import PackageDemo from "../../../components/PackageDemo.jsx";

// Two checked fields and a switch for `mode`, to feel the difference between the three.

const MODES = ["onBlur", "onChange", "onSubmit"];

export default function ValidationMini() {
  let mode = $state("onBlur");
  let done = $state(false);

  const form = createForm({
    initialValues: { email: "", age: "" },
    mode: "onBlur",
    validate: (v) => {
      const e = {};
      if (!String(v.email).includes("@")) e.email = "Enter an email address, like ada@example.com";
      if (!(Number(v.age) >= 18)) e.age = "Enter an age of 18 or more";
      return e;
    },
  });

  // The demo decides when an error shows, so the fields don't get the form's own.
  const bind = (name) => {
    const { error, isTouched, ...rest } = form.register(name);
    return rest;
  };

  const setMode = (m) => {
    mode = m;
    form._updateConfig(m, "onChange");
  };

  // Show an error only once the user has engaged the field: by typing in
  // onChange mode, or by blurring in onBlur / onSubmit modes.
  const show = (name) => {
    const err = form.errors[name];
    if (!err) return null;
    const engaged = mode === "onChange" ? !!form.values[name] : !!form.touched[name];
    return engaged ? err : null;
  };

  const onSubmit = async () => {
    done = true;
    setTimeout(() => (done = false), 1500);
  };

  return (
    <PackageDemo>
      <div class="pkg-form">
        <ToggleGroup label="Check the fields" value={mode} onValueChange={setMode}>
          {MODES.map((m) => <ToggleItem value={m}>{m}</ToggleItem>)}
        </ToggleGroup>
        <form novalidate onsubmit={form.handleSubmit(onSubmit)} class="pkg-form">
          <Field label="Email" error={show("email")}><TextField type="email" placeholder="you@example.com" {...bind("email")} /></Field>
          <Field label="Age" error={show("age")}><TextField type="number" {...bind("age")} /></Field>
          <div><Button type="submit" variant="filled">Submit</Button></div>
          {done ? <Alert tone="success">Both fields are fine.</Alert> : null}
        </form>
      </div>
    </PackageDemo>
  );
}
