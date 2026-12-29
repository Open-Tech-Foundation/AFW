import { Field, NumberField } from "@opentf/afw-ui";

export default function Rtl() {
  let seats = $state(5);
  return (
    <Field label="المقاعد">
      <NumberField min={1} max={50} value={seats} decreaseLabel="إنقاص" increaseLabel="زيادة" onValueChange={(n) => { seats = n; }} />
    </Field>
  );
}
