import { DatePicker, Field } from "@opentf/afw-ui";

const LABELS = { previous: "الشهر السابق", next: "الشهر التالي", month: "الشهر", year: "السنة", choose: "اختر تاريخًا" };

export default function Rtl() {
  let due = $state("2026-12-23");
  return (
    <Field label="تاريخ الاستحقاق">
      <DatePicker value={due} locale="ar" labels={LABELS} onValueChange={(v) => { due = v; }} />
    </Field>
  );
}
