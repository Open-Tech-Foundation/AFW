import { Button } from "@opentf/afw-ui";

export default function Disabled() {
  return (
    <>
      <Button variant="filled" disabled>Filled</Button>
      <Button variant="soft" disabled>Soft</Button>
      <Button variant="outline" disabled>Outline</Button>
    </>
  );
}
