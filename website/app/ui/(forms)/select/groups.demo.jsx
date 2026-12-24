import { Field, Select } from "@opentf/afw-ui";

export default function Groups() {
  return (
    <>
      <Field label="Region">
        <Select variant="filled">
          <optgroup label="Europe">
            <option>Frankfurt</option>
            <option>Dublin</option>
          </optgroup>
          <optgroup label="Asia">
            <option>Mumbai</option>
            <option disabled>Tokyo (full)</option>
          </optgroup>
        </Select>
      </Field>
      <Field label="Disabled"><Select disabled><option>Team</option></Select></Field>
    </>
  );
}
