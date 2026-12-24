import {
  Button, Chip, ChipGroup, Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger, Field, Inline, Menu, MenuContent, MenuItem, MenuTrigger,
  IconButton, Popover, PopoverClose, PopoverContent, PopoverTrigger, ToggleGroup, ToggleItem, Tooltip,
} from "@opentf/afw-ui";

const Rows = () => <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" /></svg>;
const TONES = ["neutral", "accent", "info", "success", "warning", "danger"];

export default function TogglesPage() {
  let view = $state("list");
  let marks = $state(["bold"]);
  let filters = $state(["Paid", "Overdue", "Draft"]);
  let answer = $state("");
  let sent = $state("");
  onMount(() => (window.__afwReady = true));
  return (
    <main style="padding: 24px; display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr)">
      <h1>Toggles and chips</h1>
      <form id="form" onsubmit={(e) => { e.preventDefault(); sent = new URLSearchParams(new FormData(e.currentTarget)).toString(); }}>
        <Inline>
          <ToggleGroup id="view" label="View" name="view" value={view} onValueChange={(v) => (view = v)}>
            <ToggleItem value="list">List</ToggleItem>
            <ToggleItem value="grid">Grid</ToggleItem>
            <ToggleItem value="map" disabled>Map</ToggleItem>
            <ToggleItem value="board">Board</ToggleItem>
          </ToggleGroup>
          <Button id="beside" type="submit">Send</Button>
          <ToggleGroup id="marks" label="Format" name="marks" multiple value={marks} onValueChange={(v) => (marks = v)}>
            <ToggleItem value="bold">Bold</ToggleItem>
            <ToggleItem value="italic">Italic</ToggleItem>
            <ToggleItem value="list" label="Bulleted list"><Rows /></ToggleItem>
          </ToggleGroup>
        </Inline>
      </form>
      <output id="state">{`${view}|${marks.join()}|${filters.join()}|${answer}|${sent}`}</output>
      <Field label="Density" description="How close the rows are.">
        <ToggleGroup id="density" size="sm" value="comfortable">
          <ToggleItem value="compact">Compact</ToggleItem>
          <ToggleItem value="comfortable">Comfortable</ToggleItem>
          <ToggleItem value="spacious">Spacious</ToggleItem>
        </ToggleGroup>
      </Field>
      <ToggleGroup label="Off" disabled value="a"><ToggleItem value="a">Can't change</ToggleItem></ToggleGroup>
      <ChipGroup id="filters" label="Filters">
        {filters.map((f) => <Chip key={f} onRemove={() => (filters = filters.filter((x) => x !== f))}>{`Status: ${f}`}</Chip>)}
      </ChipGroup>
      <Inline id="chips">
        {["soft", "filled", "outline"].flatMap((v) => TONES.map((t) => <Chip key={v + t} variant={v} tone={t} size={v === "outline" ? "sm" : "md"} onRemove={() => {}}>{t}</Chip>))}
        <Chip>Plain</Chip>
        <Chip disabled onRemove={() => {}}>Locked</Chip>
        <Chip id="long" onRemove={() => {}}>A label somebody typed that is far longer than a chip should be, so it has to wrap on a phone</Chip>
      </Inline>
      <Inline id="looks">
        <Dialog onOpenChange={(open, value) => { if (!open) answer = value; }}>
          <DialogTrigger variant="filled" tone="accent">Edit</DialogTrigger>
          <DialogContent class="edit">
            <DialogTitle>Edit project</DialogTitle>
            <Inline justify="end">
              <DialogClose variant="outline">Cancel</DialogClose>
              <DialogClose value="saved" variant="filled" tone="accent">Save</DialogClose>
            </Inline>
          </DialogContent>
        </Dialog>
        <Button id="same" variant="filled" tone="accent">Edit</Button>
        <Popover>
          <PopoverTrigger variant="ghost" size="sm">Share</PopoverTrigger>
          <PopoverContent aria-label="Share" role="group"><PopoverClose variant="link">Done</PopoverClose></PopoverContent>
        </Popover>
        <Menu>
          <MenuTrigger tone="danger">More</MenuTrigger>
          <MenuContent><MenuItem>Archive</MenuItem></MenuContent>
        </Menu>
        <Tooltip content="Show as rows"><IconButton id="tipped" label="Rows"><Rows /></IconButton></Tooltip>
        <Dialog><DialogTrigger id="bare">Plain</DialogTrigger><DialogContent><DialogTitle>Plain</DialogTitle><DialogClose>Close</DialogClose></DialogContent></Dialog>
      </Inline>
    </main>
  );
}
