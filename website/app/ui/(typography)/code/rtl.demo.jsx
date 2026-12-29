import { Code, CodeBlock, Kbd, Text } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Text>شغّل <Code>afw dev</Code> للبدء.</Text>
      <Text>اضغط <Kbd keys={["Ctrl", "K"]} /> للبحث، أو <Kbd>Esc</Kbd> للإغلاق.</Text>
      <CodeBlock dir="ltr" label="تثبيت الحزمة" language="bash">npm install @opentf/afw-ui</CodeBlock>
    </>
  );
}
