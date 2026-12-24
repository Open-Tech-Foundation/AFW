import { Button } from "@opentf/afw-ui";

export default function First() {
  let count = $state(0);
  return (
    <Button variant="filled" onclick={() => { count++; }}>
      Clicked {count} times
    </Button>
  );
}
