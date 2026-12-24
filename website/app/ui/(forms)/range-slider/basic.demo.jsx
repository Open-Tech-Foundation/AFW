import { Field, RangeSlider } from "@opentf/afw-ui";

export default function Basic() {
  let price = $state([120, 340]);
  return (
    <Field label="Price per night">
      <RangeSlider max={500} step={10} value={price} format={(n) => `$${n}`} onValueChange={(p) => { price = p; }} />
    </Field>
  );
}
