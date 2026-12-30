import { MenuItem, SplitButton } from "@opentf/afw-ui";

export default function States() {
  return (
    <>
      <SplitButton menuLabel="More ways to send" menu={<MenuItem>Send later</MenuItem>}>Send</SplitButton>
      <SplitButton variant="soft" tone="success" menuLabel="More ways to approve" menu={<MenuItem>Approve and merge</MenuItem>}>Approve</SplitButton>
      <SplitButton loading menuLabel="More ways to publish" menu={<MenuItem>Schedule</MenuItem>}>Publishing</SplitButton>
      <SplitButton disabled menuLabel="More ways to export" menu={<MenuItem>Export all</MenuItem>}>Export</SplitButton>
    </>
  );
}
