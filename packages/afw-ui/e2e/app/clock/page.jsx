// The columns of TimePicker and DateTimePicker, a logo in a QR code, and sizes of Switch.
import { DateTimePicker, Field, QRCode, Switch, TimePicker } from "@opentf/afw-ui";

const Sun = () => <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="8" r="2.5" /><path d="M8 1.5v1M8 13.5v1M1.5 8h1M13.5 8h1" /></svg>;
const LOGO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" rx="2" fill="#0a62d0"/><circle cx="4" cy="4" r="2" fill="#fff"/></svg>')}`;

export default function ClockPage() {
  let alarm = $state("14:37");
  let shift = $state(null);
  let visit = $state("2026-12-23T10:05");
  onMount(() => (window.__afwReady = true));
  return (
    <main style="padding: 24px; display: grid; gap: 20px; grid-template-columns: minmax(0, 24rem)">
      <h1>Clock</h1>
      <output id="state">{`${alarm}|${shift}|${visit}`}</output>
      <form id="form" style="display: grid; gap: 20px">
        <Field label="Alarm"><TimePicker class="alarm" name="alarm" locale="en-US" value={alarm} onValueChange={(t) => (alarm = t)} /></Field>
        <Field label="Shift" description="Between 8 and 6."><TimePicker class="shift" locale="de" min="08:00" max="18:00" minuteStep={5} value={shift} onValueChange={(t) => (shift = t)} /></Field>
        <Field label="Lap"><TimePicker class="lap" locale="en-US" seconds defaultValue="09:41:07" /></Field>
        <Field label="Visit"><DateTimePicker class="visit" locale="en-US" dayStart="08:00" dayEnd="18:00" value={visit} onValueChange={(d) => (visit = d)} /></Field>
        <div dir="rtl"><Field label="الوقت"><TimePicker class="rtl" locale="ar-EG" defaultValue="16:20" /></Field></div>
      </form>
      <QRCode id="plain" value="https://example.com/t/4821" />
      <QRCode id="logo" value="https://example.com/t/4821" logo={LOGO} label="Your ticket" />
      <div id="switches" style="display: grid; gap: 12px">
        <Switch checked onIcon={<Sun />}>Plain</Switch>
        <Switch size="lg" checked onIcon={<Sun />}>Large</Switch>
        <Switch size="lg" checked onLabel="" offLabel="" onIcon={<Sun />}>No words</Switch>
        <Switch size="lg" onLabel="" offLabel="" onIcon={<Sun />} offIcon={<Sun />}>No words, off</Switch>
      </div>
    </main>
  );
}
