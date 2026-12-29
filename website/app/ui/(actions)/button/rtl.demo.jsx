import { Button } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Rtl() {
  return (
    <>
      <Button variant="filled">
        حفظ التغييرات
        <Icon d="M13 8H3M7 4 3 8l4 4" />
      </Button>
      <Button>إلغاء</Button>
      <Button variant="ghost" loading>جارٍ الإرسال</Button>
    </>
  );
}
