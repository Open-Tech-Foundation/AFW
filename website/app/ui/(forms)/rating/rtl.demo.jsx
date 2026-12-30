import { Field, Rating } from "@opentf/afw-ui";

export default function Rtl() {
  let stars = $state(3.5);
  return (
    <Field label="تقييمك">
      <Rating value={stars} step={0.5} onValueChange={(n) => { stars = n; }} valueText={(n, max) => (n ? `${n} من ${max}` : "بلا تقييم")} />
    </Field>
  );
}
