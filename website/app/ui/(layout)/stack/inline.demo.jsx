import { Button, Inline, Text } from "@opentf/afw-ui";

export default function InlineExample() {
  let changes = $state(3);
  let note = $state(null);
  return (
    <Inline justify="between">
      <Text>{note ?? `${changes} changes`}</Text>
      <Inline>
        <Button onclick={() => { changes = 0; note = "Changes discarded"; }}>Discard</Button>
        <Button variant="filled" onclick={() => { changes = 0; note = "All changes saved"; }}>Save</Button>
      </Inline>
    </Inline>
  );
}
