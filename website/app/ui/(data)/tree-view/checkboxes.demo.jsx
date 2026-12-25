import { Text, TreeView } from "@opentf/afw-ui";

const PERMISSIONS = [
  { id: "billing", label: "Billing", children: [{ id: "view", label: "See invoices" }, { id: "refund", label: "Give refunds" }] },
  { id: "team", label: "Team", children: [{ id: "invite", label: "Invite people" }, { id: "remove", label: "Remove people" }] },
];

export default function Checkboxes() {
  let allowed = $state(["view"]);
  return (
    <>
      <TreeView label="Permissions" multiple items={PERMISSIONS} defaultExpanded={["billing", "team"]} selected={allowed} onSelectedChange={(ids) => { allowed = ids; }} />
      <Text tone="muted">{allowed.length} of 4 allowed</Text>
    </>
  );
}
