import { Alert, Button, Field, FormErrors, FormSection, TextField } from "@opentf/afw-ui";

export default function Rtl() {
  let errors = $state(null);
  let booked = $state(null);
  const send = (event) => {
    event.preventDefault();
    const guest = new FormData(event.currentTarget).get("guest");
    errors = guest ? null : { guest: "اكتب اسم الضيف" };
    booked = guest || null;
  };
  return (
    <form novalidate onsubmit={send}>
      <FormErrors errors={errors} title="يجب تصحيح ما يلي" level={3} />
      <FormSection title="الحجز" description="يمكنك تغييره لاحقًا." level={3}>
        <Field label="اسم الضيف" error={errors?.guest}><TextField name="guest" /></Field>
        <Field label="ملاحظات"><TextField name="notes" /></Field>
        <Button type="submit" variant="filled">احجز</Button>
        {booked ? <Alert tone="success">تم الحجز باسم {booked}.</Alert> : null}
      </FormSection>
    </form>
  );
}
