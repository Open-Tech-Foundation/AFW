import { createForm } from "@opentf/afw-form";
import { Badge, Button, Field, TextField } from "@opentf/afw-ui";
import PackageDemo from "../../components/PackageDemo.jsx";

// Edit, leave and submit the field to see each flag change. `onChange` keeps `isValid` right as you type.
export default function StatusMini() {
  const form = createForm({
    initialValues: { email: "" },
    mode: "onChange",
    validate: (v) => (v.email.includes("@") ? {} : { email: "Enter an email address, like ada@example.com" }),
  });
  const onSubmit = () => new Promise((r) => setTimeout(r, 700));

  return (
    <PackageDemo>
      <form novalidate onsubmit={form.handleSubmit(onSubmit)} class="pkg-form">
        <Field label="Email"><TextField type="email" placeholder="you@example.com" {...form.register("email")} /></Field>
        <div class="pkg-flags">
          <Badge dot tone={form.isValid ? "success" : "neutral"}>isValid: {String(form.isValid)}</Badge>
          <Badge dot tone={form.isChanged ? "success" : "neutral"}>isChanged: {String(form.isChanged)}</Badge>
          <Badge dot tone={form.isTouched ? "success" : "neutral"}>isTouched: {String(form.isTouched)}</Badge>
          <Badge dot tone={form.isSubmitting ? "success" : "neutral"}>isSubmitting: {String(form.isSubmitting)}</Badge>
          <Badge dot tone={form.isSubmitted ? "success" : "neutral"}>isSubmitted: {String(form.isSubmitted)}</Badge>
          <Badge>submitCount: {form.submitCount}</Badge>
        </div>
        <div><Button type="submit" variant="filled" loading={form.isSubmitting}>Submit</Button></div>
      </form>
    </PackageDemo>
  );
}
