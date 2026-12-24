import { Button, confirm, Inline } from "@opentf/afw-ui";

export default function Slow() {
  let answer = $state("Not asked yet");
  let tries = 0;

  // Stands in for your server. The first try fails.
  const publish = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    if (tries++ === 0) throw new Error("The server didn't answer. Nothing was published.");
  };

  const ask = async () => {
    const ok = await confirm({ title: "Publish this post?", confirmLabel: "Publish", onConfirm: publish });
    answer = ok ? "Published" : "Not published";
  };
  return (
    <Inline>
      <Button variant="filled" tone="accent" onclick={ask}>Publish</Button>
      <span>{answer}</span>
    </Inline>
  );
}
