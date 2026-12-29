import { Avatar, Inline, Text } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Inline gap="sm"><Avatar name="سارة العتيبي" /><Text>سارة العتيبي</Text></Inline>
      <Inline gap="sm"><Avatar name="عمر حداد" tone="success" /><Text>عمر حداد</Text></Inline>
    </>
  );
}
