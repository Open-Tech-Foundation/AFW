import { Button, Inline, Stack, Text, VirtualList } from "@opentf/afw-ui";

const WORDS = "The parcel left our warehouse this morning and should reach you before the end of the week".split(" ");
const MESSAGES = Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, text: WORDS.slice(0, 5 + ((i * 7) % 13)).join(" ") }));

export default function Basic() {
  let index = $state(null);
  return (
    <Stack gap="sm">
      <Inline><Button size="sm" onclick={() => { index = index === 2499 ? 0 : 2499; }}>{index === 2499 ? "Back to the first" : "Go to message 2,500"}</Button></Inline>
      <VirtualList
        label="Messages"
        height="16rem"
        items={MESSAGES}
        itemKey="id"
        showIndex={index}
        renderItem={(m) => (
          <div style={{ padding: "8px 12px", borderBlockEnd: "1px solid var(--afw-ui-line)" }}>
            <Text size="sm" weight="bold">Message {m.id}</Text>
            <Text size="sm">{m.text}</Text>
          </div>
        )}
      />
    </Stack>
  );
}
