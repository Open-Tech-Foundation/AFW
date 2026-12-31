import { createForm } from "@opentf/afw-form";
import {
  Alert, Button, Checkbox, CheckboxGroup, DatePicker, DescriptionList, Field, InputGroup, NumberField, Radio, RadioGroup, Select, Stepper,
  Tab, TabList, TabPanel, Tabs, TextField, ToggleGroup, ToggleItem,
} from "@opentf/afw-ui";
import PackageDemo, { StatePanel } from "../../components/PackageDemo.jsx";

// A flight booking in five steps: one form shared by all of them, and its state below.

const AIRPORTS = [
  { code: "BLR", city: "Bengaluru" },
  { code: "DXB", city: "Dubai" },
  { code: "SIN", city: "Singapore" },
  { code: "LHR", city: "London" },
  { code: "JFK", city: "New York" },
];
const FLIGHTS = [
  { id: "6E1407", airline: "IndiGo", dep: "08:15", arr: "11:40", dur: "3h 25m", stops: "Non-stop", price: 218 },
  { id: "EK565", airline: "Emirates", dep: "13:50", arr: "17:05", dur: "3h 15m", stops: "Non-stop", price: 295 },
  { id: "AI934", airline: "Air India", dep: "21:30", arr: "01:20", dur: "3h 50m", stops: "1 stop", price: 189 },
];
const CARDS = [
  { id: "visa", brand: "Visa", last4: "4242", exp: "08/29" },
  { id: "mc", brand: "Mastercard", last4: "5588", exp: "02/30" },
];
const EXTRAS = [
  { key: "baggage", label: "Extra baggage", price: 18 },
  { key: "meal", label: "Hot meal", price: 9 },
  { key: "insurance", label: "Travel insurance", price: 13 },
];
const STEPS = ["Search", "Flight", "Travelers", "Payment", "Review"];

const usd = (n) => "$" + n.toLocaleString("en-US");

