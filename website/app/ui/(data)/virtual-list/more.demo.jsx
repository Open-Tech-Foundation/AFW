import { Text, VirtualList } from "@opentf/afw-ui";

const lines = (from) => Array.from({ length: 30 }, (_, i) => `Log line ${from + i + 1}`);

export default function More() {
  let items = $state(lines(0));
  let loading = $state(false);
  const load = () => {
    loading = true;
    setTimeout(() => { // stands in for a request
      items = [...items, ...lines(items.length)];
      loading = false;
    }, 700);
  };
  return (
    <VirtualList
      label="Log"
      height="12rem"
      items={items}
      loading={loading}
      onEndReached={load}
      renderItem={(line) => <div style={{ padding: "6px 12px" }}><Text size="sm">{line}</Text></div>}
    />
  );
}
