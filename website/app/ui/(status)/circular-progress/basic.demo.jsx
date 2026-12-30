import { CircularProgress } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <>
      <CircularProgress label="Uploading" value={64} showValue />
      <CircularProgress label="Storage used" value={92} tone="warning" size="lg" showValue />
      <CircularProgress label="Connecting" />
    </>
  );
}
