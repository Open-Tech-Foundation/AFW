import { ResizablePanel, ResizablePanels, ResizeHandle } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <ResizablePanels style="block-size: 14rem">
      <ResizablePanel defaultSize={30} minSize="6rem" collapsible label="Inbox" style="padding: 12px">Inbox</ResizablePanel>
      <ResizeHandle grip />
      <ResizablePanel minSize={30} style="padding: 12px">Message</ResizablePanel>
    </ResizablePanels>
  );
}
