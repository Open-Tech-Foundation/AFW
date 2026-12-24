import { Popover, PopoverContent, PopoverTrigger } from "@opentf/afw-ui";

export default function Placement() {
  return (
    <>
      {["top", "right", "bottom", "left"].map((placement) => (
        <Popover key={placement}>
          <PopoverTrigger>{placement}</PopoverTrigger>
          <PopoverContent aria-label={`On the ${placement}`} placement={placement}>Opens on the {placement}</PopoverContent>
        </Popover>
      ))}
    </>
  );
}
