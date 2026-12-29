import { Combobox, Field } from "@opentf/afw-ui";

const COUNTRIES = ["الأردن", "الإمارات", "الجزائر", "السعودية", "العراق", "الكويت", "المغرب", "تونس", "عُمان", "قطر", "لبنان", "مصر"];

export default function Rtl() {
  let country = $state("مصر");
  return (
    <Field label="الدولة">
      <Combobox
        options={COUNTRIES}
        value={country}
        onValueChange={(v) => { country = v; }}
        emptyText="لا توجد نتائج"
        resultsText={(count) => `النتائج: ${count}`}
      />
    </Field>
  );
}
