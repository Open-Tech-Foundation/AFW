import { CopyButton } from "@opentf/afw-ui";

export default function Rtl() {
  return <CopyButton text="https://example.com" label="انسخ الرابط" copiedLabel="تم النسخ" failedLabel="تعذر النسخ" showLabel variant="outline" />;
}
