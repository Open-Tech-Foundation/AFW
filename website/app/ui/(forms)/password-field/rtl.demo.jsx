import { Field, PasswordField } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Field label="كلمة المرور" description="12 حرفًا على الأقل.">
      <PasswordField autocomplete="new-password" minlength="12" showLabel="إظهار كلمة المرور" hideLabel="إخفاء كلمة المرور" />
    </Field>
  );
}
