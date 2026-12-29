// Display parts, menus in a row and the parts that open and close. The controls are in /fields/.
import {
  ActionBar, Alert, AspectRatio, Avatar, AvatarGroup, Badge, Button, CircularProgress, Collapsible, CollapsibleContent, CollapsibleTrigger, DataTable,
  Grid, IconButton, Menu, Menubar, MenuContent, MenuItem, MenuSub, MenuSubTrigger, MenuTrigger, NavBarLink, NavBarMenu, NavigationMenu, QRCode, Stepper,
  Surface, Table, Timeline, TimelineItem, TreeView,
} from "@opentf/afw-ui";

const FILES = [{ id: "src", label: "src", children: [{ id: "ui", label: "ui", children: [{ id: "tree", label: "TreeView.jsx" }, { id: "menu", label: "Menu.jsx" }] }, { id: "app", label: "app.jsx" }] }, { id: "readme", label: "README.md" }];
const PEOPLE = ["Ada Lovelace", "Grace Hopper", "Alan Turing", "Mary Shaw", "Ken Iverson", "Barbara Liskov"].map((name) => ({ name }));
const PICTURE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect width='100' height='100' fill='%230058b8'/%3E%3C/svg%3E";
const Check = () => <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8.5l3.5 3.5L13 4.5" /></svg>;

