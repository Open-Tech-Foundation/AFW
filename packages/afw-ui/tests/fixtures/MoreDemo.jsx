import { Avatar, AvatarGroup } from "../../components/Avatar.jsx";
import { AspectRatio, Grid, Surface } from "../../components/Layout.jsx";
import { Button, IconButton } from "../../components/Button.jsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../components/Collapsible.jsx";
import { Field, InputGroup, TextField } from "../../components/Field.jsx";
import { Listbox } from "../../components/Listbox.jsx";
import { MaskField } from "../../components/MaskField.jsx";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "../../components/Menu.jsx";
import { Menubar } from "../../components/Menubar.jsx";
import { Alert, CircularProgress } from "../../components/Status.jsx";
import { ActionBar } from "../../components/ActionBar.jsx";
import { QRCode } from "../../components/QRCode.jsx";
import { Rating } from "../../components/Rating.jsx";
import { Select, Switch } from "../../components/Choice.jsx";
import { Stepper } from "../../components/Stepper.jsx";
import { Table } from "../../components/Table.jsx";
import { TimePicker } from "../../components/TimePicker.jsx";
import { Code, CodeBlock, Kbd } from "../../components/Typography.jsx";
import { Timeline, TimelineItem } from "../../components/Timeline.jsx";
import { TreeView } from "../../components/TreeView.jsx";

const PEOPLE = ["Ada Lovelace", "Grace Hopper", "Alan Turing", "Mary Shaw", "Ken Iverson"].map((name) => ({ name }));

export function Display({ count = 5 }) {
  return (
    <div>
      <Avatar data-testid="away" name="Ada Lovelace" status="away" badge="3" />
      <Avatar data-testid="plain" name="Ada Lovelace" />
      <AvatarGroup data-testid="team" label="Team" items={PEOPLE.slice(0, count)} max={3} />
      <AvatarGroup data-testid="many" label="Many" items={PEOPLE.slice(0, 2)} max={2} total={40} />
      <Alert data-testid="busy" loading title="Importing">Wait a minute.</Alert>
      <CircularProgress data-testid="ring" label="Upload" value={3} max={8} showValue />
      <CircularProgress data-testid="unknown" label="Connecting" />
      <CircularProgress data-testid="own" label="Storage" value={500} max={100}>Full</CircularProgress>
      <Button data-testid="pill" shape="pill">Go</Button>
      <IconButton data-testid="round" shape="pill" label="Add">+</IconButton>
      <Switch data-testid="switch" onIcon="+" offIcon="-">Light</Switch>
      <Stepper steps={[{ label: "One", skipped: true }, { label: "Two" }, { label: "Three", skipped: true }]} step={2} />
      <TreeView label="Files" lines items={[{ id: "a", label: "a" }]} />
      <Timeline label="Order" data-testid="timeline"><TimelineItem title="Sent" time="Today" datetime="2026-12-29" tone="success">By post</TimelineItem><TimelineItem title="Paid" icon="*" /></Timeline>
      <Table data-testid="table" caption="A" head="dark" style={{ "--afw-ui-table-head": "red", marginTop: 4 }}><tbody><tr><td>1</td></tr></tbody></Table>
      <Grid data-testid="grid" style="color: red" min="5rem">x</Grid>
      <AspectRatio data-testid="ratio" ratio={1.5} style={{ color: "red" }}>x</AspectRatio>
      <Surface data-testid="surface" level="sunken" padding="lg" border>x</Surface>
      <ActionBar data-testid="bar" label="Rows" open={false} start="2 selected"><button type="button">Delete</button></ActionBar>
      <Code data-testid="code">f();</Code><Code data-testid="own-dir" dir="auto">x</Code><CodeBlock data-testid="block">f();</CodeBlock><Kbd data-testid="keys" keys={["Ctrl", "K"]} /><Kbd data-testid="key">Esc</Kbd>
      <QRCode data-testid="qr" value="https://example.com" />
    </div>
  );
}

export function Fold({ onOpenChange, disabled }) {
  return <Collapsible onOpenChange={onOpenChange} disabled={disabled}><CollapsibleTrigger variant="ghost">More</CollapsibleTrigger><CollapsibleContent data-testid="content">Text</CollapsibleContent></Collapsible>;
}

export function Bar({ onSelect }) {
  return (
    <Menubar label="Document" data-testid="bar">
      <Menu><MenuTrigger>File</MenuTrigger><MenuContent><MenuItem onSelect={onSelect}>New</MenuItem></MenuContent></Menu>
      <Menu><MenuTrigger disabled>Edit</MenuTrigger><MenuContent><MenuItem>Undo</MenuItem></MenuContent></Menu>
      <Menu><MenuTrigger>View</MenuTrigger><MenuContent><MenuItem>Zoom</MenuItem></MenuContent></Menu>
    </Menubar>
  );
}

export function Controls({ log = () => {} }) {
  let team = $state("b");
  let phone = $state("4155550123");
  return (
    <form>
      <Field label="Team" description="Yours." required error="Pick one"><Listbox data-testid="team" name="team" options={["a", "b", { value: "c", label: "See", disabled: true }, "d"]} value={team} onValueChange={(v) => { team = v; log("team", v); }} /></Field>
      <Listbox data-testid="teams" label="Teams" name="teams" multiple defaultValue={["d", "c"]} options={["a", "b", { value: "c", label: "See", disabled: true }, "d"]} onValueChange={(v) => log("teams", v)} />
      <Listbox data-testid="off" label="Off" name="off" disabled value="a" options={["a"]} />
      <Field label="Phone"><MaskField data-testid="phone" mask="(999) 999-9999" value={phone} onValueChange={(v, typed) => { phone = v; log("phone", v, typed); }} onComplete={(v) => log("done", v)} /></Field>
      <Field label="Stars"><Rating data-testid="stars" name="stars" onValueChange={(n) => log("stars", n)} /></Field>
      <Rating data-testid="shown" readonly value={9} max={4} label="Average" />
      <Field label="Starts"><TimePicker data-testid="time" min="22:00" max="01:00" interval={60} defaultValue="23:15:00" locale="en-GB" onValueChange={(t) => log("time", t)} /></Field>
      <Field label="Mobile"><InputGroup start={<Select aria-label="Country" data-testid="country"><option>44</option></Select>}><TextField data-testid="mobile" /></InputGroup></Field>
    </form>
  );
}
