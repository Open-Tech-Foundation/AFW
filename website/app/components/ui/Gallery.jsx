// The gallery on /ui: one card per component, each with the component itself in it. The
// previews are `inert`: they are there to look at, and the card is the one link. Overlays can't
// stay open here, so `ui-mini` boxes stand in for them.
import { Link } from "@opentf/afw";
import {
  AspectRatio, AvatarGroup, ButtonGroup, CircularProgress, Collapsible, CollapsibleContent, CollapsibleTrigger, CopyButton, DateTimePicker,
  List, Listbox, ListItem, MaskField, MenuItem, QRCode, Rating, SearchField, SplitButton, Stat, Surface, Timeline, TimelineItem, TimePicker,
  Chip, ChipGroup, DescriptionList, OtpField, Stepper, ToggleGroup, ToggleItem, TreeView,
  Accordion, AccordionItem, Alert, Avatar, Badge, Breadcrumbs, Button, Calendar, Card, Checkbox, CheckboxGroup, Code, Combobox,
  DataTable, DatePicker, Divider, EmptyState, Field, FileUpload, Heading, IconButton, InputGroup, Kbd, Meter, MultiSelect,
  NumberField, Pagination, PasswordField, Progress, Radio, RadioGroup, RangeSlider, Select, Skeleton, Slider, Spinner, Switch,
  Tab, TabList, TabPanel, Table, Tabs, Text, Textarea, TextField, TextLink,
} from "@opentf/afw-ui";

// `fill`: the component takes the width of the card, as it would in a form or a page.
function Item({ name, href, fill = false, children }) {
  return (
    <article class="ui-card">
      <div class="ui-card-stage ui-demo-stage" data-fill={fill ? "" : null} inert>{children}</div>
      <h3 class="ui-card-name"><Link href={href}>{name}</Link></h3>
    </article>
  );
}

function Icon({ d }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}
const PLUS = "M8 3v10M3 8h10";
const SEARCH = "M11 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM10 10l3.5 3.5";
const INBOX = "M2 9l2-6h8l2 6v4H2V9h3.5l1 2h3l1-2H14";

export function Actions() {
  return (
    <div class="ui-gallery">
      <Item name="Button" href="/ui/button">
        <Button variant="filled">Save changes</Button>
        <Button variant="outline">Cancel</Button>
      </Item>
      <Item name="Icon button" href="/ui/icon-button">
        <IconButton label="Add" variant="filled"><Icon d={PLUS} /></IconButton>
        <IconButton label="Add" variant="soft"><Icon d={PLUS} /></IconButton>
        <IconButton label="Search" variant="outline"><Icon d={SEARCH} /></IconButton>
      </Item>
      <Item name="Button group" href="/ui/button-group"><ButtonGroup label="Zoom"><Button>−</Button><Button>100%</Button><Button>+</Button></ButtonGroup></Item>
      <Item name="Split button" href="/ui/split-button"><SplitButton variant="filled" menuLabel="More ways to save" menu={<MenuItem>Save as…</MenuItem>}>Save</SplitButton></Item>
      <Item name="Copy button" href="/ui/copy-button"><CopyButton text="" label="Copy the link" showLabel variant="outline" /></Item>
      <Item name="Menu" href="/ui/menu">
        <div class="ui-mini ui-mini-menu">
          <span data-on="">Rename</span><span>Duplicate</span><hr /><span data-danger="">Delete</span>
        </div>
      </Item>
      <Item name="Context menu" href="/ui/context-menu">
        <div class="ui-mini ui-mini-menu"><span>Open</span><span data-on="">Copy link</span><span>Move to…</span></div>
      </Item>
      <Item name="Menu bar" href="/ui/menubar"><div class="ui-mini-stack"><div class="ui-mini ui-mini-nav"><span data-on="">File</span><span>Edit</span><span>View</span></div></div></Item>
      <Item name="Command palette" href="/ui/command-palette" fill><div class="ui-mini ui-mini-dialog"><SearchField aria-label="Commands" value="new" /><strong>New file</strong><span>New folder</span></div></Item>
      <Item name="Toggle group" href="/ui/toggle-group">
        <ToggleGroup label="View" value="list"><ToggleItem value="list">List</ToggleItem><ToggleItem value="grid">Grid</ToggleItem><ToggleItem value="board">Board</ToggleItem></ToggleGroup>
      </Item>
    </div>
  );
}

