import { Menu, MenuCheckboxItem, MenuContent, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from "@opentf/afw-ui";

export default function Choices() {
  let grid = $state(true);
  let sort = $state("name");
  return (
    <>
      <Menu>
        <MenuTrigger>View</MenuTrigger>
        <MenuContent>
          <MenuCheckboxItem checked={grid} onCheckedChange={(on) => { grid = on; }}>Show grid</MenuCheckboxItem>
          <MenuSeparator />
          <MenuRadioGroup label="Sort by" value={sort} onValueChange={(v) => { sort = v; }}>
            <MenuRadioItem value="name">Name</MenuRadioItem>
            <MenuRadioItem value="date">Date</MenuRadioItem>
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      <span>{grid ? "Grid" : "No grid"}, by {sort}</span>
    </>
  );
}
