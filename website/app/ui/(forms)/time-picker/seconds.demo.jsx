import { Field, TimePicker } from "@opentf/afw-ui";

export default function Seconds() {
  return (
    <>
      <Field label="Reminder" description="Every 5 minutes.">
        <TimePicker minuteStep={5} defaultValue="08:15" />
      </Field>
      <Field label="Lap time" description="To the second.">
        <TimePicker seconds defaultValue="14:30:05" />
      </Field>
    </>
  );
}
