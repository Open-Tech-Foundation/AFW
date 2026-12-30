import { Field, TimePicker } from "@opentf/afw-ui";

const LABELS = { choose: "اختر وقتًا", hours: "الساعات", minutes: "الدقائق", period: "صباحًا أو مساءً", now: "الآن", done: "تم" };

export default function Rtl() {
  let start = $state("09:30");
  return (
    <Field label="وقت البدء">
      <TimePicker value={start} onValueChange={(t) => { start = t; }} min="08:00" max="18:00" locale="ar" labels={LABELS} />
    </Field>
  );
}
