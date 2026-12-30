import { Button, Card, Inline, Skeleton } from "@opentf/afw-ui";

export default function Basic() {
  let loaded = $state(false);
  return (
    <>
      <Card>
        {loaded ? <p>Ada Lovelace wrote the first program, in 1843.</p> : <Skeleton lines={2} />}
      </Card>
      <Inline><Button size="sm" onclick={() => { loaded = !loaded; }}>{loaded ? "Load again" : "Finish loading"}</Button></Inline>
    </>
  );
}
