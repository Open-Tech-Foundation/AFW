import { Inline, Stat } from "@opentf/afw-ui";

export default function Sizes() {
  return (
    <Inline gap="xl" align="end">
      <Stat size="sm" label="Open" value="12" />
      <Stat label="Waiting" value="7" change="0" trend="flat" />
      <Stat size="lg" label="Solved" value="1,284" change="9%" trend="up" />
    </Inline>
  );
}
