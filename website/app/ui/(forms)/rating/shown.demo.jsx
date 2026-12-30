import { Inline, Rating, Text } from "@opentf/afw-ui";

const Heart = () => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M8 14 2.4 8.3a3.6 3.6 0 0 1 5.1-5l.5.5.5-.5a3.6 3.6 0 0 1 5.1 5L8 14Z" /></svg>
);

export default function Shown() {
  return (
    <>
      <Inline gap="sm"><Rating readonly value={4.3} label="Average rating" /><Text tone="muted">4.3 from 218 reviews</Text></Inline>
      <Rating readonly value={3} size="lg" label="Comfort" icon={() => <Heart />} />
    </>
  );
}
