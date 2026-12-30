import { Collapsible, CollapsibleContent, CollapsibleTrigger, Text } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Collapsible defaultOpen>
      <CollapsibleTrigger variant="ghost">إعدادات متقدمة</CollapsibleTrigger>
      <CollapsibleContent><Text>تظهر هنا الإعدادات الأقل استخدامًا.</Text></CollapsibleContent>
    </Collapsible>
  );
}
