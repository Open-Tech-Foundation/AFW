import { Field, InputGroup, TextField } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Field label="المبلغ">
        <InputGroup start="ر.س" end="شهريًا"><TextField inputmode="decimal" value="120.00" /></InputGroup>
      </Field>
      <Field label="الموقع الإلكتروني">
        <InputGroup dir="ltr" start="https://"><TextField value="example.com" /></InputGroup>
      </Field>
    </>
  );
}