export default function MorePage() {
  let said = $state("");
  let picked = $state(0);
  let sent = $state(40);
  onMount(() => (window.__afwReady = true));
  return (
    <main style="padding: 24px; display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr); max-inline-size: 62rem">
      <h1>More parts</h1>
      <output id="said">{`${said}|${picked}|${sent}`}</output>
      <Menubar id="bar" label="Document">
        <Menu>
          <MenuTrigger data-name="file">File</MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={() => (said = "new")}>New</MenuItem>
            <MenuSub>
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuContent><MenuItem onSelect={() => (said = "pdf")}>PDF</MenuItem></MenuContent>
            </MenuSub>
          </MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger data-name="edit">Edit</MenuTrigger>
          <MenuContent><MenuItem onSelect={() => (said = "undo")}>Undo</MenuItem><MenuItem>Redo</MenuItem></MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger data-name="view">View</MenuTrigger>
          <MenuContent><MenuItem>Zoom in</MenuItem></MenuContent>
        </Menu>
      </Menubar>
      <NavigationMenu id="nav" label="Documentation">
        <NavBarMenu label="Guides" columns={2} aside={<p style="margin: 0">New here? Start with the tutorial.</p>}>
          <NavBarLink href="/start" description="Install it and make a page">Start</NavBarLink>
          <NavBarLink href="/data" description="Load and change it">Data</NavBarLink>
          <NavBarLink href="/forms" description="Check what is typed">Forms</NavBarLink>
        </NavBarMenu>
        <NavBarLink href="/more">Reference</NavBarLink>
      </NavigationMenu>
      <Collapsible id="fold">
        <CollapsibleTrigger>Advanced settings</CollapsibleTrigger>
        <CollapsibleContent><p style="margin: 0; padding-block: 8px">Hidden treasure in <button type="button" id="inside-fold">here</button></p></CollapsibleContent>
      </Collapsible>
      <Collapsible defaultOpen><CollapsibleTrigger variant="outline" size="sm">Details</CollapsibleTrigger><CollapsibleContent>Open from the start.</CollapsibleContent></Collapsible>
      <div class="row" style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center">
        <Button id="pill" shape="pill" variant="filled">Continue</Button>
        <Button shape="pill">Later</Button>
        <IconButton id="round" shape="pill" label="Done" variant="outline"><Check /></IconButton>
      </div>
      <div id="rings" style="display: flex; flex-wrap: wrap; gap: 16px; align-items: center">
        <CircularProgress size="sm" label="Sync" value={sent} />
        <CircularProgress label="Upload" value={sent} showValue />
        <CircularProgress size="lg" label="Storage" value={82} tone="warning">82 GB</CircularProgress>
        <CircularProgress size="xl" label="Done" value={100} tone="success" showValue />
        <CircularProgress label="Nothing yet" value={0} showValue />
        <CircularProgress label="Connecting" />
        <Button id="more-sent" size="sm" onclick={() => (sent = 90)}>Send more</Button>
      </div>
      <div id="people" style="display: flex; flex-wrap: wrap; gap: 20px; align-items: center">
        <Avatar name="Ada Lovelace" status="online" />
        <Avatar name="Grace Hopper" status="away" size="lg" src={PICTURE} />
        <Avatar name="Alan Turing" status="busy" size="lg" />
        <Avatar name="Mary Shaw" status="offline" size="lg" shape="square" />
        <Avatar name="Ken Iverson" size="lg" badge={<Badge tone="danger" variant="filled" size="sm">3</Badge>} />
        <Avatar id="count" name="Ken Iverson" badge="99+" />
        <AvatarGroup id="team" label="Reviewers" items={PEOPLE} max={3} />
        <AvatarGroup id="four" label="Owners" items={PEOPLE.slice(0, 4)} max={3} size="lg" />
      </div>
      <Alert loading tone="info" title="Importing contacts">This can take a minute.</Alert>
      <Alert loading tone="success" variant="filled" title="Publishing">Almost there.</Alert>
      <Stepper id="skipping" label="Booking" step={4} steps={[{ label: "Dates" }, { label: "Extras", skipped: true }, { label: "Guests" }, { label: "Payment" }, { label: "Done" }]} onStepChange={() => {}} />
      <Grid min="18rem">
        <Timeline id="order" label="Order">
          <TimelineItem title="Delivered" time="Today, 14:05" datetime="2026-12-29T14:05" tone="success">Left with a neighbour.</TimelineItem>
          <TimelineItem title="Out for delivery" time="Today, 08:20" tone="accent" />
          <TimelineItem title="Order placed" time="Sunday" />
        </Timeline>
        <Timeline label="Build">
          <TimelineItem title="Deployed" time="2 min ago" tone="success" icon={<Check />}>Live on all regions.</TimelineItem>
          <TimelineItem title="Tests failed" time="1 h ago" tone="danger" icon="!">Two of 418.</TimelineItem>
          <TimelineItem title="Pushed" time="2 h ago" icon="#" />
        </Timeline>
      </Grid>
      <Grid min="14rem">
        <TreeView id="lined" label="Files" lines items={FILES} defaultExpanded={["src", "ui"]} defaultSelected="menu" />
        <TreeView label="Files to copy" lines multiple items={FILES} defaultExpanded={["src", "ui"]} />
      </Grid>
      <Grid min="12rem">
        <Surface border>On the page</Surface>
        <Surface level="raised">Over it</Surface>
        <Surface level="sunken" border>Into it</Surface>
        <Surface level="accent" padding="lg" style={{ borderRadius: 0 }}>Set apart</Surface>
      </Grid>
      <div style="display: flex; flex-wrap: wrap; gap: 24px; align-items: start">
        <div id="wide" style="inline-size: 240px"><AspectRatio><img src={PICTURE} alt="A blue square" /></AspectRatio></div>
        <div id="square" style="inline-size: 120px"><AspectRatio ratio={1}><Surface level="sunken">Square</Surface></AspectRatio></div>
        <QRCode id="ticket" value="https://example.com/t/4821" label="Your ticket" />
      </div>
      <Table id="dark" caption="Invoices" head="dark">
        <thead><tr><th>Invoice</th><th data-align="end">Amount</th></tr></thead>
        <tbody><tr><th scope="row">A-1</th><td data-align="end">120</td></tr></tbody>
      </Table>
      <Table id="own" caption="Own colors" style={{ "--afw-ui-table-head": "#14532d", "--afw-ui-table-head-ink": "#f0fdf4" }}>
        <thead><tr><th>Invoice</th><th data-align="end">Amount</th></tr></thead>
        <tbody><tr><th scope="row">A-1</th><td data-align="end">120</td></tr></tbody>
      </Table>
      <DataTable caption="Sorted" head="accent" selectable rows={[{ id: "A-2", amount: 5 }, { id: "A-1", amount: 9 }]} columns={[{ key: "id", label: "Invoice", sortable: true }, { key: "amount", label: "Amount", type: "number", sortable: true }]} />
      <Button id="pick" onclick={() => (picked = picked ? 0 : 3)}>Select rows</Button>
      <div style="block-size: 500px">Further down</div>
      <button type="button" id="low">The last thing</button>
      <ActionBar id="save" label="Unsaved changes" start="You have unsaved changes"><Button size="sm" variant="ghost">Discard</Button><Button size="sm" variant="filled">Save</Button></ActionBar>
      <div style="block-size: 300px">After the bar</div>
      <ActionBar id="picked" floating open={picked > 0} label="Selected rows" start={`${picked} selected`}><Button size="sm">Archive</Button></ActionBar>
    </main>
  );
}
