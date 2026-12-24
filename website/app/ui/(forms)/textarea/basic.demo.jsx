import { Field, Textarea } from "@opentf/afw-ui";

export default function Basic() {
  let note = $state("Leave it at the front desk.");
  return (
    <Field label="Delivery note" description={`${note.length} of 200 characters`}>
      <Textarea rows="4" maxlength="200" value={note} onValueChange={(v) => { note = v; }} />
    </Field>
  );
}
