import { Text } from "@opentf/afw-ui";

const NOTE = "The delivery was left at the front desk because nobody answered the door. Please pick it up before Friday, or call us to have it sent again.";

export default function Long() {
  return (
    <>
      <Text truncate>{NOTE}</Text>
      <Text lines={2}>{NOTE}</Text>
    </>
  );
}
