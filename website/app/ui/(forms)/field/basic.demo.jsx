import { Field, TextField } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Field label="Email" description="We only send receipts." required>
      <TextField type="email" name="email" autocomplete="email" />
    </Field>
  );
}
