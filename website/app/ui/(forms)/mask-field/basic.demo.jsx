import { Field, MaskField } from "@opentf/afw-ui";

export default function Basic() {
  let shown = $state("");
  let typed = $state("");
  return (
    <>
      <Field label="Phone" description="Ten digits, such as (415) 555-0123.">
        <MaskField mask="(999) 999-9999" type="tel" value={shown} onValueChange={(v, digits) => { shown = v; typed = digits; }} />
      </Field>
      <span>Typed: {typed || "nothing yet"}</span>
    </>
  );
}
