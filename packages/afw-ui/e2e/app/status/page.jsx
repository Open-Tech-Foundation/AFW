import {
  Accordion, AccordionItem, Alert, Avatar, Badge, Button, Dialog, DialogClose, DialogTitle, DialogTrigger, DrawerContent, IconButton, InputGroup, PasswordField, Card, Checkbox, CheckboxGroup, EmptyState, Field, Menu, MenuContent, MenuItem, MenuTrigger, Meter,
  Progress, Radio, RadioGroup, Select, Skeleton, Spinner, Tab, TabList, TabPanel, Table, Tabs, Text, Textarea, TextField,
} from "@opentf/afw-ui";

const TONES = ["neutral", "accent", "info", "success", "warning", "danger"];

// The status components, and every variant in every tone for the contrast checks.
export default function StatusPage() {
  let sent = $state(40);
  let saving = $state(false);
  let shown = $state(true);
  let topics = $state(["billing"]);
  let rows = $state(["INV-1", "INV-2"]);
  onMount(() => (window.__afwStatusReady = true));
  return (
    <main style="padding: 24px; display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr)">
      <h1>Status</h1>
      <div style="display: flex; gap: 8px; align-items: center"><Spinner id="spin" label="Loading invoices" /><Spinner label="" /> Loading…</div>
      {["filled", "soft", "outline", "ghost", "link"].map((v) => (
        <div key={v} style="display: flex; flex-wrap: wrap; gap: 8px">
          {TONES.map((t) => <Button key={t} variant={v} tone={t} data-pair={`${v}-${t}`}>{t}</Button>)}
          <Button variant={v}>{v}</Button>
        </div>
      ))}
      <div style="display: flex; flex-wrap: wrap; gap: 8px">
        <Button id="save" variant="filled" loading={saving} onclick={() => (sent = 0)}>Save</Button>
        <Button id="busy" onclick={() => (saving = true)}>Start</Button>
        <Button id="go" variant="filled" href="/menu/">Menus</Button>
        <Button id="gone" href="/menu/" disabled>Not yet</Button>
      </div>
      {["soft", "filled", "outline"].map((v) => (
        <div key={v} style="display: grid; gap: 8px">
          <div style="display: flex; flex-wrap: wrap; gap: 8px">{TONES.map((t) => <Badge key={t} variant={v} tone={t} dot>{t}</Badge>)}</div>
          {TONES.map((t) => <Alert key={t} variant={v} tone={t} role="note" title={`A ${t} title`}>And its message.</Alert>)}
        </div>
      ))}
      {shown ? <Alert id="failed" tone="danger" title="Payment failed" onDismiss={() => (shown = false)}>Try another card.</Alert> : <p id="dismissed">Dismissed</p>}
      <Progress label="Uploading" value={sent} id="upload" />
      <Progress label="Preparing" />
      <button type="button" id="more" onclick={() => (sent = 90)}>More</button>
      <Meter label="Good" value={20} low={60} high={85} optimum={0} />
      <Meter label="Poor" value={95} low={60} high={85} optimum={0} />
      <Skeleton lines={3} /><Skeleton shape="circle" />
      <EmptyState title="No invoices yet" level={2} description="They show up here."><Button>Create invoice</Button></EmptyState>
      <button type="button" id="add-row" onclick={() => (rows = [...rows, "INV-3"])}>Add</button>
      <Table caption="Invoices" variant="striped" maxHeight={120}>
        <thead><tr><th scope="col">Invoice</th><th scope="col">Customer</th><th scope="col">Notes</th><th scope="col" data-align="end">Amount</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r}><th scope="row">{r}</th><td>Northwind</td><td>Sent on the first of the month</td><td data-align="end">$1.00</td></tr>)}</tbody>
      </Table>
      <div style="display: flex; flex-wrap: wrap; gap: 8px">
        <IconButton id="plus" label="Add"><svg viewBox="0 0 16 16" width="16" height="16" stroke="currentColor" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg></IconButton>
        <IconButton id="busy" label="Adding" loading><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8h10" /></svg></IconButton>
        {TONES.map((t) => <Avatar key={t} tone={t} name={`Ada ${t}`} size="lg" />)}
        <Avatar id="broken" name="Alan Turing" src="/no-such-picture.jpg" />
        {["start", "end", "top", "bottom"].map((side) => (
          <Dialog key={side}>
            <DialogTrigger data-drawer={side}>{side}</DialogTrigger>
            <DrawerContent side={side}><DialogTitle>Filters, {side}</DialogTitle><DialogClose>Done</DialogClose></DrawerContent>
          </Dialog>
        ))}
      </div>
      <form id="sign-in" onsubmit={(e) => e.preventDefault()}>
        <Field label="Amount"><InputGroup start="$" end="USD"><TextField name="amount" value="12" /></InputGroup></Field>
        <Field label="Password" error="Too short"><PasswordField name="password" autocomplete="current-password" value="secret" /></Field>
        <button id="sign">Sign in</button>
      </form>
      <form id="prefs">
        <CheckboxGroup label="Topics" name="topics" value={topics} onValueChange={(v) => (topics = v)} error={topics.length ? undefined : "Choose one"}>
          <Checkbox value="billing" id="billing">Billing</Checkbox>
          <Checkbox value="security" id="security">Security</Checkbox>
        </CheckboxGroup>
        <RadioGroup label="Plan" error="Choose a plan"><Radio value="a">A</Radio></RadioGroup>
      </form>
      <Field label="Filled"><TextField variant="filled" placeholder="A placeholder" /></Field>
      <Field label="Filled notes"><Textarea variant="filled" placeholder="A placeholder" /></Field>
      <Field label="Filled select"><Select variant="filled"><option>One</option></Select></Field>
      {["outline", "raised", "filled", "plain"].map((v) => <Card key={v} variant={v}><h2>{v}</h2><Text tone="muted">Muted text.</Text></Card>)}
      <Tabs defaultValue="a" variant="segmented"><TabList aria-label="Range"><Tab value="a">Day</Tab><Tab value="b">Week</Tab></TabList><TabPanel value="a"><p>One</p></TabPanel><TabPanel value="b"><p>Two</p></TabPanel></Tabs>
      <Accordion variant="boxed"><AccordionItem summary="Shipping" open>Two days.</AccordionItem></Accordion>
      <div><Menu><MenuTrigger>Project</MenuTrigger><MenuContent><MenuItem>Rename</MenuItem><MenuItem tone="danger">Delete</MenuItem></MenuContent></Menu></div>
    </main>
  );
}
