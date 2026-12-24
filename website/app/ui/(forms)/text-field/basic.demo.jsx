import { Field, TextField } from "@opentf/afw-ui";

export default function Basic() {
  let name = $state("");
  return (
    <>
      <Field label="Company">
        <TextField name="company" value={name} placeholder="Northwind Traders" onValueChange={(v) => { name = v; }} />
      </Field>
      <span>{name ? `Hello, ${name}` : "Type a name"}</span>
    </>
  );
}
