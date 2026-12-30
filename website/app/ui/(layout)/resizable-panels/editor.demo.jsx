import { Listbox, ResizablePanel, ResizablePanels, ResizeHandle } from "@opentf/afw-ui";

const FILES = {
  "page.jsx": `import { greet } from "./greet.js";

export default function Page() {
  return <h1>{greet("Asha")}</h1>;
}`,
  "greet.js": `export function greet(name) {
  return \`Hello, \${name}!\`;
}`,
  "style.css": `h1 {
  font-size: 2rem;
  text-wrap: balance;
}`,
};

const code = { margin: 0, padding: "12px", font: "0.8125rem/1.6 ui-monospace, monospace" };

export default function Editor() {
  let file = $state("page.jsx");
  return (
    <ResizablePanels style={{ blockSize: "24rem" }}>
      <ResizablePanel defaultSize={28} minSize="7.5rem" collapsible label="Files">
        <Listbox label="Files" options={Object.keys(FILES)} value={file} onValueChange={(v) => { file = v; }} style={{ border: 0 }} />
      </ResizablePanel>
      <ResizeHandle grip />
      <ResizablePanel minSize={35}>
        <ResizablePanels direction="column">
          <ResizablePanel minSize="5rem" label="Editor">
            <pre style={code}>{FILES[file]}</pre>
          </ResizablePanel>
          <ResizeHandle grip />
          <ResizablePanel defaultSize={35} minSize="4rem" collapsible label="Terminal" style={{ background: "var(--afw-ui-canvas)" }}>
            <pre style={code}>{"$ esdev start\nready on http://localhost:3000\n$ "}</pre>
          </ResizablePanel>
        </ResizablePanels>
      </ResizablePanel>
    </ResizablePanels>
  );
}
