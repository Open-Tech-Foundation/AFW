import { Field, TimePicker } from "@opentf/afw-ui";

export default function Slots() {
  return (
    <Field label="Table for two" description="Every half hour, from 6 to 10.">
      <TimePicker interval={30} min="18:00" max="22:00" />
    </Field>
  );
}
