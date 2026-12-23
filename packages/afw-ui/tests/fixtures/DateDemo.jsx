import { Calendar } from "../../components/Calendar.jsx";
import { DatePicker, DateRangePicker } from "../../components/DatePicker.jsx";
import { Field } from "../../components/Field.jsx";

export function Month(props) {
  let value = $state(props.start);
  return (
    <div>
      <Calendar range={props.range ?? false} months={props.months ?? 1} locale={props.locale ?? "en-GB"} min={props.min} max={props.max} isDateDisabled={props.off} value={value}
        onValueChange={(v) => { value = v; props.log?.(v); }} />
      <button type="button" data-testid="outside" onclick={() => (value = "2027-03-05")}>outside</button>
    </div>
  );
}

export function Due(props) {
  let value = $state(props.start ?? null);
  return (
    <form data-testid="form">
      <Field label="Due" description="A working day" required>
        <DatePicker name="due" min="2026-01-01" disabled={props.disabled ?? false} isDateDisabled={(d) => d === "2026-12-25"} value={value} onValueChange={(d) => { value = d; props.log?.(d); }} />
      </Field>
    </form>
  );
}

export function Stay(props) {
  return (
    <form data-testid="form">
      <Field label="Stay"><DateRangePicker startName="from" endName="to" defaultValue={{ start: "2026-12-23", end: "2026-12-27" }} onValueChange={(r) => props.log?.(r)} /></Field>
    </form>
  );
}
