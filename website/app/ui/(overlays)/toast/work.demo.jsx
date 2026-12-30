import { Button, toast } from "@opentf/afw-ui";

const wait = (fails) => new Promise((done, fail) => setTimeout(fails ? fail : done, 1500)); // your request

export default function Work() {
  const save = (fails) =>
    toast
      .promise(wait(fails), { loading: "Saving…", success: "Saved", error: "Couldn't save. Check your connection.", duration: 4000 })
      .catch(() => {});
  return (
    <>
      <Button onclick={() => save(false)}>Save</Button>
      <Button onclick={() => save(true)}>Save and fail</Button>
    </>
  );
}
