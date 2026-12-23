import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuSub, MenuSubTrigger, MenuTrigger } from "../../components/Menu.jsx";

export function Basic(props) {
  let grid = $state(false);
  let sort = $state("name");
  return (
    <div>
      <Menu>
        <MenuTrigger data-testid="trigger">Actions</MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => props.log?.("rename")}>Rename</MenuItem>
          <MenuItem disabled onSelect={() => props.log?.("never")}>Archive</MenuItem>
          <MenuItem href="#settings">Settings</MenuItem>
          <MenuSeparator />
          <MenuCheckboxItem checked={grid} onCheckedChange={(v) => (grid = v)}>Show grid</MenuCheckboxItem>
          <MenuRadioGroup label="Sort by" value={sort} onValueChange={(v) => (sort = v)}>
            <MenuRadioItem value="name">Name</MenuRadioItem>
            <MenuRadioItem value="date">Date</MenuRadioItem>
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      <span data-testid="grid">{grid ? "on" : "off"}</span>
      <span data-testid="sort">{sort}</span>
      <button data-testid="after">After</button>
    </div>
  );
}

export function Nested() {
  return (
    <div>
      <Menu>
        <MenuTrigger data-testid="trigger">File</MenuTrigger>
        <MenuContent>
          <MenuItem>Rename</MenuItem>
          <MenuItem disabled>Reset</MenuItem>
          <MenuItem>Reveal</MenuItem>
          <MenuSub>
            <MenuSubTrigger>Export</MenuSubTrigger>
            <MenuContent class="export">
              <MenuItem>PDF</MenuItem>
              <MenuSub>
                <MenuSubTrigger>Image</MenuSubTrigger>
                <MenuContent class="image">
                  <MenuItem>PNG</MenuItem>
                </MenuContent>
              </MenuSub>
            </MenuContent>
          </MenuSub>
          <MenuSub>
            <MenuSubTrigger disabled>Share</MenuSubTrigger>
            <MenuContent class="share">
              <MenuItem>Mail</MenuItem>
            </MenuContent>
          </MenuSub>
        </MenuContent>
      </Menu>
      <button data-testid="after">After</button>
    </div>
  );
}
