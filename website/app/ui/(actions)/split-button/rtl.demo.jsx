import { MenuItem, SplitButton } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <SplitButton variant="filled" menuLabel="طرق أخرى للحفظ" menu={<><MenuItem>حفظ باسم…</MenuItem><MenuItem>حفظ نسخة</MenuItem></>}>
      حفظ
    </SplitButton>
  );
}
