// The options of the lists and the items of a menu: icons, second lines, groups, shortcuts.
import { Button, Combobox, Field, InputGroup, Listbox, Menu, MenuCheckboxItem, MenuContent, MenuGroup, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuSub, MenuSubTrigger, MenuTrigger, MultiSelect, Select, TextField } from "@opentf/afw-ui";

const Dot = ({ color }) => <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill={color} /></svg>;
const COUNTRIES = [
  { value: "in", label: "India", description: "+91", icon: () => <Dot color="#f97316" />, group: "Asia" },
  { value: "fr", label: "France", description: "+33", icon: () => <Dot color="#2563eb" />, group: "Europe" },
  { value: "jp", label: "Japan", description: "+81", icon: () => <Dot color="#dc2626" />, group: "Asia" },
  { value: "de", label: "Germany", description: "+49", icon: () => <Dot color="#ca8a04" />, group: "Europe", disabled: true },
  { value: "it", label: "Italy", description: "+39", icon: () => <Dot color="#16a34a" />, group: "Europe" },
];
const ARABIC = ["مصر", "لبنان", "تونس"];

export default function OptionsPage() {
  let country = $state("jp");
  let several = $state(["in", "it"]);
  let picked = $state("fr");
  let native = $state(null);
  let found = $state([]);
  let loading = $state(false);
  let view = $state("list");
  let grid = $state(true);
  let last = $state("");
  onMount(() => (window.finish = () => { loading = false; found = ["Lyon", "Lille"]; }));
  return (
    <main style="padding: 32px; max-width: 26rem; display: grid; gap: 20px">
      <h1>Options</h1>
      <output id="state">{`${country ?? "-"}|${several.join("+")}|${picked}|${native ?? "-"}|${last}|${view}|${grid}`}</output>
      <form id="form" style="display: grid; gap: 20px">
        <Field label="Country"><Combobox class="one" name="one" clearable options={COUNTRIES} value={country} onValueChange={(v) => (country = v ?? null)} /></Field>
        <Field label="Countries"><MultiSelect class="many" name="many" clearable options={COUNTRIES} value={several} onValueChange={(v) => (several = v)} /></Field>
        <Field label="City"><Combobox class="remote" filter={false} loading={loading} options={found} onInputChange={() => { found = []; loading = true; }} /></Field>
        <Field label="Visit"><Listbox class="list" options={COUNTRIES} value={picked} onValueChange={(v) => (picked = v)} /></Field>
        <Field label="Ship to"><Select class="native" name="native" placeholder="Choose a country" options={COUNTRIES} value={native} onValueChange={(v) => (native = v)} /></Field>
        <Field label="Bill to"><Select class="free" name="free" options={COUNTRIES} /></Field>
        <Field label="Plain"><Select class="plain" options={["One", "Two"]} value="Two" /></Field>
        <Field label="Phone"><InputGroup start={<Select aria-label="Code" class="code" options={COUNTRIES} value="fr" />}><TextField /></InputGroup></Field>
        <div dir="rtl"><Field label="الدولة"><Combobox class="arabic" options={ARABIC} /></Field></div>
        <Button type="reset" data-name="undo">Reset</Button>
      </form>
      <Menu>
        <MenuTrigger data-name="file">File</MenuTrigger>
        <MenuContent>
          <MenuItem icon={<Dot color="currentColor" />} shortcut="Ctrl+S" onSelect={() => (last = "save")}>Save</MenuItem>
          <MenuItem description="Everyone with the link can read it" icon={<Dot color="currentColor" />} onSelect={() => (last = "share")}>Share</MenuItem>
          <MenuItem>Print</MenuItem>
          <MenuSub>
            <MenuSubTrigger icon={<Dot color="currentColor" />}>Export</MenuSubTrigger>
            <MenuContent><MenuItem>PDF</MenuItem></MenuContent>
          </MenuSub>
          <MenuSeparator />
          <MenuGroup label="Window">
            <MenuCheckboxItem checked={grid} shortcut="⌘G" onCheckedChange={(v) => (grid = v)}>Grid</MenuCheckboxItem>
          </MenuGroup>
          <MenuRadioGroup label="View" value={view} onValueChange={(v) => (view = v)}>
            <MenuRadioItem value="list" icon={<Dot color="currentColor" />}>List</MenuRadioItem>
            <MenuRadioItem value="board" icon={<Dot color="currentColor" />}>Board</MenuRadioItem>
          </MenuRadioGroup>
          <MenuItem tone="danger" icon={<Dot color="currentColor" />}>Delete</MenuItem>
        </MenuContent>
      </Menu>
    </main>
  );
}
