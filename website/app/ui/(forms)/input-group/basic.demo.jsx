import { Field, InputGroup, TextField } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <>
      <Field label="Amount">
        <InputGroup start="$" end="USD"><TextField inputmode="decimal" value="120.00" /></InputGroup>
      </Field>
      <Field label="Website">
        <InputGroup start="https://"><TextField value="example.com" /></InputGroup>
      </Field>
    </>
  );
}
