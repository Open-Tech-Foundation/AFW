import { Field, MaskField } from "@opentf/afw-ui";

export default function Dates() {
  return (
    <>
      <Field label="Date of birth" description="Day, month and year: 31/12/1990."><MaskField mask="99/99/9999" inputmode="numeric" autocomplete="bday" /></Field>
      <Field label="Race time" description="Hours, minutes and seconds: 03:41:07."><MaskField mask="99:99:99" inputmode="numeric" /></Field>
    </>
  );
}
