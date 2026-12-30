import { Button } from "@opentf/afw-ui";

export default function Shape() {
  return (
    <>
      <Button shape="pill" variant="filled">Follow</Button>
      <Button shape="pill">Message</Button>
      <Button shape="pill" variant="soft" size="sm">New</Button>
    </>
  );
}
