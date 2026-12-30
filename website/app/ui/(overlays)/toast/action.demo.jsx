import { Button, toast } from "@opentf/afw-ui";

export default function Action() {
  let messages = $state(12);
  const remove = () => {
    messages--;
    toast("Message deleted", { duration: 8000, action: { label: "Undo", onSelect: () => { messages++; } } });
  };
  return (
    <>
      <span>{messages} messages</span>
      <Button onclick={remove}>Delete one</Button>
    </>
  );
}
