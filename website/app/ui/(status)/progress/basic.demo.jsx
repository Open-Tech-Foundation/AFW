import { Button, Inline, Progress } from "@opentf/afw-ui";

export default function Basic() {
  let done = $state(35);
  return (
    <>
      <Progress label="Uploading report.pdf" value={done} />
      <Inline>
        <Button size="sm" onclick={() => { done = Math.max(0, done - 15); }}>Less</Button>
        <Button size="sm" onclick={() => { done = Math.min(100, done + 15); }}>More</Button>
      </Inline>
    </>
  );
}
