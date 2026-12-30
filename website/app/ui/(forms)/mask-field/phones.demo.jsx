import { Field, InputGroup, MaskField } from "@opentf/afw-ui";

export default function Phones() {
  return (
    <>
      <Field label="United States" description="(415) 555-0123"><MaskField mask="(999) 999-9999" type="tel" autocomplete="tel-national" /></Field>
      <Field label="India" description="98765 43210"><InputGroup start="+91"><MaskField mask="99999 99999" type="tel" autocomplete="tel-national" /></InputGroup></Field>
      <Field label="France" description="06 12 34 56 78"><MaskField mask="99 99 99 99 99" type="tel" autocomplete="tel-national" /></Field>
    </>
  );
}
