import { Field, TextField } from "@opentf/afw-ui";

export default function Variants() {
  return (
    <>
      <Field label="Outline"><TextField placeholder="The default" /></Field>
      <Field label="Filled"><TextField variant="filled" placeholder="Quieter on a white page" /></Field>
      <Field label="Read-only"><TextField readonly value="INV-1042" /></Field>
      <Field label="Disabled"><TextField disabled value="Can't be changed" /></Field>
    </>
  );
}
