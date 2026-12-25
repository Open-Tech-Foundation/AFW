import { Card, ContextMenu, ContextMenuTrigger, MenuContent, MenuItem, TextLink } from "@opentf/afw-ui";

export default function Basic() {
  let last = $state("Right-click it, or press and hold.");
  return (
    <ContextMenu label="Report.pdf">
      <ContextMenuTrigger>
        <Card>
          <p><TextLink href="/ui/context-menu">Report.pdf</TextLink></p>
          <p>{last}</p>
        </Card>
      </ContextMenuTrigger>
      <MenuContent>
        <MenuItem onSelect={() => { last = "Renamed"; }}>Rename</MenuItem>
        <MenuItem onSelect={() => { last = "Copied"; }}>Duplicate</MenuItem>
        <MenuItem onSelect={() => { last = "Deleted"; }}>Delete</MenuItem>
      </MenuContent>
    </ContextMenu>
  );
}
