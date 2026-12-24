import { DatePicker, Field } from "@opentf/afw-ui";

export default function Basic() {
  let due = $state("2026-12-23");
  return (
    <Field label="Due" description={due ? `Value: ${due}` : "No date yet"}>
      <DatePicker name="due" value={due} onValueChange={(d) => { due = d; }} />
    </Field>
  );
}
