import { MenuItem, SplitButton } from "@opentf/afw-ui";

export default function Rtl() {
  let last = $state("لا شيء بعد");
  return (
    <>
      <SplitButton
        variant="filled"
        menuLabel="طرق أخرى للحفظ"
        onSelect={() => { last = "حفظ"; }}
        menu={
          <>
            <MenuItem onSelect={() => { last = "حفظ باسم"; }}>حفظ باسم…</MenuItem>
            <MenuItem onSelect={() => { last = "حفظ نسخة"; }}>حفظ نسخة</MenuItem>
          </>
        }
      >
        حفظ
      </SplitButton>
      <span>الاختيار: {last}</span>
    </>
  );
}
