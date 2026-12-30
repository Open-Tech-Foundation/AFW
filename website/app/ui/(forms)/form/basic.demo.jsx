import { createForm } from "@opentf/afw-form";
import { Alert, Button, Checkbox, Field, NumberField, TextField } from "@opentf/afw-ui";

const validate = (v) => ({
  email: /^\S+@\S+$/.test(v.email) ? null : "Enter an email address, like ada@example.com",
  guests: v.guests ? null : "Enter how many people are coming",
  terms: v.terms ? null : "Accept the terms to book",
});

export default function Basic() {
  const form = createForm({ initialValues: { email: "", guests: null, terms: false }, validate });
  let booked = $state(null);
  return (
    <form novalidate onsubmit={form.handleSubmit((values) => { booked = values; })} style={{ display: "grid", gap: "16px" }}>
      <Field label="Email"><TextField type="email" {...form.register("email")} /></Field>
      <Field label="Guests"><NumberField min={1} {...form.register("guests")} /></Field>
      <Field><Checkbox {...form.register("terms")}>I accept the terms</Checkbox></Field>
      <Button type="submit" variant="filled">Book</Button>
      {booked ? <Alert tone="success" title="Booked">A table for {booked.guests}.</Alert> : null}
    </form>
  );
}
