import { Field, Select } from "@opentf/afw-ui";

const ROLES = [
  { value: "admin", label: "مدير", description: "كل الصلاحيات" },
  { value: "editor", label: "محرر", description: "يعدّل الصفحات" },
  { value: "viewer", label: "مشاهد", description: "يقرأ فقط" },
];

export default function Rtl() {
  let role = $state("editor");
  return <Field label="الدور"><Select options={ROLES} value={role} onValueChange={(v) => { role = v; }} /></Field>;
}
