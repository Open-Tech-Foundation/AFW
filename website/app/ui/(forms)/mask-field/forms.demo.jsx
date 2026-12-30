import { Field, MaskField } from "@opentf/afw-ui";

export default function Forms() {
  return (
    <>
      <Field label="Number plate" description="Two letters and three digits."><MaskField mask="aa-999" uppercase /></Field>
      <Field label="Order" description="The number on your receipt."><MaskField mask="ORD-9999-**" uppercase /></Field>
    </>
  );
}
