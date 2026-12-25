import { Badge, DescriptionList } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <DescriptionList variant="line">
      <div><dt>Order</dt><dd>ORD-2041</dd></div>
      <div><dt>Customer</dt><dd>Northwind Traders</dd></div>
      <div><dt>Status</dt><dd><Badge tone="success">Paid</Badge></dd></div>
      <div><dt>Ship to</dt><dd>12 Harbour Road, Lisbon</dd></div>
    </DescriptionList>
  );
}
