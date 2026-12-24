import { Button, Inline, Text } from "@opentf/afw-ui";

export default function InlineExample() {
  return (
    <Inline justify="between">
      <Text>3 changes</Text>
      <Inline>
        <Button>Discard</Button>
        <Button variant="filled">Save</Button>
      </Inline>
    </Inline>
  );
}
