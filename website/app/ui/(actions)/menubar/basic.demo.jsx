import { Menu, Menubar, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuSub, MenuSubTrigger, MenuTrigger } from "@opentf/afw-ui";

export default function Basic() {
  let last = $state("nothing yet");
  let ruler = $state(true);
  return (
    <>
      <Menubar label="Document">
        <Menu>
          <MenuTrigger>File</MenuTrigger>
          <MenuContent>
            <MenuItem shortcut="Ctrl+N" onSelect={() => { last = "New"; }}>New</MenuItem>
            <MenuItem shortcut="Ctrl+S" onSelect={() => { last = "Save"; }}>Save</MenuItem>
            <MenuSub>
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuContent>
                <MenuItem onSelect={() => { last = "PDF"; }}>PDF</MenuItem>
                <MenuItem onSelect={() => { last = "Web page"; }}>Web page</MenuItem>
              </MenuContent>
            </MenuSub>
          </MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger>Edit</MenuTrigger>
          <MenuContent>
            <MenuItem shortcut="Ctrl+Z" onSelect={() => { last = "Undo"; }}>Undo</MenuItem>
            <MenuItem disabled>Redo</MenuItem>
          </MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger>View</MenuTrigger>
          <MenuContent>
            <MenuCheckboxItem checked={ruler} onCheckedChange={(on) => { ruler = on; }}>Ruler</MenuCheckboxItem>
            <MenuSeparator />
            <MenuItem onSelect={() => { last = "Full screen"; }}>Full screen</MenuItem>
          </MenuContent>
        </Menu>
      </Menubar>
      <span>Chosen: {last}</span>
    </>
  );
}
