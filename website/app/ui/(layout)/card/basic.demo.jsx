import { Button, Card } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Card>
      <h3>Usage</h3>
      <p>4,210 requests today, 12% more than yesterday.</p>
      <footer><Button size="sm">Open report</Button></footer>
    </Card>
  );
}
