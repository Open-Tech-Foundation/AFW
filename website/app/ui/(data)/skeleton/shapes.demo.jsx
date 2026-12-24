import { Skeleton } from "@opentf/afw-ui";

export default function Shapes() {
  return (
    <>
      <Skeleton lines={3} />
      <Skeleton shape="circle" />
      <Skeleton shape="block" height="5rem" />
    </>
  );
}
