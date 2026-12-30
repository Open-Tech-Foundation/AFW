import { Card, Skeleton } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Card>
      <Skeleton shape="circle" />
      <Skeleton lines={3} />
    </Card>
  );
}
