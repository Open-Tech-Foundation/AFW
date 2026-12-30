import { Switch } from "../../components/Choice.jsx";
import { DateTimePicker } from "../../components/DateTimePicker.jsx";
import { Field } from "../../components/Field.jsx";
import { QRCode } from "../../components/QRCode.jsx";
import { TimePicker } from "../../components/TimePicker.jsx";

export function Alarm({ log, start = null, options }) {
  let at = $state(start);
  return (
    <form>
      <Field label="Alarm"><TimePicker name="at" locale="en-US" {...options} value={at} onValueChange={(t) => { at = t; log?.(t); }} /></Field>
      <button type="button" data-testid="clear" onclick={() => (at = null)}>clear</button>
    </form>
  );
}
export function Visit({ log, start = null, options }) {
  let at = $state(start);
  return <Field label="Visit"><DateTimePicker locale="en-US" dayStart="09:00" dayEnd="17:30" {...options} value={at} onValueChange={(t) => { at = t; log?.(t); }} /></Field>;
}
export function Pictures({ level }) {
  return <div><QRCode value="https://example.com" logo="/logo.svg" level={level} /><QRCode value="https://example.com" level="H" /></div>;
}
export function Sizes() {
  return <div><Switch size="lg" onLabel="" offLabel="">Large</Switch><Switch>Plain</Switch></div>;
}
