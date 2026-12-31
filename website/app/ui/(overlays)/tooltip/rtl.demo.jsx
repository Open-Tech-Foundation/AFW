import { Button, Tooltip } from "@opentf/afw-ui";

export default function Rtl() {
  let last = $state(null);
  return (
    <>
      <Tooltip content="ينسخ رابط المشاركة"><Button onclick={() => { last = "نُسخ الرابط"; }}>مشاركة</Button></Tooltip>
      <Tooltip content="يفتح في نافذة جديدة"><Button onclick={() => { last = "المعاينة"; }}>معاينة</Button></Tooltip>
      {last ? <span>{last}</span> : null}
    </>
  );
}
