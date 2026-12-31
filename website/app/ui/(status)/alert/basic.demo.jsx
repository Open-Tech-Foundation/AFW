import { Alert, Button } from "@opentf/afw-ui";

export default function Basic() {
  let state = $state("failed"); // or "updated", "dismissed"
  return (
    <>
      {state === "failed" ? (
        <Alert
          tone="danger"
          title="Payment failed"
          onDismiss={() => { state = "dismissed"; }}
          actions={<Button size="sm" variant="outline" tone="danger" onclick={() => { state = "updated"; }}>Update card</Button>}
        >
          The card ending in 4242 was declined. Update it to keep your plan.
        </Alert>
      ) : (
        <div><Button onclick={() => { state = "failed"; }}>Show it again</Button></div>
      )}
      {state === "updated" ? <Alert tone="success" title="Card updated">Your plan continues.</Alert> : null}
    </>
  );
}
