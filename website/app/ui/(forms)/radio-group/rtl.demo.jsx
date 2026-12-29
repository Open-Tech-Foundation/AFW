import { Radio, RadioGroup } from "@opentf/afw-ui";

export default function Rtl() {
  let plan = $state("team");
  return (
    <RadioGroup label="الخطة" name="rtl-plan" value={plan} onValueChange={(v) => { plan = v; }}>
      <Radio value="solo">فردية</Radio>
      <Radio value="team">فريق</Radio>
      <Radio value="company">شركة</Radio>
    </RadioGroup>
  );
}
