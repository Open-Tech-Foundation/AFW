import { Button, Tooltip } from "@opentf/afw-ui";

export default function Placement() {
  return (
    <>
      {["top", "right", "bottom", "left"].map((placement) => (
        <Tooltip key={placement} content={`On the ${placement}`} placement={placement}>
          <Button>{placement}</Button>
        </Tooltip>
      ))}
    </>
  );
}
