import { Button, clearToasts, toast } from "@opentf/afw-ui";

export default function Tones() {
  return (
    <>
      <Button onclick={() => { toast("A new version is ready", { tone: "info" }); }}>Info</Button>
      <Button onclick={() => { toast("Storage is almost full", { tone: "warning" }); }}>Warning</Button>
      <Button onclick={() => { toast("The connection was lost", { tone: "danger", title: "report.pdf" }); }}>Danger</Button>
      <Button variant="ghost" onclick={() => { clearToasts(); }}>Clear all</Button>
    </>
  );
}
