import { Field, TimePicker } from "@opentf/afw-ui";

export default function Rtl() {
  let start = $state("09:30");
  return (
    <Field label="وقت البدء">
      <TimePicker value={start} onValueChange={(t) => { start = t; }} min="08:00" max="18:00" locale="ar" labels={{ choose: "اختر وقتًا" }} />
    </Field>
  );
}
