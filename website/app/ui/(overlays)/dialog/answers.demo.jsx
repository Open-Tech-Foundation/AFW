import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Inline } from "@opentf/afw-ui";

const RESULTS = { save: "Saved", discard: "Changes dropped", "": "Still editing" };

export default function Answers() {
  let result = $state("Unsaved changes");
  return (
    <>
      <Dialog onOpenChange={(open, value) => { if (!open) result = RESULTS[value]; }}>
        <DialogTrigger>Leave the editor</DialogTrigger>
        <DialogContent role="alertdialog">
          <DialogTitle>Save your changes?</DialogTitle>
          <DialogDescription>You edited this page and haven't saved it.</DialogDescription>
          <Inline justify="end">
            <DialogClose>Keep editing</DialogClose>
            <DialogClose value="discard">Don't save</DialogClose>
            <DialogClose value="save" class="afw-ui-button" data-variant="filled" autofocus>Save</DialogClose>
          </Inline>
        </DialogContent>
      </Dialog>
      <span>{result}</span>
    </>
  );
}
