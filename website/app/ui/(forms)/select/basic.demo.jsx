import { Field, Select } from "@opentf/afw-ui";

export default function Basic() {
  let role = $state("editor");
  return (
    <>
      <Field label="Role">
        <Select name="role" value={role} onValueChange={(v) => { role = v; }}>
          <option value="admin">Admin</option>
          <option value="editor">Editor</option>
          <option value="viewer">Viewer</option>
        </Select>
      </Field>
      <span>Role: {role}</span>
    </>
  );
}
