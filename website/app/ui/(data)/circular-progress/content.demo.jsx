import { CircularProgress } from "@opentf/afw-ui";

export default function Content() {
  let done = $state(3);
  return (
    <CircularProgress label="Lessons" value={done} max={5} valueText={`${done} of 5`} size="xl" tone="success">
      <strong>{done}/5</strong>
    </CircularProgress>
  );
}
