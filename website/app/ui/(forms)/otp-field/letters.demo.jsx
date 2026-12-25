import { Field, OtpField } from "@opentf/afw-ui";

export default function Letters() {
  return <Field label="Backup code"><OtpField length={8} letters /></Field>;
}
