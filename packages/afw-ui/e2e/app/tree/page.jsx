import { reactive } from "@opentf/afw";
import { TreeView, updateTreeItem } from "@opentf/afw-ui";

const store = reactive({ items: [{ id: "a", label: "a", children: [{ id: "b", label: "b" }] }] });
const ALLOWED = [
  { id: "billing", label: "Billing", children: [{ id: "see", label: "See invoices" }, { id: "refund", label: "Give refunds" }, { id: "plan", label: "Change the plan", disabled: true }] },
  { id: "team", label: "Team", children: [{ id: "invite", label: "Invite people" }] },
];

export default function TreePage() {
  let files = $state([
    { id: "src", label: "src", children: [{ id: "ui", label: "ui", children: [{ id: "tree", label: "TreeView.jsx" }, { id: "menu", label: "Menu.jsx" }] }, { id: "app", label: "app.jsx" }] },
    { id: "remote", label: "remote", hasChildren: true },
    { id: "readme", label: "README.md" },
  ]);
  let file = $state("app");
  let open = $state(["src"]);
  let allowed = $state(["see"]);
  const load = async (item) => {
    window.__loads = (window.__loads ?? 0) + 1;
    await new Promise((r) => setTimeout(r, 250));
    if (window.__loads === 1) throw new Error("offline");
    files = updateTreeItem(files, item.id, { children: [{ id: "far", label: "far.txt" }] });
  };
  const draw = (item) => {
    if (typeof window !== "undefined") window.__draws = (window.__draws ?? 0) + 1;
    return <span>{item.label}</span>;
  };
  onMount(() => {
    window.rename = () => (files = updateTreeItem(files, "tree", { label: "Tree.jsx" }));
    window.add = () => (files = updateTreeItem(files, "ui", (x) => ({ children: [...x.children, { id: "tabs", label: "Tabs.jsx" }] })));
    window.removeLeaf = () => (files = updateTreeItem(files, "tree", null));
    window.removeRest = () => (files = updateTreeItem(files, "ui", { children: [] }));
    window.unselect = () => (file = null);
    window.closeAll = () => (open = []);
    window.mutate = () => {
      store.items[0].children[0].label = "b2";
      store.items[0].children.push({ id: "c", label: "c" });
    };
    window.__afwReady = true;
  });
  return (
    <main style="padding: 24px; display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr)">
      <h1>Trees</h1>
      <button type="button" id="first">First</button>
      <TreeView id="files" label="Files" items={files} selected={file} onSelectedChange={(id) => (file = id)} expanded={open} onExpandedChange={(ids) => (open = ids)} loadChildren={load} renderItem={draw} />
      <button type="button" id="last">Last</button>
      <TreeView id="boxes" label="Permissions" multiple items={ALLOWED} selected={allowed} onSelectedChange={(ids) => (allowed = ids)} defaultExpanded={["billing"]} />
      <TreeView id="store" label="Store" items={store.items} defaultExpanded={["a"]} />
      <output id="state">{`${file}|${open.join()}|${allowed.join()}`}</output>
    </main>
  );
}
