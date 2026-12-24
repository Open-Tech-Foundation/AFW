import { Radio, RadioGroup } from "@opentf/afw-ui";

export default function Basic() {
  let plan = $state("team");
  return (
    <>
      <RadioGroup label="Plan" name="plan" value={plan} onValueChange={(v) => { plan = v; }}>
        <Radio value="solo">Solo</Radio>
        <Radio value="team">Team</Radio>
        <Radio value="company">Company</Radio>
      </RadioGroup>
      <span>You chose {plan}</span>
    </>
  );
}
