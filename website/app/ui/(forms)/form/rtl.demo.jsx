import { createForm } from "@opentf/afw-form";
import { Alert, Button, Checkbox, Field, NumberField, TextField } from "@opentf/afw-ui";

const validate = (v) => ({
  email: /^\S+@\S+$/.test(v.email) ? null : "أدخل بريدًا إلكترونيًا صحيحًا",
  guests: v.guests ? null : "أدخل عدد الضيوف",
  terms: v.terms ? null : "وافق على الشروط للحجز",
});

export default function Rtl() {
  const form = createForm({ initialValues: { email: "", guests: null, terms: false }, validate });
  let booked = $state(null);
  return (
    <form novalidate onsubmit={form.handleSubmit((values) => { booked = values; })} style={{ display: "grid", gap: "16px" }}>
      <Field label="البريد الإلكتروني"><TextField type="email" {...form.register("email")} /></Field>
      <Field label="الضيوف"><NumberField min={1} decreaseLabel="إنقاص" increaseLabel="زيادة" {...form.register("guests")} /></Field>
      <Field><Checkbox {...form.register("terms")}>أوافق على الشروط</Checkbox></Field>
      <Button type="submit" variant="filled">احجز</Button>
      {booked ? <Alert tone="success" title="تم الحجز">عدد الضيوف: {booked.guests}</Alert> : null}
    </form>
  );
}
