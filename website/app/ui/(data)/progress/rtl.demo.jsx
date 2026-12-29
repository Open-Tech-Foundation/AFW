import { Button, Inline, Progress } from "@opentf/afw-ui";

export default function Rtl() {
  let done = $state(35);
  return (
    <>
      <Progress label="جارٍ رفع التقرير" value={done} />
      <Inline>
        <Button size="sm" onclick={() => { done = Math.max(0, done - 15); }}>أقل</Button>
        <Button size="sm" onclick={() => { done = Math.min(100, done + 15); }}>أكثر</Button>
      </Inline>
    </>
  );
}
