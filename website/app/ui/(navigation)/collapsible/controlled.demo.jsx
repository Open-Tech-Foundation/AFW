import { Collapsible, CollapsibleContent, CollapsibleTrigger, Stack, Text } from "@opentf/afw-ui";

export default function Controlled() {
  let open = $state(true);
  return (
    <Collapsible open={open} onOpenChange={(o) => { open = o; }}>
      <Stack gap="sm" align="start">
        <Text>3 files changed.</Text>
        <CollapsibleTrigger variant="outline" size="sm">{open ? "Hide the files" : "Show the files"}</CollapsibleTrigger>
        <CollapsibleContent><Text tone="muted">app.jsx, layout.jsx and global.css</Text></CollapsibleContent>
      </Stack>
    </Collapsible>
  );
}
