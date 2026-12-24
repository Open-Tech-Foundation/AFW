import { Button, confirm, Inline } from "@opentf/afw-ui";

export default function Basic() {
  let answer = $state("Not asked yet");
  const ask = async () => {
    const ok = await confirm({
      title: "Delete this project?",
      description: "Its pages and history are removed.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    answer = ok ? "Deleted" : "Kept";
  };
  return (
    <Inline>
      <Button tone="danger" onclick={ask}>Delete project</Button>
      <span>{answer}</span>
    </Inline>
  );
}
