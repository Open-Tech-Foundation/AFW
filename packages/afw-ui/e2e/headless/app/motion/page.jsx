import {
  Accordion, AccordionItem, Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger,
  Menu, MenuContent, MenuItem, MenuTrigger, toast, Toaster,
} from "@opentf/afw-ui";
import * as motion from "./classes.js";

export const metadata = { title: "Motion" };

export default function Motion() {
  onMount(() => (window.__afwMotionReady = true));
  return (
    <main class="grid max-w-md gap-6 p-6">
      <h1 class="text-2xl font-bold">Motion</h1>
      <Menu>
        <MenuTrigger class="border px-3 py-1">Menu</MenuTrigger>
        <MenuContent classes={{ popup: `border bg-white ${motion.popup}` }}><MenuItem class="px-3 py-1">New</MenuItem></MenuContent>
      </Menu>
      <Dialog>
        <DialogTrigger class="border px-3 py-1">Dialog</DialogTrigger>
        <DialogContent class={`border bg-white p-6 ${motion.popup} ${motion.backdrop}`}><DialogTitle>Sure?</DialogTitle><DialogClose class="border px-3">Close</DialogClose></DialogContent>
      </Dialog>
      <Accordion id="faq" type="single">
        <AccordionItem class={motion.accordion} summary="Shipping"><p class="py-3">Two days.<br />By boat.</p></AccordionItem>
        <AccordionItem class={motion.accordion} summary="Returns"><p class="py-3">Thirty days.<br />No questions.</p></AccordionItem>
      </Accordion>
      <Collapsible id="fold">
        <CollapsibleTrigger class="border px-3 py-1">More</CollapsibleTrigger>
        <CollapsibleContent class={motion.collapsible}><p class="py-3">One line.<br />And another.</p></CollapsibleContent>
      </Collapsible>
      <Button id="say" class="border px-3 py-1" onclick={() => { toast("Saved"); }}>Toast</Button>
      <Toaster classes={{ toast: `border bg-white p-4 ${motion.toast}` }} />
    </main>
  );
}
