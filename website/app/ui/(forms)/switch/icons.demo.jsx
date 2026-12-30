import { Card, Stack, Switch } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const MOON = "M13.5 9.6A6 6 0 0 1 6.4 2.5a6 6 0 1 0 7.1 7.1Z";
const SUN = "M8 5.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2ZM8 1v.6M8 14.4v.6M1 8h.6M14.4 8h.6M3 3l.5.5M12.5 12.5l.5.5M13 3l-.5.5M3.5 12.5 3 13";
const BELL = "M3.5 11.5V7a4.5 4.5 0 0 1 9 0v4.5M2 11.5h12M7 14.5h2";
const LOCK = "M3.5 7.5h9v6h-9zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5";
const CHECK = "m3 8.5 3.5 3.5L13 4.5";
const CROSS = "M4 4l8 8M12 4l-8 8";

export default function Icons() {
  let dark = $state(true);
  let alerts = $state(true);
  let locked = $state(false);
  let open = $state(true);
  return (
    <Card>
      <Stack gap="md">
        <Switch size="lg" onLabel="" offLabel="" checked={dark} onCheckedChange={(on) => { dark = on; }} onIcon={<Icon d={MOON} />} offIcon={<Icon d={SUN} />}>Dark mode</Switch>
        <Switch size="lg" onLabel="" offLabel="" checked={alerts} onCheckedChange={(on) => { alerts = on; }} onIcon={<Icon d={BELL} />} offIcon={<Icon d={CROSS} />}>Notifications</Switch>
        <Switch size="lg" onLabel="" offLabel="" checked={locked} onCheckedChange={(on) => { locked = on; }} onIcon={<Icon d={LOCK} />} offIcon={<Icon d={CROSS} />}>Ask for a PIN</Switch>
        <Switch size="lg" onLabel="" offLabel="" checked={open} onCheckedChange={(on) => { open = on; }} onIcon={<Icon d={CHECK} />} offIcon={<Icon d={CROSS} />}>Open for bookings</Switch>
      </Stack>
    </Card>
  );
}
