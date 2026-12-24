import { Button, Dialog, DialogClose, DialogContent, DialogTitle, Inline } from "@opentf/afw-ui";

export default function Controlled() {
  let open = $state(false);
  return (
    <>
      <Button onclick={() => { open = true; }}>Show the news</Button>
      <Dialog open={open} onOpenChange={(v) => { open = v; }}>
        <DialogContent closedby="any">
          <DialogTitle>Dark mode is here</DialogTitle>
          <p>Press outside to close this one.</p>
          <Inline justify="end"><DialogClose>Close</DialogClose></Inline>
        </DialogContent>
      </Dialog>
    </>
  );
}
