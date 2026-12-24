import { Card, Code, PageHeader, Stack, Text } from "@opentf/afw-ui";
import Counter from "./Counter.tsx";

export const metadata = { title: "{{name}}" };

export default function Home() {
  return (
    <Stack gap="lg">
      <PageHeader title="{{name}}" description="An AFW app, built with the UI kit." />
      <Card>
        <Stack gap="md">
          <Text>Edit <Code>app/page.tsx</Code> and save: the page updates in place.</Text>
          <Counter start={0} />
        </Stack>
      </Card>
    </Stack>
  );
}
