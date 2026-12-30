// The controls added with /more/.
import { Field, InputGroup, Listbox, MaskField, NumberField, PasswordField, Rating, Select, Switch, TextField, TimePicker } from "@opentf/afw-ui";

const TEAMS = ["Design", "Engineering", "Finance", { value: "legal", label: "Legal", disabled: true }, "Marketing", "Sales", "Support", "Travel", "Welfare", "Zoology"];
const Sun = () => <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="8" r="2.5" /><path d="M8 1.5v1M8 13.5v1M1.5 8h1M13.5 8h1" /></svg>;
const Moon = () => <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor"><path d="M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7z" /></svg>;

export default function FieldsPage() {
  let time = $state("09:15");
  let stars = $state(0);
  let half = $state(2.5);
  let phone = $state("");
  let typed = $state("");
  let team = $state("Finance");
  let teams = $state(["Sales", "Design"]);
  let light = $state(true);
  onMount(() => {
    window.setPhone = (v) => (phone = v);
    window.__afwReady = true;
  });
  return (
    <main style="padding: 24px; display: grid; gap: 20px; grid-template-columns: minmax(0, 24rem)">
      <h1>More fields</h1>
      <output id="state">{[time, stars, half, phone, typed, team, teams.join("+"), light].join("|")}</output>
      <form id="form" style="display: grid; gap: 20px">
        <Field label="Starts" description="Between 8 and 18."><TimePicker interval={30} id="time" name="time" min="08:00" max="18:00" isTimeDisabled={(t) => t === "12:00"} value={time} onValueChange={(t) => (time = t)} /></Field>
        <Field label="Your rating"><Rating name="stars" class="stars" value={stars} onValueChange={(n) => (stars = n)} /></Field>
        <Field label="With halves"><Rating class="half" step={0.5} size="lg" value={half} onValueChange={(n) => (half = n)} /></Field>
        <Field label="Phone" description="Ten digits."><MaskField class="phone" name="phone" mask="(999) 999-9999" type="tel" value={phone} onValueChange={(v, raw) => { phone = v; typed = raw; }} /></Field>
        <Field label="Plate"><MaskField class="plate" mask="aa-999" uppercase /></Field>
        <Field label="Team"><Listbox class="team" name="team" options={TEAMS} value={team} onValueChange={(v) => (team = v)} /></Field>
        <Listbox class="teams" label="Teams told" name="teams" multiple options={TEAMS} value={teams} onValueChange={(v) => (teams = v)} />
        <Field label="Mobile">
          <InputGroup class="mobile" start={<Select aria-label="Country code" name="country" value="44"><option value="1">US +1</option><option value="44">UK +44</option><option value="91">IN +91</option></Select>}>
            <TextField type="tel" name="mobile" autocomplete="tel-national" />
          </InputGroup>
        </Field>
      </form>
      <Rating readonly value={4.3} label="Average rating" />
      <Switch class="theme" checked={light} onCheckedChange={(v) => (light = v)} onIcon={<Sun />} offIcon={<Moon />}>Light</Switch>
      <Switch class="theme-off" onIcon={<Sun />} offIcon={<Moon />}>Light, off</Switch>
      <div id="rtl" dir="rtl" style="display: grid; gap: 20px">
        <Field label="الاسم" description="كما في جواز السفر"><TextField class="name" value="سارة" /></Field>
        <Field label="السعر"><InputGroup class="price" start="﷼"><TextField value="١٢٠" /></InputGroup></Field>
        <Field label="كلمة المرور"><PasswordField /></Field>
        <Field label="العدد"><NumberField value={3} /></Field>
        <Field label="الهاتف"><MaskField class="rtl-phone" mask="999-9999" value="5550123" /></Field>
        <Field label="الوقت"><TimePicker value="09:00" /></Field>
        <Field label="التقييم"><Rating class="rtl-stars" value={2} /></Field>
      </div>
      <TextField class="auto" aria-label="Any language" dir="auto" value="مرحبا" />
    </main>
  );
}
