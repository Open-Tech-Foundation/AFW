import { Checkbox, Popover, PopoverClose, PopoverContent, PopoverTrigger, Stack } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Popover>
      <PopoverTrigger>الأعمدة</PopoverTrigger>
      <PopoverContent aria-label="الأعمدة">
        <Stack gap="sm" align="start">
          <Checkbox checked>العميل</Checkbox>
          <Checkbox checked>المبلغ</Checkbox>
          <Checkbox>تاريخ الاستحقاق</Checkbox>
          <PopoverClose>تم</PopoverClose>
        </Stack>
      </PopoverContent>
    </Popover>
  );
}
