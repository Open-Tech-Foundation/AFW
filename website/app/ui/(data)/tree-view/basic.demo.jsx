import { TreeView } from "@opentf/afw-ui";

const FILES = [
  {
    id: "src",
    label: "src",
    children: [
      { id: "pages", label: "pages", children: [{ id: "home", label: "home.jsx" }, { id: "about", label: "about.jsx" }] },
      { id: "app", label: "app.jsx" },
    ],
  },
  { id: "readme", label: "README.md" },
];

export default function Basic() {
  let file = $state("app");
  return <TreeView label="Files" items={FILES} defaultExpanded={["src"]} selected={file} onSelectedChange={(id) => { file = id; }} />;
}
