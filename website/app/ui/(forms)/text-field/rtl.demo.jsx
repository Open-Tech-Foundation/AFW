import { Field, TextField } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Field label="الشركة"><TextField placeholder="شركة الشمال للتجارة" /></Field>
      <Field label="الموقع الإلكتروني" description="العناوين تُكتب من اليسار إلى اليمين.">
        <TextField type="url" dir="ltr" value="https://example.com" />
      </Field>
    </>
  );
}
