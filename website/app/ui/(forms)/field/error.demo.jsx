import { Field, TextField } from "@opentf/afw-ui";

export default function WithError() {
  let site = $state("acme");
  const taken = $derived(site.trim() === "acme");
  return (
    <Field label="Site name" error={taken ? "That name is taken" : null}>
      <TextField value={site} onValueChange={(v) => { site = v; }} />
    </Field>
  );
}
