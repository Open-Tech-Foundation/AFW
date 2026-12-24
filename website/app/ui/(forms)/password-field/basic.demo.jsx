import { Field, PasswordField } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Field label="Password" description="At least 12 characters.">
      <PasswordField name="password" autocomplete="new-password" minlength="12" />
    </Field>
  );
}
