import { Badge } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <>
      <Badge tone="success" dot>Active</Badge>
      <Badge tone="warning">Due soon</Badge>
      <Badge tone="danger">Overdue</Badge>
      <Badge tone="danger" variant="filled" size="sm">12</Badge>
    </>
  );
}
