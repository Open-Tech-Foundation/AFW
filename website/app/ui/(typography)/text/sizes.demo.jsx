import { Heading, Stack } from "@opentf/afw-ui";

export default function Sizes() {
  return (
    <Stack gap="sm">
      {["display", "3xl", "2xl", "xl", "lg", "md", "sm", "xs"].map((size) => <Heading key={size} level={3} size={size}>Heading, {size}</Heading>)}
    </Stack>
  );
}
