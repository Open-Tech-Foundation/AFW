import { TreeView, updateTreeItem } from "@opentf/afw-ui";

// Stands in for a request to your server.
const fetchFolder = () => new Promise((done) => setTimeout(() => done([{ id: "a", label: "march.pdf" }, { id: "b", label: "april.pdf" }]), 900));

export default function Loading() {
  let items = $state([{ id: "invoices", label: "Invoices", hasChildren: true }, { id: "notes", label: "notes.md" }]);
  const load = async (folder) => {
    const children = await fetchFolder(folder.id);
    items = updateTreeItem(items, folder.id, { children });
  };
  return <TreeView label="Documents" items={items} loadChildren={load} />;
}
