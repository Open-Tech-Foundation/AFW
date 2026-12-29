import { Checkbox, Dialog, DialogClose, DialogDescription, DialogTitle, DialogTrigger, DrawerContent, Inline } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Dialog>
      <DialogTrigger>التصفية</DialogTrigger>
      <DrawerContent closeLabel="إغلاق">
        <DialogTitle>التصفية</DialogTitle>
        <DialogDescription>اختر الفواتير التي تريد عرضها.</DialogDescription>
        <Checkbox checked>مدفوعة</Checkbox>
        <Checkbox>متأخرة</Checkbox>
        <Inline justify="end"><DialogClose>تم</DialogClose></Inline>
      </DrawerContent>
    </Dialog>
  );
}
