import { Field, Slider } from "@opentf/afw-ui";

export default function Steps() {
  return (
    <>
      <Field label="Budget">
        <Slider max={5000} step={50} value={1200} format={(n) => `$${n.toLocaleString("en")}`} />
      </Field>
      <Field label="Opacity"><Slider max={1} step={0.05} value={0.8} showValue={false} /></Field>
      <Field label="Disabled"><Slider value={70} disabled /></Field>
    </>
  );
}
