import { Radio, RadioGroup } from "@opentf/afw-ui";

export default function Rtl() {
  let plan = $state("team");
  return (
    <RadioGroup label="الخطة" name="rtl-plan" variant="card" value={plan} onValueChange={(v) => { plan = v; }}>
      <Radio value="solo" description="مشروع واحد">فردية</Radio>
      <Radio value="team" description="حتى عشرة أشخاص">فريق</Radio>
      <Radio value="company" description="بلا حدود">شركة</Radio>
    </RadioGroup>
  );
}
