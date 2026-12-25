// Resizable panels, server-rendered at /panels: a row with a closable panel, and a stack inside it.
import { ResizablePanel, ResizablePanels, ResizeHandle } from "@opentf/afw-ui";

export default function PanelsPage() {
  let log = $state("");
  onMount(() => { window.__afwReady = true; });
  return (
    <main>
      <h1>Panels</h1>
      <ResizablePanels id="outer" style="block-size: 400px; max-inline-size: 1000px" onSizesChange={(s) => (log = s.map(Math.round).join())}>
        <ResizablePanel defaultSize={30} minSize="160px" collapsible label="Files" id="files"><button id="in-files">A file</button><p style="block-size: 900px">Files</p></ResizablePanel>
        <ResizeHandle id="h1" grip />
        <ResizablePanel minSize={30} id="middle">
          <ResizablePanels id="inner" direction="column">
            <ResizablePanel id="code">Code</ResizablePanel>
            <ResizeHandle id="h2" grip />
            <ResizablePanel defaultSize={30} maxSize={60} id="terminal">Terminal</ResizablePanel>
          </ResizablePanels>
        </ResizablePanel>
        <ResizeHandle id="h3" label="Resize the outline" />
        <ResizablePanel defaultSize={20} id="outline">Outline<p style="block-size: 600px">Long text</p></ResizablePanel>
      </ResizablePanels>
      <output id="log">{log}</output>
      <ResizablePanels style="block-size: 80px">
        <ResizablePanel defaultSize={0} collapsible label="Closed" id="closed"><button id="in-closed">Hidden</button></ResizablePanel>
        <ResizeHandle id="h4" />
        <ResizablePanel id="rest">Rest</ResizablePanel>
      </ResizablePanels>
    </main>
  );
}
