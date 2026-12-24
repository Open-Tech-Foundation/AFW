import { Checkbox, Dialog, DialogClose, DialogDescription, DialogTitle, DialogTrigger, DrawerContent, Inline } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Dialog>
      <DialogTrigger>Filters</DialogTrigger>
      <DrawerContent>
        <DialogTitle>Filters</DialogTitle>
        <DialogDescription>Choose which invoices to show.</DialogDescription>
        <Checkbox checked>Paid</Checkbox>
        <Checkbox>Overdue</Checkbox>
        <Inline justify="end"><DialogClose>Done</DialogClose></Inline>
      </DrawerContent>
    </Dialog>
  );
}
