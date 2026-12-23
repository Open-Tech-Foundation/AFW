// MultiSelect, server-rendered with chosen options.
import { Field, MultiSelect, TextField } from "@opentf/afw-ui";

const SKILLS = ["Accessibility", "CSS", "Design", "Go", "HTML", "JavaScript", "Python", "Rust", "Testing", "TypeScript"];

export default function Picker() {
  onMount(() => {
    window.__afwReady = true;
  });
  let skills = $state(["CSS", "Rust"]);
  return (
    <main style="padding: 24px; display: grid; gap: 16px; max-width: 360px">
      <h1>Pickers</h1>
      <form id="picker" style="display: grid; gap: 16px" onsubmit={(e) => { e.preventDefault(); window.__submitted = true; }}>
        <Field label="Skills" description="Up to 6."><MultiSelect name="skills" max={6} options={SKILLS} value={skills} onValueChange={(v) => (skills = v)} /></Field>
        <Field label="None"><MultiSelect placeholder="Choose some" options={SKILLS} /></Field>
        <Field label="Plain"><TextField data-plain /></Field>
        <Field label="Off"><MultiSelect disabled options={SKILLS} value={["Go"]} /></Field>
        <Field label="Wrong" error="Pick another"><MultiSelect variant="filled" allowCustomValue options={SKILLS} defaultValue={["A very long skill name that cannot fit in one line of this field"]} /></Field>
      </form>
      <output id="state">{skills.join()}</output>
    </main>
  );
}
