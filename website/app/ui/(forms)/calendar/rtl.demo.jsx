import { Calendar } from "@opentf/afw-ui";

const LABELS = { previous: "الشهر السابق", next: "الشهر التالي", month: "الشهر", year: "السنة" };

export default function Rtl() {
  let day = $state("2026-12-23");
  return (
    <Calendar value={day} locale="ar" labels={LABELS} onValueChange={(v) => { day = v; }} />
  );
}
