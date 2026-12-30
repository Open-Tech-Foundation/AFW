import { Field, MaskField } from "@opentf/afw-ui";

export default function Rtl() {
  let phone = $state("0551234567");
  return (
    <Field label="الهاتف" description="عشرة أرقام.">
      <MaskField mask="999 999 9999" type="tel" value={phone} onValueChange={(v) => { phone = v; }} />
    </Field>
  );
}
