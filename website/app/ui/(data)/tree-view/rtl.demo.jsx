import { TreeView } from "@opentf/afw-ui";

const FILES = [
  {
    id: "docs",
    label: "المستندات",
    children: [
      { id: "reports", label: "التقارير", children: [{ id: "spring", label: "الربيع" }, { id: "autumn", label: "الخريف" }] },
      { id: "contract", label: "العقد" },
    ],
  },
  { id: "readme", label: "اقرأني" },
];

export default function Rtl() {
  let file = $state("contract");
  return (
    <TreeView label="الملفات" lines items={FILES} defaultExpanded={["docs", "reports"]} selected={file} onSelectedChange={(id) => { file = id; }} />
  );
}
