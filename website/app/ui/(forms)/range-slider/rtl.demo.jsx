import { Field, RangeSlider } from "@opentf/afw-ui";

export default function Rtl() {
  let price = $state([120, 340]);
  return (
    <Field label="السعر لليلة">
      <RangeSlider max={500} step={10} value={price} labels={{ start: "من", end: "إلى" }} format={(n) => `${n} ر.س`} onValueChange={(p) => { price = p; }} />
    </Field>
  );
}
