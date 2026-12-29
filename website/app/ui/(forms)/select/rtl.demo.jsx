import { Field, Select } from "@opentf/afw-ui";

export default function Rtl() {
  let role = $state("editor");
  return (
    <Field label="الدور">
      <Select value={role} onValueChange={(v) => { role = v; }}>
        <option value="admin">مدير</option>
        <option value="editor">محرر</option>
        <option value="viewer">مشاهد</option>
      </Select>
    </Field>
  );
}
