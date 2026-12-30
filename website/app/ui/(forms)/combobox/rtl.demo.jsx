import { Combobox, Field } from "@opentf/afw-ui";

const CITIES = [
  { value: "ruh", label: "الرياض", description: "السعودية", group: "آسيا" },
  { value: "amm", label: "عمّان", description: "الأردن", group: "آسيا" },
  { value: "bey", label: "بيروت", description: "لبنان", group: "آسيا" },
  { value: "cai", label: "القاهرة", description: "مصر", group: "أفريقيا" },
  { value: "tun", label: "تونس", description: "تونس", group: "أفريقيا" },
];

export default function Rtl() {
  let city = $state("cai");
  return (
    <Field label="المدينة">
      <Combobox
        clearable
        options={CITIES}
        value={city}
        onValueChange={(v) => { city = v; }}
        emptyText="لا توجد نتائج"
        resultsText={(count) => `النتائج: ${count}`}
      />
    </Field>
  );
}
