import { Field, InputGroup, Select, TextField } from "@opentf/afw-ui";

const CODES = ["+1", "+33", "+49", "+81", "+91"];

export default function Choice() {
  return (
    <Field label="Phone">
      <InputGroup start={<Select aria-label="Country code" options={CODES} value="+91" />}>
        <TextField type="tel" autocomplete="tel-national" />
      </InputGroup>
    </Field>
  );
}
