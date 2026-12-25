import { Avatar, Chip } from "@opentf/afw-ui";

export default function Looks() {
  return (
    <>
      <Chip>Soft</Chip>
      <Chip variant="filled" tone="accent">Filled</Chip>
      <Chip variant="outline" tone="success">Outline</Chip>
      <Chip size="sm">Small</Chip>
      <Chip start={<Avatar name="Ada Lovelace" size="xs" />}>Ada Lovelace</Chip>
    </>
  );
}