export function Forms() {
  return (
    <div class="ui-gallery">
      <Item name="Long forms" href="/ui/form-section" fill><div class="ui-mini ui-mini-dialog"><strong>2 things to fix</strong><TextLink href="/ui/form-section">Name: Enter a name</TextLink><TextLink href="/ui/form-section">Plan: Choose a plan</TextLink></div></Item>
      <Item name="Text field" href="/ui/text-field" fill><Field label="Company"><TextField value="Northwind Traders" /></Field></Item>
      <Item name="Text area" href="/ui/textarea" fill><Field label="Note"><Textarea rows="2" value="Leave it at the front desk." /></Field></Item>
      <Item name="Search field" href="/ui/search-field" fill><Field label="Boats"><SearchField value="Marlin" /></Field></Item>
      <Item name="Input group" href="/ui/input-group" fill><Field label="Price"><InputGroup start="$" end="USD"><TextField value="1,250" /></InputGroup></Field></Item>
      <Item name="Password field" href="/ui/password-field" fill><Field label="Password"><PasswordField value="correct horse" /></Field></Item>
      <Item name="Number field" href="/ui/number-field" fill><Field label="Seats"><NumberField value={12} min={1} /></Field></Item>
      <Item name="One-time code" href="/ui/otp-field" fill><Field label="Login code"><OtpField value="2041" /></Field></Item>
      <Item name="Mask field" href="/ui/mask-field" fill><Field label="Phone"><MaskField mask="(999) 999-9999" value="4155550123" /></Field></Item>
      <Item name="Checkbox" href="/ui/checkbox"><CheckboxGroup label="Email me about" value={["billing"]}><Checkbox value="billing">Billing</Checkbox><Checkbox value="news">News</Checkbox></CheckboxGroup></Item>
      <Item name="Radio group" href="/ui/radio-group"><RadioGroup label="Plan" value="team"><Radio value="solo">Solo</Radio><Radio value="team">Team</Radio></RadioGroup></Item>
      <Item name="Switch" href="/ui/switch"><Switch checked>Email alerts</Switch></Item>
      <Item name="Select" href="/ui/select" fill><Field label="Role"><Select value="editor"><option value="editor">Editor</option><option value="viewer">Viewer</option></Select></Field></Item>
      <Item name="Combobox" href="/ui/combobox" fill><Field label="Country"><Combobox defaultValue="India" options={["India", "Indonesia", "Ireland"]} /></Field></Item>
      <Item name="Multi-select" href="/ui/multi-select" fill><Field label="Skills"><MultiSelect defaultValue={["CSS", "Rust"]} options={["CSS", "HTML", "Rust"]} /></Field></Item>
      <Item name="List box" href="/ui/listbox" fill><Listbox label="Team" options={["Design", "Finance", "Sales"]} value="Finance" /></Item>
      <Item name="Slider" href="/ui/slider" fill><Field label="Volume"><Slider value={60} /></Field></Item>
      <Item name="Range slider" href="/ui/range-slider" fill><Field label="Price per night"><RangeSlider value={[80, 240]} max={400} format={(n) => `$${n}`} /></Field></Item>
      <Item name="Rating" href="/ui/rating"><Rating label="Rating" value={4} /></Item>
      <Item name="Date picker" href="/ui/date-picker" fill><Field label="Due"><DatePicker defaultValue="2026-12-23" /></Field></Item>
      <Item name="Time picker" href="/ui/time-picker" fill><Field label="Starts"><TimePicker defaultValue="09:30" /></Field></Item>
      <Item name="Date and time picker" href="/ui/date-time-picker" fill><Field label="Starts"><DateTimePicker defaultValue="2026-12-23T14:30" /></Field></Item>
      <Item name="Calendar" href="/ui/calendar"><div class="ui-card-small" data-tiny=""><Calendar value="2026-12-23" /></div></Item>
      <Item name="File upload" href="/ui/file-upload" fill><Field label="Receipts"><FileUpload multiple accept="image/*,.pdf" /></Field></Item>
    </div>
  );
}

export function Overlays() {
  return (
    <div class="ui-gallery">
      <Item name="Dialog" href="/ui/dialog" fill>
        <div class="ui-mini ui-mini-dialog">
          <strong>Rename project</strong>
          <Field label="Name"><TextField value="Website" /></Field>
          <div><Button size="sm">Cancel</Button><Button size="sm" variant="filled" tone="accent">Save</Button></div>
        </div>
      </Item>
      <Item name="Confirm" href="/ui/confirm" fill>
        <div class="ui-mini ui-mini-dialog">
          <strong>Delete this project?</strong><span>Its pages and history are removed.</span>
          <div><Button size="sm">Cancel</Button><Button size="sm" variant="filled" tone="danger">Delete</Button></div>
        </div>
      </Item>
      <Item name="Drawer" href="/ui/drawer">
        <div class="ui-mini-page"><div class="ui-mini ui-mini-drawer"><strong>Filters</strong><Checkbox checked>Paid</Checkbox><Checkbox>Overdue</Checkbox></div></div>
      </Item>
      <Item name="Popover" href="/ui/popover" fill><div class="ui-mini ui-mini-dialog"><strong>Share</strong><span>Anyone with the link can view.</span></div></Item>
      <Item name="Tooltip" href="/ui/tooltip"><div class="ui-mini-stack"><div class="ui-mini ui-mini-tip">Copy the link</div><Button variant="outline">Share</Button></div></Item>
      <Item name="Toast" href="/ui/toast" fill><div class="ui-mini ui-mini-toast"><strong>Project saved</strong><span>Everyone on the team can see it.</span></div></Item>
    </div>
  );
}

