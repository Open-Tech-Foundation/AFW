import { Field, TimePicker } from "@opentf/afw-ui";

export default function Limits() {
  return (
    <>
      <Field label="Visit" description="From 8 to 6, not at noon.">
        <TimePicker min="08:00" max="18:00" interval={60} isTimeDisabled={(t) => t.startsWith("12:")} />
      </Field>
      <Field label="Night shift ends" description="A max before min is on the next day.">
        <TimePicker min="22:00" max="06:00" defaultValue="05:30" />
      </Field>
    </>
  );
}
