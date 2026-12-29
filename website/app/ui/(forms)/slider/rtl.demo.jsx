import { Field, Slider } from "@opentf/afw-ui";

export default function Rtl() {
  let volume = $state(40);
  return (
    <Field label="مستوى الصوت">
      <Slider value={volume} format={(n) => `${n}%`} onValueChange={(n) => { volume = n; }} />
    </Field>
  );
}
