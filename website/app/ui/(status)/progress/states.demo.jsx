import { Progress } from "@opentf/afw-ui";

export default function States() {
  return (
    <>
      <Progress label="Files checked" value={3} max={8} valueText="3 of 8 files" tone="success" size="lg" />
      <Progress label="Preparing the export" />
      <Progress label="Syncing" value={70} hideLabel size="sm" />
    </>
  );
}
