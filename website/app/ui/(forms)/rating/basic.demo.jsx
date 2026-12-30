import { Field, Rating } from "@opentf/afw-ui";

export default function Basic() {
  let stars = $state(4);
  return (
    <>
      <Field label="Your rating"><Rating value={stars} onValueChange={(n) => { stars = n; }} /></Field>
      <Field label="In halves"><Rating defaultValue={2.5} step={0.5} /></Field>
    </>
  );
}
