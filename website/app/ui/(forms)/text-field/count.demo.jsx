import { Field, TextField } from "@opentf/afw-ui";

export default function Count() {
  let title = $state("A guide to the harbour, its berths and tides");
  return (
    <>
      <Field label="Title" error={title.length > 40 ? "Use 40 characters or fewer" : undefined}>
        <TextField count={40} value={title} onValueChange={(v) => { title = v; }} />
      </Field>
      <Field label="Short name"><TextField count maxlength="12" value="Harbour" /></Field>
    </>
  );
}
