import { Chip, ChipGroup } from "../../components/Chip.jsx";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "../../components/Dialog.jsx";
import { Field } from "../../components/Field.jsx";
import { ToggleGroup, ToggleItem } from "../../components/Toggle.jsx";

export function Toggles() {
  let view = $state("list");
  let marks = $state(["bold"]);
  return (
    <div>
      <ToggleGroup label="View" data-testid="view" value={view} onValueChange={(v) => (view = v)}>
        <ToggleItem value="list">List</ToggleItem>
        <ToggleItem value="grid" label="Grid">#</ToggleItem>
        <ToggleItem value="map" disabled>Map</ToggleItem>
      </ToggleGroup>
      <ToggleGroup label="Format" name="marks" multiple data-testid="marks" value={marks} onValueChange={(v) => (marks = v)}>
        <ToggleItem value="bold">Bold</ToggleItem>
        <ToggleItem value="italic">Italic</ToggleItem>
      </ToggleGroup>
      <Field label="Density" description="Row height." error="Pick one">
        <ToggleGroup data-testid="density" disabled><ToggleItem value="a">A</ToggleItem></ToggleGroup>
      </Field>
      <output data-testid="state">{`${view}|${marks.join()}`}</output>
    </div>
  );
}

export function Chips() {
  let items = $state(["One", "Two", "Three"]);
  return (
    <div>
      <ChipGroup label="Filters" data-testid="group">
        {items.map((t) => <Chip key={t} onRemove={() => (items = items.filter((x) => x !== t))}>{t}</Chip>)}
      </ChipGroup>
      <Chip data-testid="plain" tone="success" variant="outline" size="sm" start="*">Plain</Chip>
      <Chip data-testid="locked" disabled onRemove={() => {}} removeLabel="Entfernen">Locked</Chip>
    </div>
  );
}

export function Looks() {
  return (
    <Dialog>
      <DialogTrigger data-testid="plain">Open</DialogTrigger>
      <DialogContent>
        <DialogTitle>Edit</DialogTitle>
        <DialogClose data-testid="tone" tone="danger">Discard</DialogClose>
        <DialogClose data-testid="full" variant="filled" tone="accent" size="lg" class="mine" value="ok">Save</DialogClose>
        <DialogClose data-testid="own" class="afw-ui-button" data-variant="soft">Own</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
