import { CopyButton } from "@opentf/afw-ui";

export default function Labels() {
  return (
    <>
      <CopyButton text="npm install @opentf/afw-ui" label="Copy the command" showLabel variant="outline" />
      <CopyButton text={() => window.location.href} label="Copy this page's link" showLabel variant="soft" />
    </>
  );
}
