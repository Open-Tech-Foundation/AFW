import { Button, Tooltip } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Tooltip content="ينسخ رابط المشاركة"><Button>مشاركة</Button></Tooltip>
      <Tooltip content="يفتح في نافذة جديدة"><Button>معاينة</Button></Tooltip>
    </>
  );
}
