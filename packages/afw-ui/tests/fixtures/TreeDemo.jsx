import { TreeView } from "../../components/TreeView.jsx";

const ITEMS = [{ id: "a", label: "Alpha", children: [{ id: "b", label: "Beta" }] }, { id: "c", label: "Gamma", hasChildren: true }];

export function Tree({ onSelectedChange, onExpandedChange, loadChildren }) {
  return <TreeView label="Things" items={ITEMS} onSelectedChange={onSelectedChange} onExpandedChange={onExpandedChange} loadChildren={loadChildren} />;
}
