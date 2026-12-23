// The date pickers in their popups, and calendars on the page.
import { Calendar, DatePicker, DateRangePicker, Field } from "@opentf/afw-ui";

export default function Dates() {
  onMount(() => {
    window.__afwReady = true;
  });
  let due = $state("2026-12-23");
  let stay = $state({ start: "2026-12-23", end: "2026-12-27" });
  return (
    <main style="padding: 24px; display: grid; gap: 16px; max-width: 420px">
      <h1>Dates</h1>
      <form id="when" style="display: grid; gap: 16px">
        <Field label="Due" description="Not on Christmas Day." required>
          <DatePicker name="due" min="2026-01-15" isDateDisabled={(d) => d === "2026-12-25"} value={due} onValueChange={(d) => (due = d)} />
        </Field>
        <Field label="Stay"><DateRangePicker startName="from" endName="to" value={stay} onValueChange={(r) => (stay = r)} /></Field>
        <Field label="Off"><DatePicker disabled /></Field>
        <button id="reset" type="reset">Reset</button>
      </form>
      <output id="state">{`${due} ${stay.start} ${stay.end}`}</output>
      <div id="today"><Calendar /></div>
    </main>
  );
}
