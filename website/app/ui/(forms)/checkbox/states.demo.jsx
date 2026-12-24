import { Checkbox } from "@opentf/afw-ui";

export default function States() {
  return (
    <>
      <Checkbox indeterminate>Some of them</Checkbox>
      <Checkbox disabled>Disabled</Checkbox>
      <Checkbox disabled checked>Disabled, on</Checkbox>
    </>
  );
}
