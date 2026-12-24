import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, DrawerContent, Field, Inline, Popover, PopoverContent, PopoverTrigger, Table, Textarea, TextField } from "@opentf/afw-ui";

export default function DialogsPage() {
  let closed = $state("");
  let guarded = $state(false);
  let warned = $state(false);
  let added = $state(false);
  let tipped = $state(false);
  const guard = $ref();
  onMount(() => {
    const onCancel = (e) => {
      if (warned) return;
      e.preventDefault();
      warned = true;
    };
    const dialog = guard.closest("dialog");
    dialog.addEventListener("cancel", onCancel);
    window.__afwReady = true;
    return () => dialog.removeEventListener("cancel", onCancel);
  });
  const log = (name) => (open, value) => { if (!open) closed = `${name}:${value}`; };
  return (
    <main style="padding: 24px">
      <h1>Dialogs</h1>
      <Inline>
        <Dialog onOpenChange={log("form")}>
          <DialogTrigger id="form">Form</DialogTrigger>
          <DialogContent class="form">
            <DialogTitle>Rename this project, whose name is so long that its title needs a second line</DialogTitle>
            <DialogDescription>Everyone on the team sees the new name.</DialogDescription>
            <Field label="Name"><TextField name="name" /></Field>
            <Inline justify="end"><DialogClose>Cancel</DialogClose><DialogClose value="save" variant="filled" tone="accent">Save</DialogClose></Inline>
          </DialogContent>
        </Dialog>
        <Dialog onOpenChange={log("long")}>
          <DialogTrigger id="long">Long</DialogTrigger>
          <DialogContent class="long" closeLabel="Close the terms">
            <DialogTitle>Terms</DialogTitle>
            {Array.from({ length: 30 }, (_, i) => <p key={i} style="margin: 0">Paragraph {i + 1}. The words that nobody reads, up to the edge of the dialog and on to the next line.</p>)}
            <Textarea aria-label="Comment" rows="4" />
            <Table caption="Fees" class="fees"><tbody><tr><td>Setup</td></tr><tr><td>Monthly</td></tr></tbody></Table>
            <DialogClose>Agree</DialogClose>
          </DialogContent>
        </Dialog>
        <Dialog onOpenChange={log("question")}>
          <DialogTrigger id="question">Question</DialogTrigger>
          <DialogContent role="alertdialog" class="question"><DialogTitle>Save?</DialogTitle><DialogClose>No</DialogClose></DialogContent>
        </Dialog>
        <Button id="guarded" onclick={() => (guarded = true)}>Guarded</Button>
        <Dialog open={guarded} onOpenChange={(open) => (guarded = open)}>
          <DialogContent class="guarded"><DialogTitle>Edit</DialogTitle><p ref={guard}>{warned ? "Not saved yet. Close again to leave." : "Type something."}</p></DialogContent>
        </Dialog>
        <Dialog onOpenChange={log("drawer")}>
          <DialogTrigger id="drawer">Drawer</DialogTrigger>
          <DrawerContent class="drawer"><DialogTitle>Filters</DialogTitle><DialogClose>Done</DialogClose></DrawerContent>
        </Dialog>
        <Button id="add" onclick={() => (added = true)}>Add an open one</Button>
        <Button id="tip" onclick={() => (tipped = true)}>Add a popover</Button>
      </Inline>
      {added ? <Dialog defaultOpen><DialogContent class="added"><DialogTitle>Welcome</DialogTitle></DialogContent></Dialog> : null}
      {tipped ? <Popover defaultOpen><PopoverTrigger>Hint</PopoverTrigger><PopoverContent class="tipped">New here</PopoverContent></Popover> : null}
      <output id="closed">{closed}</output>
    </main>
  );
}
