import { Field, NumberField } from "@opentf/afw-ui";

export default function Basic() {
  let seats = $state(5);
  return (
    <Field label="Seats" description={seats === null ? "Enter a number" : `$${seats * 12} a month`}>
      <NumberField min={1} max={50} value={seats} onValueChange={(n) => { seats = n; }} />
    </Field>
  );
}
