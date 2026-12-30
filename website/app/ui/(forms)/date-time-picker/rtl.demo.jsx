import { DateTimePicker, Field } from "@opentf/afw-ui";

const LABELS = { previous: "الشهر السابق", next: "الشهر التالي", month: "الشهر", year: "السنة", choose: "اختر تاريخًا ووقتًا", chooseTime: "اختر وقتًا", hours: "الساعات", minutes: "الدقائق", period: "صباحًا أو مساءً", now: "الآن", done: "تم" };

export default function Rtl() {
  let at = $state("2026-12-23T14:30");
  return (
    <Field label="الموعد">
      <DateTimePicker value={at} onValueChange={(v) => { at = v; }} dayStart="08:00" dayEnd="18:00" locale="ar" labels={LABELS} />
    </Field>
  );
}
