import { Field, NumberField } from "@opentf/afw-ui";

export default function Units() {
  return (
    <>
      <Field label="Price"><NumberField min={0} step={0.5} start="$" end="USD" value={12.5} /></Field>
      <Field label="Weight" error="Enter 30 kg or less"><NumberField max={30} end="kg" value={42} /></Field>
      <Field label="Disabled"><NumberField disabled value={3} /></Field>
    </>
  );
}
