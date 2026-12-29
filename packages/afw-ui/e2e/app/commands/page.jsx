// CommandPalette, ButtonGroup and SplitButton.
import { Button, ButtonGroup, CommandPalette, Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger, IconButton, MenuItem, SplitButton } from "@opentf/afw-ui";

const Dot = () => <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="currentColor" /></svg>;

export default function CommandsPage() {
  let open = $state(false);
  let log = $state([]);
  let asking = $state(false);
  let clicks = $state(0);
  const say = (what) => (log = [...log, what]);
  const COMMANDS = [
    { value: "new", label: "New file", description: "In this folder", group: "File", shortcut: "Ctrl+N", icon: () => <Dot />, onSelect: (v) => say(`own ${v}`) },
    { value: "gone", label: "Not now", group: "File", disabled: true },
    { value: "delete", label: "Delete…", group: "File", onSelect: () => (asking = true) },
    { value: "menu", label: "Go to menus", group: "Go to", href: "/menu/" },
    ...Array.from({ length: 20 }, (_, i) => ({ value: `t${i}`, label: `Theme ${i + 1}`, group: "Themes" })),
  ];
  onMount(() => (window.__afwCommandsReady = true));
  return (
    <main style="padding: 32px; display: grid; gap: 24px; justify-items: start">
      <h1>Commands</h1>
      <output id="log">{log.join()}</output>
      <output id="clicks">{String(clicks)}</output>
      <Button data-name="open" onclick={() => (open = true)}>Search commands</Button>
      <CommandPalette open={open} onOpenChange={(o) => (open = o)} options={COMMANDS} onSelect={(v) => say(v)} />
      <Dialog open={asking} onOpenChange={(o) => (asking = o)}>
        <DialogContent class="ask"><DialogTitle>Delete it?</DialogTitle><DialogClose variant="outline">Keep</DialogClose></DialogContent>
      </Dialog>
      <ButtonGroup label="Zoom" class="zoom">
        <IconButton label="Zoom out">−</IconButton>
        <Button>100%</Button>
        <IconButton label="Zoom in">+</IconButton>
      </ButtonGroup>
      <ButtonGroup label="Mixed" class="mixed">
        <Button variant="soft">One</Button>
        <Button variant="soft">Two</Button>
        <Dialog><DialogTrigger variant="soft">Dialog</DialogTrigger><DialogContent><DialogTitle>Hello</DialogTitle></DialogContent></Dialog>
      </ButtonGroup>
      <div id="splits" style="display: flex; flex-wrap: wrap; gap: 12px">
        <SplitButton class="main" variant="filled" menuLabel="More ways to save" onSelect={() => clicks++} menu={<><MenuItem onSelect={() => say("as")}>Save as…</MenuItem><MenuItem>Save a copy</MenuItem></>}>Save</SplitButton>
        <SplitButton menu={<MenuItem>Draft</MenuItem>}>Send</SplitButton>
        <SplitButton size="sm" variant="filled" tone="danger" menu={<MenuItem>All</MenuItem>}>Delete</SplitButton>
        <SplitButton class="off" disabled menu={<MenuItem>All</MenuItem>}>Off</SplitButton>
        <SplitButton class="busy" loading onSelect={() => clicks++} menu={<MenuItem>All</MenuItem>}>Busy</SplitButton>
        <div dir="rtl"><SplitButton variant="filled" menu={<MenuItem>نسخة</MenuItem>}>حفظ</SplitButton></div>
      </div>
    </main>
  );
}
