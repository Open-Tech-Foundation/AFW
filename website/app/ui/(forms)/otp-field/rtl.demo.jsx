import { Field, OtpField } from "@opentf/afw-ui";

export default function Rtl() {
  let message = $state("أرسلناه إلى هاتفك. تُكتب الأرقام من اليسار إلى اليمين.");
  return (
    <Field label="رمز الدخول" description={message}>
      <OtpField onComplete={(code) => { message = `جارٍ التحقق من ${code}`; }} />
    </Field>
  );
}
