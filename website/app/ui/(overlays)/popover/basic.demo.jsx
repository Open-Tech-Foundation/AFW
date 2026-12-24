import { Checkbox, Popover, PopoverClose, PopoverContent, PopoverTrigger, Stack } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Popover>
      <PopoverTrigger>Columns</PopoverTrigger>
      <PopoverContent aria-label="Columns">
        <Stack gap="sm" align="start">
          <Checkbox checked>Customer</Checkbox>
          <Checkbox checked>Amount</Checkbox>
          <Checkbox>Due date</Checkbox>
          <PopoverClose>Done</PopoverClose>
        </Stack>
      </PopoverContent>
    </Popover>
  );
}
