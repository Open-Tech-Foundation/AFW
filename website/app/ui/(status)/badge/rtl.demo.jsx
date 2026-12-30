import { Badge } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Badge tone="success" dot>نشط</Badge>
      <Badge tone="warning">يستحق قريبًا</Badge>
      <Badge tone="danger" variant="filled">متأخر</Badge>
    </>
  );
}
