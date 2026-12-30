import { Avatar } from "@opentf/afw-ui";

export default function Marks() {
  return (
    <>
      <Avatar name="Ada Lovelace" status="online" />
      <Avatar name="Lin Chen" status="away" />
      <Avatar name="Omar Haddad" status="busy" />
      <Avatar name="Mia Rossi" status="offline" />
      <Avatar name="Northwind" shape="square" tone="accent" badge="3" />
    </>
  );
}
