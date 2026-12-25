import { Breadcrumbs, Button, Dialog, DialogTitle, DialogTrigger, DrawerContent, Popover, PopoverContent, PopoverTrigger, Tooltip } from "@opentf/afw-ui";

const TRAIL = ["Home", "Customers", "Northwind Traders", "Orders", "Order 1042"].map((label, i) => ({ label, href: `/extras/?at=${i}` }));

export default function ExtrasPage() {
  let items = $state(TRAIL);
  let refuse = $state(false);
  let state = $state("");
  let late = $state(false);
  onMount(() => {
    window.shorter = () => (items = TRAIL.slice(0, 3));
    window.whole = () => (items = TRAIL);
    window.addLate = () => (late = true);
    window.refuse = (on) => (refuse = on);
    const onCancel = (e) => refuse && e.preventDefault();
    document.addEventListener("cancel", onCancel, true);
    window.__afwReady = true;
    return () => document.removeEventListener("cancel", onCancel, true);
  });
  return (
    <main style="padding: 24px">
      <h1>Extras</h1>
      <Breadcrumbs id="trail" items={items} />
      <Breadcrumbs id="same" label="Same address" items={["Home", "Customers", "Northwind Traders", "Orders", "December 2026", "ORD-2041"].map((label) => ({ label, href: "/" }))} />
      <Breadcrumbs id="wraps" label="Wrapping" items={TRAIL} collapse={false} />
      <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-block: 220px">
        {["bottom-start", "bottom-end", "top", "right", "left"].map((side) => (
          <Popover key={side}>
            <PopoverTrigger data-pop={side}>{side}</PopoverTrigger>
            <PopoverContent arrow placement={side} class={`pop-${side}`} role="group" aria-label={side}><p>Anyone with the link can view it.</p></PopoverContent>
          </Popover>
        ))}
        <Tooltip arrow content="Copies the link"><Button id="hint">Copy</Button></Tooltip>
        {late ? <Tooltip arrow content="Rendered in the browser"><Button id="late">Late</Button></Tooltip> : null}
        {late ? <Popover><PopoverTrigger data-pop="late">Late too</PopoverTrigger><PopoverContent arrow class="pop-late" role="group" aria-label="Late"><p>Hello</p></PopoverContent></Popover> : null}
      </div>
      <Popover>
        <PopoverTrigger data-pop="tall">Tall</PopoverTrigger>
        <PopoverContent arrow class="pop-tall" role="group" aria-label="Tall">{Array.from({ length: 80 }, (_, i) => <p key={i}>Line {i + 1}</p>)}<Button>Done</Button></PopoverContent>
      </Popover>
      {["start", "end", "top", "bottom"].map((side) => (
        <Dialog key={side} onOpenChange={(open) => (state = `${side} ${open}`)}>
          <DialogTrigger data-open={side}>{side} drawer</DialogTrigger>
          <DrawerContent side={side} class={`d-${side}`}>
            <DialogTitle>Drawer</DialogTitle>
            <div class="wide" style="overflow-x: auto"><div style="inline-size: 900px; block-size: 60px; background: linear-gradient(90deg, teal, navy)"></div></div>
            {side === "bottom" ? Array.from({ length: 40 }, (_, i) => <p key={i} style="margin: 0">Line {i + 1}</p>) : <p style="margin: 0; block-size: 120px">Swipe me</p>}
          </DrawerContent>
        </Dialog>
      ))}
      <Dialog>
        <DialogTrigger data-open="fixed">Fixed drawer</DialogTrigger>
        <DrawerContent side="start" class="d-fixed" swipeToClose={false}><DialogTitle>Stays</DialogTitle><p style="block-size: 120px">No swipe</p></DrawerContent>
      </Dialog>
      <output id="state">{state}</output>
    </main>
  );
}
