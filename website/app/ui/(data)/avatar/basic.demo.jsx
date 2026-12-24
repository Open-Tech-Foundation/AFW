import { Avatar } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <>
      <Avatar name="Open Tech Foundation" src="/img/otf-logo.svg" shape="square" />
      <Avatar name="Ada Lovelace" />
      <Avatar name="Alan Turing" src="/no-such-picture.jpg" tone="success" />
    </>
  );
}
