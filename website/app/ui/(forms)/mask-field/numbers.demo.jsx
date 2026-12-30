import { Field, MaskField } from "@opentf/afw-ui";

export default function Numbers() {
  return (
    <>
      <Field label="Social security number" description="Nine digits."><MaskField mask="999-99-9999" inputmode="numeric" /></Field>
      <Field label="Employer number (EIN)" description="Nine digits."><MaskField mask="99-9999999" inputmode="numeric" /></Field>
      <Field label="ZIP+4" description="94103-1234"><MaskField mask="99999-9999" inputmode="numeric" autocomplete="postal-code" /></Field>
      <Field label="Canadian postcode" description="K1A 0B1"><MaskField mask="a9a 9a9" uppercase autocomplete="postal-code" /></Field>
      <Field label="German IBAN" description="DE, then 20 digits."><MaskField mask="DE99 9999 9999 9999 9999 99" inputmode="numeric" /></Field>
    </>
  );
}
