import { Alert, Button } from "@opentf/afw-ui";

export default function Basic() {
  let shown = $state(true);
  return shown ? (
    <Alert
      tone="danger"
      title="Payment failed"
      onDismiss={() => { shown = false; }}
      actions={<Button size="sm" variant="outline" tone="danger">Update card</Button>}
    >
      The card ending in 4242 was declined. Update it to keep your plan.
    </Alert>
  ) : (
    <div><Button onclick={() => { shown = true; }}>Show it again</Button></div>
  );
}
