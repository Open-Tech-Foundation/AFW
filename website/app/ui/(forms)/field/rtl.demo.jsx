import { Field, TextField } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Field label="الاسم" description="كما يظهر في جواز السفر." required>
        <TextField name="name" autocomplete="name" />
      </Field>
      <Field label="المدينة" error="أدخل اسم المدينة">
        <TextField name="city" />
      </Field>
    </>
  );
}
