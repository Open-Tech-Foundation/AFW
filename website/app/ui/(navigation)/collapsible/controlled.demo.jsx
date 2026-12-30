import { Collapsible, CollapsibleContent, CollapsibleTrigger, Text } from "@opentf/afw-ui";

export default function Controlled() {
  let open = $state(true);
  return (
    <Collapsible open={open} onOpenChange={(o) => { open = o; }}>
      <Text>3 files changed.</Text>
      <CollapsibleTrigger variant="outline" size="sm">{open ? "Hide the files" : "Show the files"}</CollapsibleTrigger>
      <CollapsibleContent><Text tone="muted">app.jsx, layout.jsx and global.css</Text></CollapsibleContent>
    </Collapsible>
  );
}
