import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger, Text } from "@opentf/afw-ui";

const SIZES = { sm: "Small", md: "Medium", lg: "Large", full: "Full screen" };

export default function Sizes() {
  return (
    <>
      {Object.entries(SIZES).map(([size, name]) => (
        <Dialog key={size}>
          <DialogTrigger>{name}</DialogTrigger>
          <DialogContent size={size}>
            <DialogTitle>{name}</DialogTitle>
            <Text>On a phone they all take the width there is.</Text>
            <DialogClose>Close</DialogClose>
          </DialogContent>
        </Dialog>
      ))}
    </>
  );
}
