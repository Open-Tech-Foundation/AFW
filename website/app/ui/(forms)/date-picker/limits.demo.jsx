import { DatePicker, Field } from "@opentf/afw-ui";

const weekend = (date) => [0, 6].includes(new Date(date).getUTCDay());

export default function Limits() {
  return (
    <>
      <Field label="Meeting" description="Weekdays only."><DatePicker isDateDisabled={weekend} /></Field>
      <Field label="Trip" description="In January 2027."><DatePicker min="2027-01-01" max="2027-01-31" /></Field>
      <Field label="Disabled"><DatePicker disabled defaultValue="2026-12-23" /></Field>
    </>
  );
}