const PEOPLE = [
  { id: 1, name: "Ada", role: "Editor", tasks: 12 },
  { id: 2, name: "Lin", role: "Viewer", tasks: 4 },
];
const FILES = [{ id: "src", label: "src", children: [{ id: "app", label: "app.jsx" }] }, { id: "readme", label: "README.md" }];
const PEOPLE_COLUMNS = [
  { key: "name", label: "Name", sortable: true },
  { key: "tasks", label: "Tasks", type: "number", sortable: true },
];

export function DataDisplay() {
  return (
    <div class="ui-gallery">
      <Item name="Data table" href="/ui/data-table" fill><DataTable caption="People" hideCaption columns={PEOPLE_COLUMNS} rows={PEOPLE} defaultSort={{ key: "name", direction: "ascending" }} selectable selected={[1]} /></Item>
      <Item name="List" href="/ui/list" fill><List label="Members"><ListItem icon={<Avatar name="Ada Lovelace" size="sm" />} title="Ada Lovelace" description="Owner" /><ListItem icon={<Avatar name="Lin Chen" size="sm" />} title="Lin Chen" description="Editor" /></List></Item>
      <Item name="Table" href="/ui/table" fill>
        <Table caption="Plans" hideCaption>
          <thead><tr><th scope="col">Plan</th><th scope="col" data-align="end">Price</th></tr></thead>
          <tbody><tr><th scope="row">Solo</th><td data-align="end">$9</td></tr><tr><th scope="row">Team</th><td data-align="end">$29</td></tr></tbody>
        </Table>
      </Item>
      <Item name="Virtual list" href="/ui/virtual-list" fill><div class="ui-mini ui-mini-list"><span>Message 2,499</span><span>Message 2,500</span><span>Message 2,501</span></div></Item>
      <Item name="Tree view" href="/ui/tree-view" fill><TreeView label="Files" items={FILES} defaultExpanded={["src"]} selected="app" /></Item>
      <Item name="Description list" href="/ui/description-list" fill><DescriptionList labelWidth="5rem"><div><dt>Order</dt><dd>ORD-2041</dd></div><div><dt>Customer</dt><dd>Northwind</dd></div></DescriptionList></Item>
      <Item name="Stat" href="/ui/stat"><Stat label="Revenue" value="$48,200" change="12%" trend="up" description="than last month" /></Item>
      <Item name="Timeline" href="/ui/timeline" fill><Timeline label="Order"><TimelineItem title="Delivered" time="Today" tone="success" /><TimelineItem title="Shipped" time="Yesterday" /></Timeline></Item>
      <Item name="Avatar" href="/ui/avatar"><Avatar name="Ada Lovelace" /><Avatar name="Lin Chen" tone="success" /><Avatar name="Northwind" shape="square" tone="accent" /></Item>
      <Item name="Avatar group" href="/ui/avatar-group"><AvatarGroup label="Team" max={3} items={[{ name: "Ada Lovelace" }, { name: "Lin Chen" }, { name: "Omar Haddad" }, { name: "Jo Park" }, { name: "Sam Reed" }]} /></Item>
      <Item name="QR code" href="/ui/qr-code"><QRCode value="https://afw.opentechf.org/ui" label="Opens this page" size={120} /></Item>
    </div>
  );
}

export function Status() {
  return (
    <div class="ui-gallery">
      <Item name="Badge" href="/ui/badge"><Badge tone="success" dot>Active</Badge><Badge tone="warning">Due soon</Badge><Badge tone="danger">Overdue</Badge></Item>
      <Item name="Chip" href="/ui/chip"><ChipGroup label="Filters"><Chip onRemove={() => {}}>Paid</Chip><Chip onRemove={() => {}}>This month</Chip></ChipGroup></Item>
      <Item name="Alert" href="/ui/alert" fill><Alert tone="danger" role="note" title="Payment failed">Try another card.</Alert></Item>
      <Item name="Spinner" href="/ui/spinner"><Spinner size="lg" label="" /></Item>
      <Item name="Progress" href="/ui/progress" fill><Progress label="Uploading" value={64} /></Item>
      <Item name="Circular progress" href="/ui/circular-progress"><CircularProgress label="Uploading" value={64} size="lg" showValue /></Item>
      <Item name="Meter" href="/ui/meter" fill><Meter label="Storage" value={72} high={80} optimum={20} /></Item>
      <Item name="Skeleton" href="/ui/skeleton" fill><Skeleton lines={3} /></Item>
      <Item name="Empty state" href="/ui/empty-state" fill><div class="ui-card-small"><EmptyState level={4} icon={<Icon d={INBOX} />} title="No invoices yet" description="Invoices you send show up here." /></div></Item>
    </div>
  );
}

