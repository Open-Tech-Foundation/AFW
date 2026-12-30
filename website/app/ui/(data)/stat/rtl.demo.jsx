import { Inline, Stat } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Inline gap="xl">
      <Stat label="الإيرادات" value="48,200" change="12%" trend="up" description="عن الشهر الماضي" />
      <Stat label="المرتجعات" value="31" change="4" trend="down" tone="success" />
    </Inline>
  );
}
