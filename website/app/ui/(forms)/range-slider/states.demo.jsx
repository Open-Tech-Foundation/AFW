import { Field, RangeSlider } from "@opentf/afw-ui";

export default function States() {
  return (
    <>
      <Field label="Opening hours">
        <RangeSlider max={24} value={[9, 17]} labels={{ start: "Opens", end: "Closes" }} format={(n) => `${n}:00`} />
      </Field>
      <Field label="Age" error="Choose a smaller range"><RangeSlider value={[18, 90]} /></Field>
      <Field label="Disabled"><RangeSlider value={[30, 60]} disabled /></Field>
    </>
  );
}
