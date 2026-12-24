import { Button, Inline, Text } from "@opentf/afw-ui";

export default function Counter({ start = 0 }: { start?: number }) {
  let count = $state(start);
  const doubled = $derived(count * 2);

  return (
    <Inline gap="sm">
      <Button variant="filled" onclick={() => count++}>Count: {count}</Button>
      <Text>Doubled: {doubled}</Text>
    </Inline>
  );
}
