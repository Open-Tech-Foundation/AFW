import { Button, ButtonGroup } from "@opentf/afw-ui";

export default function Rtl() {
  let last = $state("لا شيء بعد");
  return (
    <>
      <ButtonGroup label="السجل">
        <Button onclick={() => { last = "تراجع"; }}>تراجع</Button>
        <Button onclick={() => { last = "إعادة"; }}>إعادة</Button>
        <Button onclick={() => { last = "حفظ"; }}>حفظ</Button>
      </ButtonGroup>
      <span>آخر إجراء: {last}</span>
    </>
  );
}
