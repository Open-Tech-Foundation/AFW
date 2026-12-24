import { Button, DataTable, EmptyState, Inline, Stack } from "@opentf/afw-ui";

const COLUMNS = [
  { key: "name", label: "Name" },
  { key: "role", label: "Role" },
];
const PEOPLE = [
  { id: 1, name: "Ada Lovelace", role: "Editor" },
  { id: 2, name: "Alan Turing", role: "Viewer" },
  { id: 3, name: "Grace Hopper", role: "Admin" },
];

export default function States() {
  let state = $state("loading");
  return (
    <Stack>
      <Inline>
        {["rows", "loading", "empty", "error"].map((name) => (
          <Button key={name} size="sm" onclick={() => { state = name; }}>{name}</Button>
        ))}
      </Inline>
      <DataTable
        caption="People"
        rows={state === "rows" ? PEOPLE : []}
        columns={COLUMNS}
        loading={state === "loading"}
        loadingRows={3}
        error={state === "error" ? "Couldn't load people." : null}
        onRetry={() => { state = "rows"; }}
        empty={<EmptyState title="No people yet" description="Invite someone to see them here." />}
      />
    </Stack>
  );
}
