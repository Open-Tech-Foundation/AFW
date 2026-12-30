import { QRCode, Stack, TextLink } from "@opentf/afw-ui";

export default function Logo() {
  return (
    <Stack align="center">
      <QRCode value="https://afw.opentechf.org" logo="/logo.png" label="Opens the AFW website" size={200} />
      <TextLink href="/">afw.opentechf.org</TextLink>
    </Stack>
  );
}
