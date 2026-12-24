import { Button, toast } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Button onclick={() => { toast("Project saved", { tone: "success", duration: 4000 }); }}>
      Save project
    </Button>
  );
}
