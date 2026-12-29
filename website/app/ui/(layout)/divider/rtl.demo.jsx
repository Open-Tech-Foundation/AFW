import { Button, Divider, Inline, Stack, Text } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Stack>
      <Text>الحساب</Text>
      <Divider />
      <Inline gap="sm">
        <Button variant="ghost">تراجع</Button>
        <Divider orientation="vertical" />
        <Button variant="ghost">مشاركة</Button>
      </Inline>
    </Stack>
  );
}
