import { Field, MaskField } from "@opentf/afw-ui";

export default function Codes() {
  return (
    <>
      <Field label="Licence key" description="Letters and digits, on your receipt."><MaskField mask="*****-*****-*****-*****" uppercase /></Field>
      <Field label="Order" description="Four digits, then two characters."><MaskField mask="ORD-9999-**" uppercase /></Field>
      <Field label="Number plate" description="AB12 CDE"><MaskField mask="aa99 aaa" uppercase /></Field>
      <Field label="MAC address" description="Six pairs: 3C:22:FB:A1:0E:9D."><MaskField mask="**:**:**:**:**:**" uppercase /></Field>
    </>
  );
}
