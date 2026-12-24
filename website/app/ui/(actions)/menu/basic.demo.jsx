import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@opentf/afw-ui";

export default function Basic() {
  let last = $state("nothing yet");
  return (
    <>
      <Menu>
        <MenuTrigger>Actions</MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => { last = "Rename"; }}>Rename</MenuItem>
          <MenuItem onSelect={() => { last = "Duplicate"; }}>Duplicate</MenuItem>
          <MenuItem disabled>Archive</MenuItem>
          <MenuSeparator />
          <MenuItem tone="danger" onSelect={() => { last = "Delete"; }}>Delete</MenuItem>
        </MenuContent>
      </Menu>
      <span>Chosen: {last}</span>
    </>
  );
}
