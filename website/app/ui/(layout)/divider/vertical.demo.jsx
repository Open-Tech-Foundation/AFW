import { Button, Divider, Inline } from "@opentf/afw-ui";

export default function Vertical() {
  return (
    <Inline gap="sm">
      <Button variant="ghost">Undo</Button>
      <Button variant="ghost">Redo</Button>
      <Divider orientation="vertical" />
      <Button variant="ghost">Share</Button>
    </Inline>
  );
}
