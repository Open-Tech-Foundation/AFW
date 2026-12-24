import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Inline } from "@opentf/afw-ui";

export default function Confirm() {
  let answer = $state("Not asked yet");
  return (
    <>
      <Dialog onOpenChange={(open, value) => { if (!open) answer = value === "delete" ? "Deleted" : "Kept"; }}>
        <DialogTrigger>Delete project</DialogTrigger>
        <DialogContent role="alertdialog" closedby="none">
          <DialogTitle>Delete this project?</DialogTitle>
          <DialogDescription>Its pages and history are removed.</DialogDescription>
          <Inline justify="end">
            <DialogClose autofocus>Keep it</DialogClose>
            <DialogClose value="delete" class="afw-ui-button" data-variant="filled" data-tone="danger">Delete</DialogClose>
          </Inline>
        </DialogContent>
      </Dialog>
      <span>{answer}</span>
    </>
  );
}
