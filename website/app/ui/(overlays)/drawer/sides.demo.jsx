import { Dialog, DialogClose, DialogTitle, DialogTrigger, DrawerContent, Inline } from "@opentf/afw-ui";

export default function Sides() {
  return (
    <>
      {["start", "end", "top", "bottom"].map((side) => (
        <Dialog key={side}>
          <DialogTrigger>{side}</DialogTrigger>
          <DrawerContent side={side}>
            <DialogTitle>From the {side}</DialogTitle>
            <Inline><DialogClose>Close</DialogClose></Inline>
          </DrawerContent>
        </Dialog>
      ))}
    </>
  );
}
