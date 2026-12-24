import { Field, Textarea } from "@opentf/afw-ui";

export default function Variants() {
  return (
    <>
      <Field label="Outline"><Textarea rows="2" placeholder="The default" /></Field>
      <Field label="Filled"><Textarea rows="2" variant="filled" placeholder="Quieter on a white page" /></Field>
    </>
  );
}
