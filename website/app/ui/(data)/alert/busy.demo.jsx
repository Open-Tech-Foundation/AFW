import { Alert } from "@opentf/afw-ui";

export default function Busy() {
  return <Alert loading title="Importing your contacts">This can take a minute. You can leave this page.</Alert>;
}
