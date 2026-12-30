import { QRCode, Stack, TextLink } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Stack align="center">
      <QRCode value="https://afw.opentechf.org/ui" label="Opens the list of components" />
      <TextLink href="/ui">afw.opentechf.org/ui</TextLink>
    </Stack>
  );
}
