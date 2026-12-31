import { Button, Card } from "@opentf/afw-ui";

export default function Basic() {
  let open = $state(false);
  return (
    <Card>
      <h3>Usage</h3>
      <p>4,210 requests today, 12% more than yesterday.</p>
      {open ? <p>Yesterday: 3,810 requests. The busiest hour was 9am.</p> : null}
      <footer><Button size="sm" onclick={() => { open = !open; }}>{open ? "Hide report" : "Open report"}</Button></footer>
    </Card>
  );
}
