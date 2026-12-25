import { Field, OtpField } from "@opentf/afw-ui";

export default function Basic() {
  let message = $state("We sent it to your phone.");
  return (
    <Field label="Login code" description={message}>
      <OtpField onComplete={(code) => { message = `Checking ${code}…`; }} />
    </Field>
  );
}
