import { Heading, Stack, Text } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Stack gap="sm">
      <Heading level={3} size="2xl">الفوترة</Heading>
      <Text tone="muted">تُرسل الفواتير في أول كل شهر.</Text>
      <Text weight="semibold">الفاتورة التالية: 29 ر.س</Text>
    </Stack>
  );
}
