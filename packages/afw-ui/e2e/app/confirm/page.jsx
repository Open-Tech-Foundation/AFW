import { Button, Confirmer, Divider, Menu, MenuContent, MenuItem, MenuTrigger, confirm } from "@opentf/afw-ui";

export default function ConfirmPage() {
  let answers = $state([]);
  let tries = 0;
  const ask = async (options) => {
    const answer = await confirm(options);
    answers = [...answers, answer];
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const remove = async () => {
    await wait(400);
    if (++tries === 1) throw new Error("The server is not answering, so nothing was deleted. Check your connection.");
  };
  onMount(() => (window.__afwReady = true));
  return (
    <main style="padding: 24px; display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr)">
      <h1>Confirm</h1>
      <div id="bar" style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
        <Button id="danger" onclick={() => { ask({ title: "Delete this project?", description: "Its pages and history are removed.", confirmLabel: "Delete", tone: "danger" }); }}>Delete</Button>
        <Button id="plain" onclick={() => { ask({ title: "Publish now?", confirmLabel: "Publish" }); }}>Publish</Button>
        <Divider orientation="vertical" />
        <Button id="slow" onclick={() => { ask({ title: "Delete this project?", description: "Its pages and history are removed.", confirmLabel: "Delete", tone: "danger", onConfirm: remove }); }}>Slow delete</Button>
        <Button id="two" onclick={() => { ask("First?"); ask("Second?"); }}>Ask twice</Button>
        <Menu>
          <MenuTrigger>Actions</MenuTrigger>
          <MenuContent>
            <MenuItem>Rename</MenuItem>
            <MenuItem onSelect={() => { ask({ title: "Archive it?", confirmLabel: "Archive" }); }}>Archive</MenuItem>
          </MenuContent>
        </Menu>
      </div>
      <output id="answers">{answers.join()}</output>
      <Confirmer />
    </main>
  );
}
