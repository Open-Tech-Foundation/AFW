import { ActionBar, Button } from "@opentf/afw-ui";

export default function Rtl() {
  let open = $state(false);
  return (
    <>
      <Button onclick={() => { open = !open; }}>{open ? "إخفاء الشريط" : "إظهار الشريط"}</Button>
      <ActionBar label="تغييرات غير محفوظة" floating open={open} start="لديك تغييرات غير محفوظة">
        <Button size="sm" variant="ghost" onclick={() => { open = false; }}>تجاهل</Button>
        <Button size="sm" variant="filled" onclick={() => { open = false; }}>حفظ</Button>
      </ActionBar>
    </>
  );
}
