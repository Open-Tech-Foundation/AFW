import { DateRangePicker, Field } from "@opentf/afw-ui";

export default function Presets() {
  let period = $state(null);
  return (
    <Field label="Period">
      <DateRangePicker
        value={period}
        onValueChange={(r) => { period = r; }}
        presets={["today", "last7Days", "last30Days", "thisMonth", { label: "Summer 2026", range: { start: "2026-06-01", end: "2026-08-31" } }]}
      />
    </Field>
  );
}
