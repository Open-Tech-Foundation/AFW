import { DateTimePicker, Field } from "@opentf/afw-ui";

export default function Basic() {
  let at = $state("2026-12-23T14:30");
  return (
    <>
      <Field label="Starts"><DateTimePicker name="at" value={at} onValueChange={(v) => { at = v; }} /></Field>
      <span>Value: {at ?? "none"}</span>
    </>
  );
}
