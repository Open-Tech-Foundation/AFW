import { DateTimePicker, Field } from "@opentf/afw-ui";

const weekend = (date) => [0, 6].includes(new Date(`${date}T12:00`).getDay());

export default function Hours() {
  return (
    <Field label="Appointment" description="Monday to Friday, from 9 to 5.">
      <DateTimePicker dayStart="09:00" dayEnd="17:00" interval={60} isDateDisabled={weekend} isTimeDisabled={(time) => time === "12:00"} />
    </Field>
  );
}
