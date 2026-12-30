import { Card, ContextMenu, ContextMenuTrigger, MenuContent, MenuItem } from "@opentf/afw-ui";

export default function Rtl() {
  let last = $state("انقر بالزر الأيمن، أو اضغط مطوّلًا.");
  const onKey = (e) => {
    if (e.key === "F2") last = "أُعيدت التسمية";
    else if (e.key === "Delete") last = "حُذف";
  };
  return (
    <ContextMenu label="التقرير">
      <ContextMenuTrigger tabindex="0" onkeydown={onKey}>
        <Card>
          <p>التقرير السنوي</p>
          <p>{last}</p>
        </Card>
      </ContextMenuTrigger>
      <MenuContent>
        <MenuItem shortcut="F2" onSelect={() => { last = "أُعيدت التسمية"; }}>إعادة تسمية</MenuItem>
        <MenuItem onSelect={() => { last = "نُسخ"; }}>نسخ</MenuItem>
        <MenuItem tone="danger" shortcut="Delete" onSelect={() => { last = "حُذف"; }}>حذف</MenuItem>
      </MenuContent>
    </ContextMenu>
  );
}
