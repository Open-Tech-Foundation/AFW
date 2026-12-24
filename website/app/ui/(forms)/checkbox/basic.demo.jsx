import { Checkbox } from "@opentf/afw-ui";

export default function Basic() {
  let agreed = $state(false);
  return (
    <>
      <Checkbox checked={agreed} onCheckedChange={(on) => { agreed = on; }}>I accept the terms</Checkbox>
      <span>{agreed ? "Thank you" : "Not yet"}</span>
    </>
  );
}
