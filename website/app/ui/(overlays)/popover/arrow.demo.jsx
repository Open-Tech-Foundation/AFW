import { Button, Popover, PopoverContent, PopoverTrigger, Tooltip } from "@opentf/afw-ui";

export default function Arrow() {
  return (
    <>
      <Popover>
        <PopoverTrigger>Share</PopoverTrigger>
        <PopoverContent arrow aria-label="Share">Anyone with the link can view.</PopoverContent>
      </Popover>
      <Tooltip arrow content="Copy the link"><Button>Copy</Button></Tooltip>
    </>
  );
}
