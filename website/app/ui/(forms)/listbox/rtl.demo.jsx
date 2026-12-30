import { Field, Listbox } from "@opentf/afw-ui";

const CITIES = [
  { value: "ruh", label: "الرياض", description: "السعودية", group: "آسيا" },
  { value: "amm", label: "عمّان", description: "الأردن", group: "آسيا" },
  { value: "cai", label: "القاهرة", description: "مصر", group: "أفريقيا" },
];

export default function Rtl() {
  let city = $state("cai");
  return <Field label="المدينة"><Listbox options={CITIES} value={city} onValueChange={(v) => { city = v; }} /></Field>;
}
