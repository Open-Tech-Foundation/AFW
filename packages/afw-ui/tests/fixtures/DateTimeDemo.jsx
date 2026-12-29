import { DateTimePicker } from "../../components/DateTimePicker.jsx";
import { Field } from "../../components/Field.jsx";

export function Starts(props) {
  let at = $state(props.value ?? null);
  return (
    <form>
      <Field label="Starts" required>
        <DateTimePicker name="at" locale="en-US" min={props.min} max={props.max} dayStart="09:00" dayEnd="12:00" interval={60} isTimeDisabled={props.isTimeDisabled} isDateDisabled={props.isDateDisabled} value={at} onValueChange={(d) => { at = d; props.log?.(d); }} />
      </Field>
      <button type="button" data-testid="clear" onclick={() => (at = null)}>clear</button>
    </form>
  );
}
