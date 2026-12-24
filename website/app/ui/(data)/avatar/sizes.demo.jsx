import { Avatar } from "@opentf/afw-ui";

export default function Sizes() {
  return (
    <>
      {["xs", "sm", "md", "lg", "xl"].map((size) => <Avatar key={size} size={size} name="Grace Hopper" tone="accent" />)}
      <Avatar size="xl" shape="square" name="Northwind Traders" tone="info" />
    </>
  );
}
