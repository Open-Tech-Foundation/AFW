import { Field, Slider } from "@opentf/afw-ui";

export default function Basic() {
  let volume = $state(40);
  let saved = $state(40);
  return (
    <Field label="Volume" description={`Saved: ${saved}%`}>
      <Slider
        value={volume}
        format={(n) => `${n}%`}
        onValueChange={(n) => { volume = n; }}
        onValueCommit={(n) => { saved = n; }}
      />
    </Field>
  );
}
