import { Switch } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Icons() {
  let dark = $state(true);
  return (
    <Switch
      checked={dark}
      onCheckedChange={(on) => { dark = on; }}
      onIcon={<Icon d="M13 9.5A5.5 5.5 0 0 1 6.5 3 5.5 5.5 0 1 0 13 9.5Z" />}
      offIcon={<Icon d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 1.5v1M8 13.5v1M1.5 8h1M13.5 8h1" />}
    >
      Dark mode
    </Switch>
  );
}
