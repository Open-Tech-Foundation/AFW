import { Code, Kbd, Text } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <>
      <Text>Run <Code>afw dev</Code> to start.</Text>
      <Text>Press <Kbd keys={["Ctrl", "K"]} /> to search, or <Kbd>Esc</Kbd> to close.</Text>
    </>
  );
}
