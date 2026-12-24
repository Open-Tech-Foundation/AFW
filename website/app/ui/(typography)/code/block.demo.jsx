import { CodeBlock } from "@opentf/afw-ui";

export default function Block() {
  return <CodeBlock label="Install" language="sh">{"pnpm add @opentf/afw-ui\npnpm add @opentf/afw-ui-theme"}</CodeBlock>;
}
