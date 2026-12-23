import { Menu, MenuContent, MenuItem, MenuSub, MenuSubTrigger, MenuTrigger } from "@opentf/afw-ui";

// Submenus, two levels deep, and labels to type.
export default function MenuPage() {
  let chosen = $state("");
  const choose = (what) => () => (chosen = what);
  onMount(() => (window.__afwMenuReady = true));
  return (
    <main style="padding: 40px 24px 400px">
      <h1>Menus</h1>
      <Menu>
        <MenuTrigger id="ignored">File</MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={choose("new")}>New</MenuItem>
          <MenuSub>
            <MenuSubTrigger data-name="export">Export</MenuSubTrigger>
            <MenuContent data-name="export-menu">
              <MenuItem onSelect={choose("pdf")}>PDF</MenuItem>
              <MenuItem onSelect={choose("text")}>Plain text</MenuItem>
              <MenuSub>
                <MenuSubTrigger data-name="image">Image</MenuSubTrigger>
                <MenuContent data-name="image-menu">
                  <MenuItem onSelect={choose("png")}>PNG</MenuItem>
                </MenuContent>
              </MenuSub>
              <MenuItem>Print</MenuItem>
              <MenuItem>Send</MenuItem>
            </MenuContent>
          </MenuSub>
          <MenuItem>Rename</MenuItem>
          <MenuItem>Reveal in folder</MenuItem>
          <MenuItem>Delete</MenuItem>
        </MenuContent>
      </Menu>
      <button type="button" id="after">After</button>
      <output id="chosen">{chosen}</output>
    </main>
  );
}
