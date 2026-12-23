// NumberField and Slider, server-rendered with values.
import { Field, NumberField, Slider, TextField } from "@opentf/afw-ui";

export default function Numbers() {
  onMount(() => {
    window.__afwReady = true;
  });
  let seats = $state(3);
  let price = $state(1.5);
  let volume = $state(40);
  let commits = $state(0);
  return (
    <main style="padding: 24px; display: grid; gap: 16px; max-width: 420px">
      <h1>Numbers</h1>
      <form id="numbers" style="display: grid; gap: 16px">
        <Field label="Seats" description="Billed monthly."><NumberField name="seats" min={1} max={12} value={seats} onValueChange={(n) => (seats = n)} /></Field>
        <Field label="Price"><NumberField name="price" step={0.01} start="$" end="USD" value={price} onValueChange={(n) => (price = n)} /></Field>
        <Field label="Off"><NumberField disabled value={2} /></Field>
        <Field label="Wrong" error="Too many"><NumberField value={99} max={10} variant="filled" /></Field>
        <Field label="Volume"><Slider name="volume" value={volume} format={(n) => `${n}%`} onValueChange={(n) => (volume = n)} onValueCommit={() => commits++} /></Field>
        <Field label="Fixed"><Slider data-fixed value={20} /></Field>
        <Field label="Plain"><TextField data-plain /></Field>
        <Field label="Ends"><Slider value={100} disabled /></Field>
      </form>
      <output id="state">{`${seats}|${price}|${volume}|${commits}`}</output>
      <div style="height: 1200px"></div>
    </main>
  );
}
