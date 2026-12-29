// SearchField, CopyButton, character counts, dialog sizes, and toasts that act and change.
import {
  Button, CopyButton, Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger, Field, Inline, InputGroup, SearchField, Textarea, TextField, Toaster, toast,
} from "@opentf/afw-ui";

export default function EssentialsPage() {
  let query = $state("");
  let asked = $state([]);
  let busy = $state(false);
  let undone = $state(0);
  let bio = $state("Sails at dawn.");
  let settle = null;
  const work = () => new Promise((resolve, reject) => (settle = { resolve, reject }));
  const save = () => {
    toast.promise(work, { loading: "Saving the crew list…", success: (n) => ({ message: `Saved ${n} people.`, title: "Crew" }), error: (e) => `Not saved: ${e.message}` }).catch(() => {});
  };
  onMount(() => {
    window.settle = (how, value) => settle[how](value);
    window.setBusy = (v) => (busy = v);
    window.setBio = (v) => (bio = v);
    window.setQuery = (v) => (query = v);
    window.__afwReady = true;
  });
  return (
    <main style="padding: 24px; display: grid; gap: 20px; grid-template-columns: minmax(0, 26rem)">
      <h1>Essentials</h1>
      <output id="state">{[query, asked.join("+"), undone].join("|")}</output>
      <SearchField class="boats" aria-label="Search boats" placeholder="Name or berth" value={query} onValueChange={(v) => (query = v)} onSearch={(v) => (asked = [...asked, v || "(all)"])} loading={busy} />
      <form id="form" onsubmit={(e) => e.preventDefault()} style="display: grid; gap: 20px">
        <Field label="Boat" description="The name on the hull."><SearchField class="own" name="boat" /></Field>
        <Field label="About you" description="Shown to the harbour."><Textarea class="bio" name="bio" count={40} value={bio} onValueChange={(v) => (bio = v)} /></Field>
        <Field label="Call sign"><TextField class="sign" name="sign" maxlength="8" count /></Field>
        <Field label="Short link"><InputGroup start="afw.dev/"><TextField class="link" maxlength="12" count /></InputGroup></Field>
        <Button type="reset" id="reset">Reset</Button>
      </form>
      <Inline>
        <code id="code">AFW-2026</code>
        <CopyButton class="copy-icon" text={() => document.getElementById("code").textContent} label="Copy the booking code" />
        <CopyButton class="copy-words" text="https://example.com/crew" label="Copy the link" showLabel variant="outline" />
        <CopyButton class="copy-solid" text="x" showLabel variant="filled" tone="accent" size="sm" />
      </Inline>
      <Inline>
        <Button id="delete" onclick={() => toast("Message deleted", { action: { label: "Undo", onSelect: () => undone++ } })}>Delete</Button>
        <Button id="save" onclick={save}>Save</Button>
        {["sm", "md", "lg", "full"].map((size) => (
          <Dialog key={size}>
            <DialogTrigger id={`dialog-${size}`} class={`open-${size}`}>{size}</DialogTrigger>
            <DialogContent size={size} class={`dialog-${size}`}><DialogTitle>Crew list</DialogTitle><p style="margin: 0">Everyone who sails this week, with the days they are on board and the berth where they join.</p><DialogClose>Done</DialogClose></DialogContent>
          </Dialog>
        ))}
      </Inline>
      <Toaster />
    </main>
  );
}
