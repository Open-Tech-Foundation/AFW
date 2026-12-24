import { Radio, RadioGroup } from "@opentf/afw-ui";

export default function WithError() {
  let speed = $state(null);
  return (
    <RadioGroup label="Delivery" value={speed} error={speed ? null : "Choose how to send it"} onValueChange={(v) => { speed = v; }}>
      <Radio value="standard">Standard, 3 days</Radio>
      <Radio value="express">Express, next day</Radio>
      <Radio value="pickup" disabled>Pick up, not available</Radio>
    </RadioGroup>
  );
}
