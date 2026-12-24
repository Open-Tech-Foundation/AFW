import { Text, TextLink } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <>
      <Text>See <TextLink href="/ui">all components</TextLink> first.</Text>
      <Text>The source is on <TextLink href="https://github.com/Open-Tech-Foundation" external>GitHub</TextLink>.</Text>
    </>
  );
}
