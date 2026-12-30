import { Radio, RadioGroup } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Cards() {
  let plan = $state("team");
  return (
    <RadioGroup label="Plan" variant="card" columns={3} value={plan} onValueChange={(v) => { plan = v; }}>
      <Radio value="solo" icon={<Icon d="M8 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3.5 13.5a4.5 4.5 0 0 1 9 0" />} description="One person">Solo</Radio>
      <Radio value="team" icon={<Icon d="M6 8a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6ZM2 13a4 4 0 0 1 8 0M10.5 8a2 2 0 1 0-.5-4M11.5 9.5A3.5 3.5 0 0 1 14 13" />} description="Up to ten people">Team</Radio>
      <Radio value="company" icon={<Icon d="M3 14V3h6v11M9 7h4v7M2 14h12M5.5 6h1M5.5 9h1" />} description="No limit">Company</Radio>
    </RadioGroup>
  );
}
