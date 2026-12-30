import { TreeView } from "@opentf/afw-ui";

const FILES = [
  { id: "app", label: "app", children: [
    { id: "ui", label: "ui", children: [{ id: "button", label: "button.jsx" }, { id: "dialog", label: "dialog.jsx" }] },
    { id: "layout", label: "layout.jsx" },
  ] },
  { id: "package", label: "package.json" },
];

export default function Lines() {
  return <TreeView label="Project" lines items={FILES} defaultExpanded={["app", "ui"]} defaultSelected="dialog" />;
}
