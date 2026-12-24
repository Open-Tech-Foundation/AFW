import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Field, Inline, TextField,
} from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Dialog>
      <DialogTrigger>Rename project</DialogTrigger>
      <DialogContent>
        <DialogTitle>Rename project</DialogTitle>
        <DialogDescription>Everyone on the team sees the new name.</DialogDescription>
        <Field label="Name"><TextField value="Website" /></Field>
        <Inline justify="end">
          <DialogClose>Cancel</DialogClose>
          <DialogClose value="save" class="afw-ui-button" data-variant="filled">Save</DialogClose>
        </Inline>
      </DialogContent>
    </Dialog>
  );
}
