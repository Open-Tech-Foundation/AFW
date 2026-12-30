import { ResizablePanel, ResizablePanels, ResizeHandle } from "@opentf/afw-ui";

export default function Stacked() {
  return (
    <ResizablePanels direction="column" style={{ blockSize: "16rem" }}>
      <ResizablePanel label="Editor" style={{ padding: "12px" }}>Editor</ResizablePanel>
      <ResizeHandle />
      <ResizablePanel defaultSize={35} style={{ padding: "12px" }}>Terminal</ResizablePanel>
    </ResizablePanels>
  );
}
