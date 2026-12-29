import { Card, ContextMenu, ContextMenuTrigger, MenuContent, MenuItem } from "@opentf/afw-ui";

export default function Rtl() {
  let last = $state("انقر بالزر الأيمن، أو اضغط مطوّلًا.");
  return (
    <ContextMenu label="التقرير">
      <ContextMenuTrigger>
        <Card>
          <p>التقرير السنوي</p>
          <p>{last}</p>
        </Card>
      </ContextMenuTrigger>
      <MenuContent>
        <MenuItem onSelect={() => { last = "أُعيدت التسمية"; }}>إعادة تسمية</MenuItem>
        <MenuItem onSelect={() => { last = "نُسخ"; }}>نسخ</MenuItem>
        <MenuItem onSelect={() => { last = "حُذف"; }}>حذف</MenuItem>
      </MenuContent>
    </ContextMenu>
  );
}
