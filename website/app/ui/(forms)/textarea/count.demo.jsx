import { Field, Textarea } from "@opentf/afw-ui";

export default function Count() {
  let bio = $state("I sail at dawn.");
  return (
    <Field label="About you" description="Shown to your team.">
      <Textarea count={120} value={bio} onValueChange={(v) => { bio = v; }} />
    </Field>
  );
}
