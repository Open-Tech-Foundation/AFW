import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Field, Inline, TextField,
} from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Dialog>
      <DialogTrigger>إعادة تسمية المشروع</DialogTrigger>
      <DialogContent closeLabel="إغلاق">
        <DialogTitle>إعادة تسمية المشروع</DialogTitle>
        <DialogDescription>يرى كل أعضاء الفريق الاسم الجديد.</DialogDescription>
        <Field label="الاسم"><TextField value="الموقع" /></Field>
        <Inline justify="end">
          <DialogClose>إلغاء</DialogClose>
          <DialogClose value="save" variant="filled">حفظ</DialogClose>
        </Inline>
      </DialogContent>
    </Dialog>
  );
}
