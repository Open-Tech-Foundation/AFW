import { Checkbox, CheckboxGroup } from "@opentf/afw-ui";

export default function Group() {
  let topics = $state(["billing"]);
  return (
    <CheckboxGroup
      label="Email me about"
      description="You can change this later."
      name="topics"
      value={topics}
      onValueChange={(v) => { topics = v; }}
      error={topics.length ? null : "Choose at least one"}
    >
      <Checkbox value="billing">Billing</Checkbox>
      <Checkbox value="security">Security</Checkbox>
      <Checkbox value="news">Product news</Checkbox>
    </CheckboxGroup>
  );
}
