import { DateRangePicker, Field } from "@opentf/afw-ui";

export default function Range() {
  let stay = $state({ start: "2026-12-23", end: "2027-01-04" });
  return (
    <Field label="Stay">
      <DateRangePicker startName="from" endName="to" value={stay} onValueChange={(r) => { stay = r; }} />
    </Field>
  );
}
