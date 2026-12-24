import { Button } from "@opentf/afw-ui";

export default function Loading() {
  let saving = $state(false);
  const save = () => {
    saving = true;
    setTimeout(() => (saving = false), 2500);
  };
  return (
    <Button variant="filled" loading={saving} onclick={save}>
      {saving ? "Saving…" : "Save changes"}
    </Button>
  );
}
