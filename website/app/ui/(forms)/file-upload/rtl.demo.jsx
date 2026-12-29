import { Field, FileUpload } from "@opentf/afw-ui";

const LABELS = {
  prompt: () => "أفلت الملفات هنا أو اخترها",
  drop: "أفلت للإضافة",
  limits: ({ maxSize, maxFiles }) => `حتى ${maxFiles} ملفات، ${maxSize} لكل ملف`,
  files: "الملفات المختارة",
  added: (count) => `الملفات المضافة: ${count}`,
  removed: (name) => `أُزيل ${name}`,
  remove: (name) => `إزالة ${name}`,
  type: "هذا النوع من الملفات غير مقبول",
  size: (maxSize) => `أكبر من ${maxSize}`,
  count: (maxFiles) => `يمكن إضافة ${maxFiles} ملفات فقط`,
  folder: "لا يمكن إضافة المجلدات",
};

export default function Rtl() {
  let files = $state([]);
  return (
    <Field label="الإيصالات" description="ملف PDF أو صورة.">
      <FileUpload multiple accept="image/*,.pdf" maxSize={5_000_000} maxFiles={3} labels={LABELS} value={files} onValueChange={(f) => { files = f; }} />
    </Field>
  );
}