export default function FlightDemo() {
  let step = $state(0);
  let promoState = $state("");
  let triedNext = $state(false);

  const form = createForm({
    mode: "onBlur",
    initialValues: {
      tripType: "round",
      from: "BLR",
      to: "DXB",
      depart: "",
      ret: "",
      passengers: 1,
      cabin: "economy",
      flightId: "",
      travelers: [{ firstName: "", lastName: "" }],
      extras: { baggage: false, meal: false, insurance: false },
      cardId: "",
      promo: "",
      agree: false,
    },
    validate: (v) => {
      const e = {};
      const t = v.travelers.map((p) => {
        const o = {};
        if (!p.firstName.trim()) o.firstName = "Enter a name";
        if (!p.lastName.trim()) o.lastName = "Enter a name";
        return o;
      });
      if (t.some((o) => o.firstName || o.lastName)) e.travelers = t;
      return e;
    },
  });

  const setPax = (n) => {
    n = Math.max(1, Math.min(4, n));
    form.values.passengers = n;
    const t = form.values.travelers;
    while (t.length < n) t.push({ firstName: "", lastName: "" });
    while (t.length > n) t.pop();
  };

  const flight = () => FLIGHTS.find((f) => f.id === form.values.flightId);
  const discount = () => (promoState === "ok" ? 0.1 : 0);
  const fare = () => {
    const f = flight();
    if (!f) return 0;
    const cabinUp = form.values.cabin === "business" ? 140 : 0;
    let total = (f.price + cabinUp) * form.values.passengers;
    for (const x of EXTRAS) if (form.values.extras[x.key]) total += x.price * form.values.passengers;
    return Math.round(total * (1 - discount()));
  };

  const applyPromo = () => {
    promoState = "checking";
    setTimeout(() => (promoState = form.values.promo === "FLY10" ? "ok" : "bad"), 700);
  };

  const stepOk = (s) => {
    const v = form.values;
    if (s === 0) return v.from && v.to && v.from !== v.to && v.depart && (v.tripType !== "round" || v.ret);
    if (s === 1) return !!v.flightId;
    if (s === 2) {
      const n = v.travelers.length;
      for (let i = 0; i < n; i++) if (!v.travelers[i].firstName || !v.travelers[i].lastName) return false;
      return true;
    }
    if (s === 3) return v.cardId && v.agree;
    return true;
  };

  const next = () => {
    if (!stepOk(step)) {
      triedNext = true; // reveal the missing-field messages instead of blocking
      return;
    }
    triedNext = false;
    step = Math.min(STEPS.length - 1, step + 1);
  };
  const back = () => {
    triedNext = false;
    step = Math.max(0, step - 1);
  };

  const onSubmit = async (values) => {
    await new Promise((r) => setTimeout(r, 1400));
    console.log("Booking confirmed:", values);
  };

  // Start over: clears the form (and isSubmitted) and returns to step one.
  const resetBooking = () => {
    form.reset();
    step = 0;
    promoState = "";
    triedNext = false;
  };

  const missing = (path, message) => (triedNext && !path ? message : null);
  const chosenExtras = () => EXTRAS.filter((x) => form.values.extras[x.key]).map((x) => x.key);
  const setExtras = (keys) => {
    for (const x of EXTRAS) form.values.extras[x.key] = keys.includes(x.key);
  };

  return (
    <PackageDemo>
      <div class="pkg-flight">
        <Stepper label="Booking" step={form.isSubmitted ? STEPS.length + 1 : step + 1} steps={STEPS.map((label) => ({ label }))} />

        <div class="pkg-flight-step">
          {step === 0 && (
            <div class="pkg-form">
              <ToggleGroup label="Trip" value={form.values.tripType} onValueChange={(v) => { form.values.tripType = v; }}>
                <ToggleItem value="round">Round trip</ToggleItem>
                <ToggleItem value="oneway">One way</ToggleItem>
              </ToggleGroup>
              <div class="pkg-pair">
                <Field label="From">
                  <Select {...form.register("from")}>{AIRPORTS.map((a) => <option value={a.code}>{a.city} ({a.code})</option>)}</Select>
                </Field>
                <Field label="To" error={form.values.from === form.values.to ? "Choose a different city" : null}>
                  <Select {...form.register("to")}>{AIRPORTS.map((a) => <option value={a.code}>{a.city} ({a.code})</option>)}</Select>
                </Field>
                <Field label="Departure" error={missing(form.values.depart, "Choose a date")}>
                  <DatePicker value={form.values.depart || null} onValueChange={(v) => { form.values.depart = v ?? ""; }} />
                </Field>
                {form.values.tripType === "round" && (
                  <Field label="Return" error={missing(form.values.ret, "Choose a date")}>
                    <DatePicker min={form.values.depart || undefined} value={form.values.ret || null} onValueChange={(v) => { form.values.ret = v ?? ""; }} />
                  </Field>
                )}
                <Field label="Passengers"><NumberField min={1} max={4} value={form.values.passengers} onValueChange={(n) => { if (n) setPax(n); }} /></Field>
                <Field label="Cabin">
                  <Select {...form.register("cabin")}><option value="economy">Economy</option><option value="business">Business</option></Select>
                </Field>
              </div>
            </div>
          )}

          {step === 1 && (
            <RadioGroup label="Flight" variant="card" value={form.values.flightId} error={missing(form.values.flightId, "Choose a flight")} onValueChange={(v) => { form.values.flightId = v; }}>
              {FLIGHTS.map((f) => (
                <Radio value={f.id} description={`${f.dep} to ${f.arr}, ${f.dur}, ${f.stops.toLowerCase()}`}>
                  {f.airline}, {usd(form.values.cabin === "business" ? f.price + 140 : f.price)} each
                </Radio>
              ))}
            </RadioGroup>
          )}

          {step === 2 && (
            <div class="pkg-form">
              {form.values.travelers.map((_, i) => (
                <div class="pkg-pair">
                  <Field label={`Traveler ${i + 1}: first name`} error={missing(form.values.travelers[i]?.firstName, "Enter a first name")}><TextField {...form.register(`travelers.${i}.firstName`)} /></Field>
                  <Field label="Last name" error={missing(form.values.travelers[i]?.lastName, "Enter a last name")}><TextField {...form.register(`travelers.${i}.lastName`)} /></Field>
                </div>
              ))}
              <CheckboxGroup label="Extras" value={chosenExtras()} onValueChange={setExtras}>
                {EXTRAS.map((x) => <Checkbox value={x.key}>{x.label}, {usd(x.price)}</Checkbox>)}
              </CheckboxGroup>
            </div>
          )}

          {step === 3 && (
            <div class="pkg-form">
              <RadioGroup label="Pay with" variant="card" columns={2} value={form.values.cardId} error={missing(form.values.cardId, "Choose a card")} onValueChange={(v) => { form.values.cardId = v; }}>
                {CARDS.map((c) => <Radio value={c.id} description={`Ends in ${c.last4}, valid to ${c.exp}`}>{c.brand}</Radio>)}
              </RadioGroup>
              <Field label="Promo code" description={promoState === "ok" ? "10% off" : "Try FLY10"} error={promoState === "bad" ? "This code isn't valid. Try FLY10" : null}>
                <InputGroup end={<Button size="sm" variant="ghost" loading={promoState === "checking"} onclick={applyPromo}>Apply</Button>}><TextField {...form.register("promo")} /></InputGroup>
              </Field>
              <Field error={missing(form.values.agree, "Accept the fare rules to continue")}>
                <Checkbox checked={form.values.agree} onCheckedChange={(on) => { form.values.agree = on; }}>I accept the fare rules</Checkbox>
              </Field>
            </div>
          )}

          {step === 4 && (
            <div class="pkg-form">
              <DescriptionList variant="line" labelWidth="7rem">
                <div><dt>Route</dt><dd>{form.values.from} to {form.values.to}, {form.values.tripType === "round" ? "round trip" : "one way"}</dd></div>
                <div><dt>Dates</dt><dd>{form.values.tripType === "round" ? `${form.values.depart} to ${form.values.ret}` : form.values.depart}</dd></div>
                <div><dt>Flight</dt><dd>{flight()?.airline} {flight()?.id}, {form.values.cabin}</dd></div>
                <div><dt>Travelers</dt><dd>{form.values.travelers.map((t) => `${t.firstName} ${t.lastName}`).join(", ")}</dd></div>
                <div><dt>Card</dt><dd>Ends in {CARDS.find((c) => c.id === form.values.cardId)?.last4}</dd></div>
              </DescriptionList>
              {form.isSubmitted ? <Alert tone="success" title="Booked">Have a good flight.</Alert> : null}
            </div>
          )}
        </div>

        <div class="pkg-flight-foot">
          <Button variant="ghost" onclick={back} disabled={step === 0 || form.isSubmitted}>Back</Button>
          <span class="pkg-fare">{flight() ? `Total ${usd(fare())}` : ""}</span>
          {step < STEPS.length - 1 ? (
            <Button variant="filled" onclick={next}>Continue</Button>
          ) : form.isSubmitted ? (
            <Button variant="filled" onclick={resetBooking}>New booking</Button>
          ) : (
            <Button variant="filled" loading={form.isSubmitting} onclick={form.handleSubmit(onSubmit)}>Book for {usd(fare())}</Button>
          )}
        </div>

        <Tabs defaultValue="values">
          <TabList aria-label="The form's state">
            <Tab value="values">Values</Tab><Tab value="errors">Errors</Tab><Tab value="touched">Touched</Tab><Tab value="payload">To send</Tab>
          </TabList>
          <TabPanel value="values"><StatePanel label="Values" value={form.values} /></TabPanel>
          <TabPanel value="errors"><StatePanel label="Errors" value={form.errors} /></TabPanel>
          <TabPanel value="touched"><StatePanel label="Touched" value={form.touched} /></TabPanel>
          <TabPanel value="payload"><StatePanel label="To send" value={{ total: fare(), valid: form.isValid, dirty: form.isChanged, ...form.values }} /></TabPanel>
        </Tabs>
      </div>
    </PackageDemo>
  );
}
