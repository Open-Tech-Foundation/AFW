import { AvatarGroup } from "@opentf/afw-ui";

const TEAM = ["Ada Lovelace", "Lin Chen", "Omar Haddad", "Mia Rossi", "Jo Park", "Sam Reed"].map((name) => ({ name }));

export default function Basic() {
  return (
    <>
      <AvatarGroup label="Team" items={TEAM} />
      <AvatarGroup label="Watching" items={TEAM.slice(0, 3)} total={48} size="sm" />
      <AvatarGroup label="On call" items={[{ name: "Lin Chen", status: "online" }, { name: "Jo Park", status: "away" }]} size="lg" />
    </>
  );
}
