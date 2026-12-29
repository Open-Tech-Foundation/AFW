import { Text, TextLink } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Text>اطّلع على <TextLink href="/ui">كل المكونات</TextLink> أولًا.</Text>
      <Text>المصدر على <TextLink href="https://github.com/Open-Tech-Foundation" external newTabLabel="(يفتح في علامة تبويب جديدة)">GitHub</TextLink>.</Text>
    </>
  );
}
