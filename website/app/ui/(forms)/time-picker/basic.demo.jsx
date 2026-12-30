import { Field, TimePicker } from "@opentf/afw-ui";

export default function Basic() {
  let start = $state("09:30");
  return (
    <>
      <Field label="Starts"><TimePicker name="start" value={start} onValueChange={(t) => { start = t; }} /></Field>
      <span>Value: {start ?? "none"}</span>
    </>
  );
}