export function NavigationParts() {
  return (
    <div class="ui-gallery">
      <Item name="Navigation bar" href="/ui/nav-bar" fill><div class="ui-mini ui-mini-nav"><strong>Acme</strong><span data-on="">Home</span><span>Pricing</span></div></Item>
      <Item name="Navigation menu" href="/ui/navigation-menu"><div class="ui-mini-stack"><div class="ui-mini"><strong>Button</strong><span>Actions and links</span></div></div></Item>
      <Item name="Tabs" href="/ui/tabs" fill>
        <Tabs defaultValue="a"><TabList aria-label="Project"><Tab value="a">Overview</Tab><Tab value="b">Activity</Tab></TabList><TabPanel value="a"><p>12 changes today.</p></TabPanel><TabPanel value="b"><p>Quiet.</p></TabPanel></Tabs>
      </Item>
      <Item name="Accordion" href="/ui/accordion" fill><Accordion><AccordionItem summary="Shipping" open>Two to three days.</AccordionItem><AccordionItem summary="Returns">Within 30 days.</AccordionItem></Accordion></Item>
      <Item name="Collapsible" href="/ui/collapsible" fill><Collapsible defaultOpen><CollapsibleTrigger variant="ghost">Advanced settings</CollapsibleTrigger><CollapsibleContent><Text tone="muted">Port 5432</Text></CollapsibleContent></Collapsible></Item>
      <Item name="Breadcrumbs" href="/ui/breadcrumbs"><Breadcrumbs items={[{ label: "Projects", href: "/ui" }, { label: "Website" }]} /></Item>
      <Item name="Pagination" href="/ui/pagination"><div class="ui-card-small"><Pagination page={2} pageCount={3} onPageChange={() => {}} /></div></Item>
      <Item name="Stepper" href="/ui/stepper" fill><Stepper label="Booking" step={2} steps={[{ label: "Dates" }, { label: "Guests" }, { label: "Payment" }]} /></Item>
    </div>
  );
}

export function Layout() {
  return (
    <div class="ui-gallery">
      <Item name="Card" href="/ui/card" fill><Card><h4>Usage</h4><p>4,210 requests today.</p></Card></Item>
      <Item name="Surface" href="/ui/surface"><div class="ui-mini-stack" data-wide=""><Surface level="raised">Raised</Surface><Surface level="accent">Accent</Surface></div></Item>
      <Item name="Aspect ratio" href="/ui/aspect-ratio" fill><AspectRatio><img src="/img/demo-lake.svg" alt="" /></AspectRatio></Item>
      <Item name="App shell" href="/ui/app-shell"><div class="ui-mini-shell"><i></i><i></i><i></i></div></Item>
      <Item name="Action bar" href="/ui/action-bar"><div class="ui-mini ui-mini-nav"><strong>3 selected</strong><Button size="sm">Move</Button></div></Item>
      <Item name="Resizable panels" href="/ui/resizable-panels"><div class="ui-mini-panels"><i></i><b></b><i></i></div></Item>
      <Item name="Stack, Inline and Grid" href="/ui/stack"><div class="ui-mini-grid"><i></i><i></i><i></i><i></i><i></i><i></i></div></Item>
      <Item name="Divider" href="/ui/divider"><div class="ui-mini-stack" data-wide=""><Text>Account</Text><Divider /><Text>Billing</Text></div></Item>
    </div>
  );
}

export function Type() {
  return (
    <div class="ui-gallery">
      <Item name="Heading and Text" href="/ui/text"><div class="ui-mini-stack" data-wide=""><Heading level={4} size="xl">Usage report</Heading><Text tone="muted">Updated every hour.</Text></div></Item>
      <Item name="Text link" href="/ui/text-link"><Text>Read the <TextLink href="/ui">release notes</TextLink>.</Text></Item>
      <Item name="Code and Kbd" href="/ui/code"><Code>pnpm add</Code><Kbd keys={["Ctrl", "K"]} /></Item>
    </div>
  );
}
