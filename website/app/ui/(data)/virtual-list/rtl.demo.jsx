import { Text, VirtualList } from "@opentf/afw-ui";

const WORDS = "غادر الطرد مستودعنا هذا الصباح ومن المتوقع أن يصل إليك قبل نهاية الأسبوع".split(" ");
const MESSAGES = Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, text: WORDS.slice(0, 4 + ((i * 7) % 10)).join(" ") }));

export default function Rtl() {
  return (
    <VirtualList
      label="الرسائل"
      height="16rem"
      items={MESSAGES}
      itemKey="id"
      renderItem={(m) => (
        <div style={{ padding: "8px 12px", borderBlockEnd: "1px solid var(--afw-ui-line)" }}>
          <Text size="sm" weight="bold">الرسالة {m.id}</Text>
          <Text size="sm">{m.text}</Text>
        </div>
      )}
    />
  );
}
