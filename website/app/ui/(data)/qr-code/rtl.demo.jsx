import { QRCode, Stack, TextLink } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Stack align="center">
      <QRCode value="https://afw.opentechf.org/ui" label="يفتح قائمة المكونات" size={128} />
      <TextLink href="/ui">كل المكونات</TextLink>
    </Stack>
  );
}
