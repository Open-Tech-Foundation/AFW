// Every variant and tone, the spinner, and the status and data components.
import "@opentf/afw-ui-theme";
import {
  ResizablePanel, ResizablePanels, ResizeHandle, VirtualList, Breadcrumbs, Tooltip, Chip, ChipGroup, TreeView, updateTreeItem, ContextMenu, ContextMenuTrigger, OtpField, Stepper, PopoverClose, PopoverContent, PopoverTrigger, Popover, ToggleGroup, ToggleItem,
  Accordion, AccordionItem, Alert, Avatar, Badge, Button, Card, Checkbox, CheckboxGroup, DataTable, EmptyState,
  Calendar, confirm, Confirmer, DatePicker, DateRangePicker, DateTimePicker, DescriptionList, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Divider, DrawerContent,
  Field, FileUpload, Grid, Heading, IconButton, Inline, InputGroup, Menu, MenuContent, MenuItem, MenuSeparator, MenuSub, MenuSubTrigger, MenuTrigger, Meter, MultiSelect,
  NumberField, Pagination, PasswordField, Progress, Select, RangeSlider, Skeleton, Slider, Spinner, Stack, Switch, Tab, TabList, TabPanel, Table, Tabs, Text,
  List, ListItem, Radio, RadioGroup, Stat, Textarea, TextField, TextLink, CopyButton, SearchField,
} from "@opentf/afw-ui";

export const metadata = { title: "UI Kit variants" };

const PEOPLE = ["Ada Lovelace", "Alan Turing", "Grace Hopper", "Linus Torvalds"];
const SAYS = "The invoice is on its way and should reach you by Friday. If it does not, tell us and we will send another one the same day.".split(" ");
const MESSAGES = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, from: PEOPLE[i % 4], text: SAYS.slice(0, 4 + ((i * 7) % 21)).join(" ") }));
const ORDERS = Array.from({ length: 10000 }, (_, i) => ({ id: `ORD-${i + 1}`, customer: PEOPLE[(i * 3) % 4], note: SAYS.slice(0, 3 + ((i * 5) % 14)).join(" "), total: (i * 7919) % 5000, status: i % 3 ? "Paid" : "Due" }));
const TONES = ["neutral", "accent", "info", "success", "warning", "danger"];
const VARIANTS = ["filled", "soft", "outline", "ghost", "link"];
const title = (s) => s[0].toUpperCase() + s.slice(1);
const INVOICES = [
  { id: "INV-1042", customer: "Northwind Traders", due: "12 Jan 2027", amount: "$4,200.00", status: "Paid", tone: "success" },
  { id: "INV-1041", customer: "Blue Yonder", due: "4 Jan 2027", amount: "$980.50", status: "Due soon", tone: "warning" },
  { id: "INV-1040", customer: "Fabrikam", due: "18 Dec 2026", amount: "$12,300.00", status: "Overdue", tone: "danger" },
  { id: "INV-1039", customer: "Contoso", due: "10 Dec 2026", amount: "$640.00", status: "Draft", tone: "neutral" },
];

function Booking() {
  let step = $state(2);
  const steps = [{ label: "Dates", description: "4 to 7 January" }, { label: "Guests", description: "Up to 6 people" }, { label: "Extras" }, { label: "Payment" }];
  return (
    <Stack>
      <Stepper label="Booking" step={step} steps={steps} onStepChange={(n) => (step = n)} />
      <Inline>
        <Button variant="outline" disabled={step === 1} onclick={() => (step -= 1)}>Back</Button>
        <Button variant="filled" disabled={step > steps.length} onclick={() => (step += 1)}>{step >= steps.length ? "Finish" : "Next"}</Button>
      </Inline>
    </Stack>
  );
}

function SignInCode() {
  let code = $state("");
  let said = $state("");
  return (
    <Grid min="17rem">
      <Field label="Code" description="We sent it to your phone." error={said === "no" ? "That code isn't right. Try again." : undefined}>
        <OtpField value={code} onValueChange={(v) => { code = v; said = ""; }} onComplete={(v) => (said = v === "123456" ? "yes" : "no")} />
      </Field>
      <Field label="Backup code" description="Four letters or digits."><OtpField length={4} letters autocomplete="off" /></Field>
      <Field label="Disabled"><OtpField value="428" disabled /></Field>
      {said === "yes" ? <Alert tone="success">You're signed in.</Alert> : null}
    </Grid>
  );
}

function FileMenus() {
  let files = $state(["Report.pdf", "Budget.xlsx", "Photo.jpg"]);
  let said = $state("");
  return (
    <Stack>
      <Grid min="11rem">
        {files.map((f) => (
          <ContextMenu key={f} label={f}>
            <ContextMenuTrigger tabindex="0" role="group" aria-label={f}><Card>{f}</Card></ContextMenuTrigger>
            <MenuContent>
              <MenuItem onSelect={() => (said = `Opened ${f}`)}>Open</MenuItem>
              <MenuSub>
                <MenuSubTrigger>Copy as</MenuSubTrigger>
                <MenuContent><MenuItem onSelect={() => (said = `Copied ${f}`)}>Name</MenuItem><MenuItem>Link</MenuItem></MenuContent>
              </MenuSub>
              <MenuSeparator />
              <MenuItem tone="danger" onSelect={() => (files = files.filter((x) => x !== f))}>Delete</MenuItem>
            </MenuContent>
          </ContextMenu>
        ))}
      </Grid>
      <Text tone="muted">{said || "Nothing chosen yet."}</Text>
    </Stack>
  );
}

const FOLDER = "M2 4.5h4l1.5 1.5H14v6.5H2z";
const PAGE = "M4 2.5h5L12 5.5v8H4zM9 2.5v3h3";
const PERMISSIONS = [
  { id: "billing", label: "Billing", children: [{ id: "invoices", label: "See invoices" }, { id: "refunds", label: "Give refunds" }, { id: "plan", label: "Change the plan", disabled: true }] },
  { id: "team", label: "Team", children: [{ id: "invite", label: "Invite people" }, { id: "remove", label: "Remove people" }] },
  { id: "logs", label: "Read the logs" },
];

function Trees() {
  let files = $state([
    { id: "src", label: "src", children: [{ id: "components", label: "components", children: [{ id: "tree", label: "TreeView.jsx" }, { id: "menu", label: "Menu.jsx" }] }, { id: "app", label: "app.jsx" }] },
    { id: "remote", label: "remote", hasChildren: true },
    { id: "readme", label: "README.md" },
  ]);
  let file = $state("app");
  let allowed = $state(["invoices", "plan", "invite", "remove"]);
  let tries = 0;
  let made = 0;
  const load = async (item) => {
    await new Promise((r) => setTimeout(r, 900));
    if (tries++ === 0) throw new Error("offline");
    files = updateTreeItem(files, item.id, { children: [{ id: "photos", label: "photos.zip" }, { id: "notes", label: "notes.txt" }] });
  };
  return (
    <Grid min="17rem">
      <Stack>
        <TreeView
          label="Files" items={files} selected={file} onSelectedChange={(id) => (file = id)} defaultExpanded={["src"]} loadChildren={load}
          renderItem={(item) => <Inline gap="xs" wrap={false}><Icon d={item.children || item.hasChildren ? FOLDER : PAGE} /><span>{item.label}</span></Inline>}
        />
        <Inline>
          <Button size="sm" variant="outline" onclick={() => (files = updateTreeItem(files, "src", (x) => ({ children: [...x.children, { id: `new-${++made}`, label: `untitled-${made}.js` }] })))}>Add to src</Button>
          <Button size="sm" variant="outline" onclick={() => (files = updateTreeItem(files, file, (x) => ({ label: `${x.label} (edited)` })))}>Rename selected</Button>
          <Button size="sm" variant="outline" tone="danger" onclick={() => (files = updateTreeItem(files, file, null))}>Remove selected</Button>
        </Inline>
      </Stack>
      <Stack>
        <TreeView label="Permissions" multiple items={PERMISSIONS} selected={allowed} onSelectedChange={(ids) => (allowed = ids)} defaultExpanded={["billing", "team"]} />
        <Text tone="muted">{allowed.join(", ") || "Nothing allowed"}</Text>
      </Stack>
    </Grid>
  );
}

function Icon({ d }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d={d} /></svg>
  );
}
const CLOSE = "M4 4l8 8M12 4l-8 8";
const PLUS = "M8 3v10M3 8h10";
const SEARCH = "M11 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM10 10l3.5 3.5";
const PHOTO = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#1d5fbf"/><circle cx="20" cy="15" r="7" fill="#fff"/><path d="M6 40a14 14 0 0 1 28 0" fill="#fff"/></svg>');

const BILLS = [
  { id: "INV-1042", customer: "Northwind Traders", amount: 1250, due: "2026-12-30", status: "Paid" },
  { id: "INV-1043", customer: "Acme", amount: 90.5, due: "2026-11-15", status: "Overdue" },
  { id: "INV-1044", customer: "Ølund & Co", amount: 7800, due: "2027-01-12", status: "Draft" },
  { id: "INV-1045", customer: "contoso", amount: 420, due: "2026-12-24", status: "Paid" },
  { id: "INV-998", customer: "Zephyr", amount: 2310, due: "2026-10-01", status: "Overdue" },
];
const INVOICE_TONES = { Paid: "success", Overdue: "danger", Draft: "neutral" };
const INVOICE_COLUMNS = [
  { key: "id", label: "Invoice", sortable: true },
  { key: "customer", label: "Customer", sortable: true },
  { key: "amount", label: "Amount", type: "number", sortable: true, cell: (row) => `$${row.amount.toLocaleString("en", { minimumFractionDigits: 2 })}` },
  { key: "due", label: "Due", type: "date", sortable: true },
  { key: "status", label: "Status", sortable: true, cell: (row) => <Badge tone={INVOICE_TONES[row.status]}>{row.status}</Badge> },
];

// Stands in for your server: a file named "fail…" loses its connection the first time.
function UploadDemo() {
  let files = $state([]);
  let states = $state({});
  const set = (file, state) => (states = { ...states, [file.name]: state });
  const send = (file, retry = false) => {
    let progress = 0;
    const timer = setInterval(() => {
      progress += 7;
      if (!retry && file.name.startsWith("fail") && progress > 50) {
        clearInterval(timer);
        set(file, { error: "The connection was lost" });
      } else if (progress >= 100) {
        clearInterval(timer);
        set(file, { done: true });
      } else set(file, { progress });
    }, 150);
  };
  return (
    <Field label="Receipts" description="PDF or image. Nothing leaves this page.">
      <FileUpload multiple accept="image/*,.pdf" maxSize={5_000_000} maxFiles={4} value={files} status={(f) => states[f.name]} onRetry={(f) => send(f, true)}
        onValueChange={(next) => {
          for (const f of next) if (!files.includes(f)) send(f);
          files = next;
        }} />
    </Field>
  );
}

const SKILLS = ["Accessibility", "CSS", "Design", "Go", "HTML", "JavaScript", "Python", "Rust", "Testing", "TypeScript"];
const MANY_BILLS = Array.from({ length: 38 }, (_, i) => ({ ...BILLS[i % 5], id: `INV-${1042 + i}`, amount: BILLS[i % 5].amount + i * 37 }));

function ConfirmDemo() {
  let said = $state("Nothing asked yet.");
  let failed = false;
  const ask = async (options) => {
    said = (await confirm(options)) ? `Yes to "${options.title}"` : `No to "${options.title}"`;
  };
  // Stands in for your server: the first try fails.
  const remove = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    failed = !failed;
    if (failed) throw new Error("The server is not answering, so nothing was deleted. Check your connection.");
  };
  const project = { title: "Delete this project?", description: "Its pages and history are removed.", confirmLabel: "Delete", tone: "danger" };
  return (
    <Inline gap="sm">
      <Button tone="danger" data-ask="delete" onclick={() => { ask(project); }}>Delete</Button>
      <Button tone="danger" data-ask="slow" onclick={() => { ask({ ...project, onConfirm: remove }); }}>Slow delete</Button>
      <Divider orientation="vertical" />
      <Button data-ask="publish" onclick={() => { ask({ title: "Publish this post now?", confirmLabel: "Publish" }); }}>Publish</Button>
      <Text tone="muted" size="sm">{said}</Text>
      <Confirmer />
    </Inline>
  );
}

function TogglesDemo() {
  let view = $state("list");
  let marks = $state(["bold"]);
  return (
    <Inline gap="sm">
      {["sm", "md", "lg"].map((size) => (
        <ToggleGroup key={size} label="View" size={size} value={view} onValueChange={(v) => (view = v)}>
          <ToggleItem value="list">List</ToggleItem>
          <ToggleItem value="grid">Grid</ToggleItem>
          <ToggleItem value="map" disabled>Map</ToggleItem>
        </ToggleGroup>
      ))}
      <ToggleGroup label="Format" multiple value={marks} onValueChange={(v) => (marks = v)}>
        <ToggleItem value="bold" label="Bold"><strong>B</strong></ToggleItem>
        <ToggleItem value="italic" label="Italic"><em>I</em></ToggleItem>
        <ToggleItem value="strike" label="Strikethrough"><s>S</s></ToggleItem>
      </ToggleGroup>
      <Text tone="muted" size="sm">{`${view}, ${marks.join(" and ") || "no format"}`}</Text>
    </Inline>
  );
}

const FILTERS = ["Status: Paid", "Status: Overdue", "Customer: Fabrikam", "Due this month"];
function SearchDemo() {
  const PEOPLE = ["Ada Lovelace", "Alan Turing", "Grace Hopper", "Katherine Johnson", "Linus Torvalds"];
  let found = $state(PEOPLE);
  let busy = $state(false);
  let timer = 0;
  const search = (text) => {
    clearTimeout(timer);
    busy = true;
    timer = setTimeout(() => {
      found = PEOPLE.filter((p) => p.toLowerCase().includes(text.toLowerCase()));
      busy = false;
    }, 500);
  };
  return (
    <Stack>
      <SearchField aria-label="Search people" placeholder="Search people" onSearch={search} loading={busy} />
      <Text aria-live="polite">{found.length ? found.join(", ") : "Nobody by that name."}</Text>
      <Inline gap="sm">
        <CopyButton text={() => found.join("\n")} label="Copy the names" showLabel variant="outline" />
        <CopyButton text={() => found.join("\n")} label="Copy the names" />
      </Inline>
    </Stack>
  );
}

function ChipsDemo() {
  let filters = $state(FILTERS);
  return (
    <Stack gap="sm">
      <Inline gap="sm">
        <ChipGroup label="Filters">
          {filters.map((f) => <Chip key={f} onRemove={() => (filters = filters.filter((x) => x !== f))}>{f}</Chip>)}
        </ChipGroup>
        <Button size="sm" variant="link" onclick={() => (filters = FILTERS)}>Reset</Button>
      </Inline>
      {["soft", "filled", "outline"].map((v) => (
        <Inline key={v} gap="sm">{TONES.map((t) => <Chip key={t} variant={v} tone={t} onRemove={() => {}}>{title(t)}</Chip>)}</Inline>
      ))}
      <Inline gap="sm">
        <Chip size="sm">Small</Chip>
        <Chip start={<Avatar name="Asha Rao" size="xs" />} onRemove={() => {}}>Asha Rao</Chip>
        <Chip disabled onRemove={() => {}}>Locked</Chip>
      </Inline>
    </Stack>
  );
}

// The page sorts and pages here, as a server would.
function DataTableDemo() {
  let selected = $state(["INV-1043"]);
  let state = $state("rows");
  let sort = $state({ key: "id", direction: "ascending" });
  let page = $state(1);
  let size = $state(5);
  let gone = $state([]);
  const all = $derived(MANY_BILLS.filter((b) => !gone.includes(b.id)).sort((a, b) => (sort.direction === "ascending" ? 1 : -1) * (a[sort.key] > b[sort.key] ? 1 : a[sort.key] < b[sort.key] ? -1 : 0)));
  const rows = $derived(state === "rows" ? all.slice((page - 1) * size, page * size) : []);
  const reload = () => { state = "loading"; setTimeout(() => (state = "rows"), 1200); };
  return (
    <Stack>
      <Inline gap="sm">
        <Button size="sm" onclick={() => (state = "rows")}>Rows</Button>
        <Button size="sm" onclick={() => (state = "loading")}>Loading</Button>
        <Button size="sm" onclick={() => (state = "empty")}>Empty</Button>
        <Button size="sm" onclick={() => (state = "error")}>Error</Button>
      </Inline>
      <DataTable
        caption="Invoices"
        rows={rows}
        columns={INVOICE_COLUMNS}
        sort={sort}
        onSortChange={(next) => { sort = next; page = 1; }}
        loading={state === "loading"}
        loadingRows={size}
        error={state === "error" ? "Couldn't load invoices." : null}
        onRetry={reload}
        empty={<EmptyState title="No invoices yet" description="Invoices you send show up here." />}
        selectable
        selected={selected}
        onSelectedChange={(keys) => (selected = keys)}
        actions={(keys) => <Button size="sm" tone="danger" variant="soft" onclick={() => { gone = [...gone, ...keys]; selected = []; page = 1; }}>Delete</Button>}
        columnMenu
      />
      <Pagination page={page} pageCount={Math.max(1, Math.ceil(all.length / size))} onPageChange={(p) => (page = p)} pageSize={size} pageSizes={[5, 10, 25]} onPageSizeChange={(s, p) => { size = s; page = p; }} />
    </Stack>
  );
}

function Section({ title, note, children }) {
  return (
    <section style="display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; justify-items: stretch">
      <Heading level={2} size="lg">{title}</Heading>
      {note ? <Text tone="muted" size="sm">{note}</Text> : null}
      {children}
    </section>
  );
}

export default function Variants() {
  let jump = $state(undefined);
  let grip = $state(true);
  let theme = $state("light");
  let saving = $state(false);
  let sent = $state(35);
  let topics = $state(["billing"]);
  let failed = $state(true);
  let plan = $state("team");
  let report = $state(null);

  const save = () => {
    saving = true;
    setTimeout(() => (saving = false), 4000);
  };

  return (
    <div
      data-theme={theme}
      style="background: var(--afw-ui-canvas); color: var(--afw-ui-ink); font-family: var(--afw-ui-font); padding: 24px; border-radius: 12px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 40px; max-width: 860px"
    >
      <Inline justify="between">
        <div>
          <Heading level={1}>Variants and status</Heading>
          <Text tone="muted" size="sm">See also the <TextLink href="/ui-kit">component demo</TextLink>, a <TextLink href="/ui-kit/form">form</TextLink>, a <TextLink href="/ui-kit/navbar">navigation bar</TextLink>, the <TextLink href="/ui-kit/shell">sidebar</TextLink>, and the kit in <TextLink href="/ui-kit/languages">other languages</TextLink>.</Text>
        </div>
        <Switch checked={theme === "dark"} onCheckedChange={(on) => (theme = on ? "dark" : "light")}>Dark mode</Switch>
      </Inline>

      <Section title="Spinner" note="A weave: two parts stretch into bars and draw themselves into the next corner.">
        <Inline gap="lg">
          <Spinner size="sm" />
          <Spinner />
          <Spinner size="lg" />
          <Spinner label="Loading the report" style="font-size: 72px" />
        </Inline>
        <Inline gap="lg">
          {TONES.map((t) => <Spinner key={t} tone={t} size="lg" label={`Loading, ${t}`} />)}
        </Inline>
        <Inline>
          <Button variant="filled" loading={saving} onclick={save}>{saving ? "Saving…" : "Save changes"}</Button>
          <Button variant="soft" loading>Loading</Button>
          <Button variant="outline" loading>Loading</Button>
          <Button variant="filled" tone="danger" loading>Deleting…</Button>
        </Inline>
      </Section>

      <Section title="Buttons" note="Variant says how loud, tone says what it means.">
        {VARIANTS.map((v) => (
          <Inline key={v} gap="sm">
            <span style="inline-size: 64px; font-size: 13px">{v}</span>
            {TONES.map((t) => <Button key={t} variant={v} tone={t}>{title(t)}</Button>)}
          </Inline>
        ))}
        <Inline gap="sm">
          <Button variant="filled" size="sm">Small</Button>
          <Button variant="filled">Medium</Button>
          <Button variant="filled" size="lg">Large</Button>
          <Button variant="filled" disabled>Disabled</Button>
          <Button href="/ui-kit" variant="outline">A real link</Button>
        </Inline>
      </Section>

      <Section title="Icon buttons">
        <Inline gap="sm">
          {["filled", "soft", "outline", "ghost"].map((v) => <IconButton key={v} label={`Add, ${v}`} variant={v}><Icon d={PLUS} /></IconButton>)}
          <IconButton label="Remove" variant="soft" tone="danger"><Icon d={CLOSE} /></IconButton>
          <IconButton label="Close, small" size="sm"><Icon d={CLOSE} /></IconButton>
          <IconButton label="Close, large" size="lg"><Icon d={CLOSE} /></IconButton>
          <IconButton label="Adding" variant="filled" loading><Icon d={PLUS} /></IconButton>
        </Inline>
      </Section>

      <Section title="Toggle group" note="One of several, or several with multiple. Arrow keys move in the first three.">
        <TogglesDemo />
      </Section>

      <Section title="Chips" note="Remove one with the keyboard: focus goes to the next.">
        <ChipsDemo />
      </Section>

      <Section title="Search and copy" note="The search runs when you stop typing. Try Enter and Esc.">
        <SearchDemo />
      </Section>

      <Section title="Dialog sizes">
        <Inline gap="sm">
          {[["sm", "Small"], ["md", "Medium"], ["lg", "Large"], ["full", "Full screen"]].map(([size, name]) => (
            <Dialog key={size}>
              <DialogTrigger>{name}</DialogTrigger>
              <DialogContent size={size}>
                <DialogTitle>Release notes</DialogTitle>
                <Text>Lists have icons and groups, tabs can stand in a column, and every part takes your own classes.</Text>
                <Inline justify="end"><DialogClose variant="filled" tone="accent">Done</DialogClose></Inline>
              </DialogContent>
            </Dialog>
          ))}
        </Inline>
      </Section>

      <Section title="Buttons that open and close">
        <Inline gap="sm">
          <Dialog>
            <DialogTrigger variant="filled" tone="accent">Edit project</DialogTrigger>
            <DialogContent>
              <DialogTitle>Edit project</DialogTitle>
              <DialogDescription>Everyone on the team sees the new name.</DialogDescription>
              <Inline justify="end" gap="sm">
                <DialogClose variant="ghost">Cancel</DialogClose>
                <DialogClose variant="filled" tone="accent" value="save">Save</DialogClose>
              </Inline>
            </DialogContent>
          </Dialog>
          <Dialog>
            <DialogTrigger>Long dialog</DialogTrigger>
            <DialogContent>
              <DialogTitle>Terms of service</DialogTitle>
              {Array.from({ length: 24 }, (_, i) => <Text key={i}>{`${i + 1}. You keep your work, we keep it safe, and either of us can end this with a month's notice.`}</Text>)}
              <DialogClose variant="filled" tone="accent">Agree</DialogClose>
            </DialogContent>
          </Dialog>
          <Popover>
            <PopoverTrigger variant="soft">Share</PopoverTrigger>
            <PopoverContent aria-label="Share" role="group"><Text>Anyone with the link can view.</Text><PopoverClose variant="soft" size="sm">Done</PopoverClose></PopoverContent>
          </Popover>
        </Inline>
      </Section>

      <Section title="Arrows" note="With arrow, a popover or a tooltip points at its button.">
        <Inline>
          {["bottom-start", "bottom", "top", "right", "left"].map((side) => (
            <Popover key={side}>
              <PopoverTrigger variant="outline">{side}</PopoverTrigger>
              <PopoverContent arrow placement={side} aria-label="Sharing" role="group"><Text>Anyone with the link can view.</Text></PopoverContent>
            </Popover>
          ))}
          <Tooltip arrow content="Copies the link"><Button variant="soft">Hover me</Button></Tooltip>
        </Inline>
      </Section>

      <Section title="Resizable panels" note="Drag a line, use the arrow keys, or click it for − and + buttons. Enter closes and opens Files.">
        <Stack gap="sm">
        <Switch checked={grip} onCheckedChange={(on) => (grip = on)}>Show the grip</Switch>
        <ResizablePanels style="block-size: 20rem">
          <ResizablePanel defaultSize={25} minSize="8rem" collapsible label="Files" style="padding: 12px"><Stack gap="xs"><Text weight="bold">Files</Text><Text size="sm">invoice.pdf</Text><Text size="sm">notes.md</Text></Stack></ResizablePanel>
          <ResizeHandle grip={grip} />
          <ResizablePanel minSize={30}>
            <ResizablePanels direction="column">
              <ResizablePanel label="Editor" style="padding: 12px"><Text>Editor</Text></ResizablePanel>
              <ResizeHandle grip={grip} />
              <ResizablePanel defaultSize={35} style="padding: 12px"><Text>Terminal</Text></ResizablePanel>
            </ResizablePanels>
          </ResizablePanel>
        </ResizablePanels>
        </Stack>
      </Section>

      <Section title="Virtual list" note="10,000 messages of different heights. Only the ones near the view are drawn.">
        <Stack gap="sm">
          <Inline>
            <Button size="sm" onclick={() => (jump = jump === 4999 ? 0 : 4999)}>{jump === 4999 ? "Back to the first" : "Go to message 5,000"}</Button>
          </Inline>
          <VirtualList label="Messages" items={MESSAGES} itemKey="id" height="18rem" showIndex={jump} renderItem={(m) => (
            <div style="display: flex; gap: 12px; padding: 10px 14px; border-block-end: 1px solid var(--afw-ui-line)">
              <Avatar name={m.from} size="sm" />
              <div style="min-inline-size: 0"><Text weight="bold" size="sm">{m.from} · {m.id.toLocaleString("en")}</Text><Text size="sm">{m.text}</Text></div>
            </div>
          )} />
        </Stack>
      </Section>

      <Section title="Breadcrumbs" note="Make the window narrow: the middle pages move behind the … button.">
        <Breadcrumbs items={["Workspace", "Customers", "Northwind Traders", "Orders", "2026", "Order 1042"].map((label, i) => ({ label, href: `/ui-kit/variants?at=${i}` }))} />
      </Section>

      <Section title="Avatars" note="The last one's picture fails to load, so it shows initials.">
        <Inline gap="sm">
          {["xs", "sm", "md", "lg", "xl"].map((s) => <Avatar key={s} size={s} name="Ada Lovelace" />)}
          <Avatar size="lg" name="Grace Hopper" src={PHOTO} />
          <Avatar size="lg" name="Northwind Traders" shape="square" tone="accent" />
          <Avatar size="lg" name="Alan Turing" tone="success" src="/no-such-picture.jpg" />
        </Inline>
      </Section>

      <Section title="Drawer" note="A dialog along an edge. Esc, a press outside, or a swipe on a touch screen closes it.">
        <Inline gap="sm">
          {["start", "end", "top", "bottom"].map((side) => (
            <Dialog key={side}>
              <DialogTrigger>{title(side)}</DialogTrigger>
              <DrawerContent side={side}>
                <DialogTitle>Filters</DialogTitle>
                <DialogDescription>Choose which invoices to show.</DialogDescription>
                <Checkbox checked>Paid</Checkbox>
                <Checkbox>Overdue</Checkbox>
                <DialogClose>Done</DialogClose>
              </DrawerContent>
            </Dialog>
          ))}
        </Inline>
      </Section>

      <Section title="Confirm" note="Slow delete fails the first time, so you can try again.">
        <ConfirmDemo />
      </Section>

      <Section title="Data table" note="Click a header to sort, and again to reverse it.">
        <DataTableDemo />
      </Section>

      <Section title="Long data table" note="10,000 orders. Scroll, sort, select all, or resize a column: only the rows near the view are drawn.">
        <DataTable caption="Orders" hideCaption rows={ORDERS} virtual maxHeight="22rem" variant="striped" selectable columnMenu columns={[
          { key: "id", label: "Order", sortable: true },
          { key: "customer", label: "Customer", sortable: true },
          { key: "note", label: "Note", width: 220 },
          { key: "total", label: "Total", type: "number", sortable: true, cell: (o) => `$${o.total.toLocaleString("en")}` },
          { key: "status", label: "Status", sortable: true, cell: (o) => <Badge tone={o.status === "Paid" ? "success" : "warning"}>{o.status}</Badge> },
        ]} />
      </Section>

      <Section title="Badges">
        {["soft", "filled", "outline"].map((v) => (
          <Inline key={v} gap="sm">{TONES.map((t) => <Badge key={t} variant={v} tone={t}>{title(t)}</Badge>)}</Inline>
        ))}
        <Inline gap="sm">
          <Badge tone="success" dot>Active</Badge>
          <Badge tone="warning" dot>Paused</Badge>
          <Badge tone="danger" variant="filled" size="sm">12</Badge>
        </Inline>
      </Section>

      <Section title="Alerts">
        {failed ? (
          <Alert tone="danger" title="Payment failed" onDismiss={() => (failed = false)} actions={<Button size="sm" variant="outline" tone="danger">Update card</Button>}>
            The card ending in 4242 was declined. Update it to keep your plan.
          </Alert>
        ) : (
          <div><Button size="sm" onclick={() => (failed = true)}>Show the alert again</Button></div>
        )}
        <Alert tone="success" title="Domain verified">Your site is live at example.com.</Alert>
        <Alert tone="warning" variant="outline" title="Storage is almost full">You have used 9.2 GB of 10 GB.</Alert>
        <Alert tone="info" variant="filled">Maintenance is planned for Sunday, 02:00 to 03:00 UTC.</Alert>
      </Section>

      <Section title="Progress and meters">
        <Progress label="Uploading report.pdf" value={sent} />
        <Inline gap="sm">
          <Button size="sm" onclick={() => (sent = Math.max(0, sent - 15))}>Less</Button>
          <Button size="sm" onclick={() => (sent = Math.min(100, sent + 15))}>More</Button>
        </Inline>
        <Progress label="Files checked" value={3} max={8} valueText="3 of 8 files" tone="success" size="lg" />
        <Progress label="Preparing the export" size="sm" />
        <Meter label="Storage, plenty left" value={30} low={60} high={85} optimum={0} />
        <Meter label="Storage, filling up" value={72} low={60} high={85} optimum={0} />
        <Meter label="Storage, almost full" value={94} low={60} high={85} optimum={0} />
      </Section>

      <Section title="Skeleton and empty state">
        <Grid min="16rem">
          <Card>
            <Inline nowrap>
              <Skeleton shape="circle" />
              <div style="flex: 1"><Skeleton lines={2} /></div>
            </Inline>
            <Skeleton shape="block" />
          </Card>
          <EmptyState title="No invoices yet" description="Invoices you send to customers show up here.">
            <Button variant="filled">Create invoice</Button>
          </EmptyState>
        </Grid>
      </Section>

      <Section title="Description list" note="Beside, in a narrow card, as totals, and in columns.">
        <DescriptionList variant="line">
          <div><dt>Customer</dt><dd>Northwind Traders</dd></div>
          <div><dt>Status</dt><dd><Badge tone="success">Paid</Badge></dd></div>
          <div><dt>Contacts</dt><dd>ada@example.com</dd><dd>grace@example.com</dd></div>
        </DescriptionList>
        <Grid min="15rem">
          <Card><DescriptionList><div><dt>Plan</dt><dd>Team</dd></div><div><dt>Renews</dt><dd>2 January 2027</dd></div></DescriptionList></Card>
          <Card><DescriptionList align="end"><div><dt>Subtotal</dt><dd>$1,200.00</dd></div><div><dt>Tax</dt><dd>$216.00</dd></div><div><dt>Total</dt><dd><strong>$1,416.00</strong></dd></div></DescriptionList></Card>
        </Grid>
        <Card><DescriptionList columns={{ sm: 3 }}><div><dt>Issued</dt><dd>3 December 2026</dd></div><div><dt>Due</dt><dd>2 January 2027</dd></div><div><dt>Terms</dt><dd>30 days</dd></div></DescriptionList></Card>
      </Section>

      <Section title="Stepper" note="Finished steps go back. Make the window narrow to see only the current label.">
        <Booking />
        <Stepper label="Import" orientation="vertical" step={3} steps={[{ label: "Upload a file", description: "contacts.csv, 412 rows" }, { label: "Match columns", error: "Two columns have no match" }, { label: "Review" }, { label: "Import" }]} />
      </Section>

      <Section title="One-time code" note="Paste 123-456, or type it. 123456 is accepted, anything else is refused.">
        <SignInCode />
      </Section>

      <Section title="Context menu" note="Right-click a file, hold a finger on it, or focus it and press Shift+F10.">
        <FileMenus />
      </Section>

      <Section title="Tree view" note="Arrow keys move, open and close. Remote fails the first time, so you can try again.">
        <Trees />
      </Section>

      <Section title="Tables">
        {["line", "striped", "grid"].map((v) => (
          <Table key={v} caption={`Invoices, ${v}`} variant={v}>
            <thead>
              <tr><th scope="col">Invoice</th><th scope="col">Customer</th><th scope="col">Due</th><th scope="col">Status</th><th scope="col" data-align="end">Amount</th></tr>
            </thead>
            <tbody>
              {INVOICES.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.id}</th><td>{r.customer}</td><td>{r.due}</td><td><Badge tone={r.tone}>{r.status}</Badge></td><td data-align="end">{r.amount}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ))}
      </Section>

      <Section title="Cards">
        <Grid min="11rem">
          {["outline", "raised", "filled", "plain"].map((v) => (
            <Card key={v} variant={v}><h3>{title(v)}</h3><p>4,210 requests today.</p></Card>
          ))}
        </Grid>
      </Section>

      <Section title="Fields">
        <Grid min="16rem">
          <Stack>
            <Field label="Name"><TextField placeholder="Outline, the default" /></Field>
            <Field label="Plan"><Select><option>Team</option><option>Enterprise</option></Select></Field>
          </Stack>
          <Stack>
            <Field label="Name"><TextField variant="filled" placeholder="Filled" /></Field>
            <Field label="Notes"><Textarea variant="filled" placeholder="Anything we should know" /></Field>
          </Stack>
        </Grid>
        <Grid min="16rem">
          <Field label="Search"><InputGroup start={<Icon d={SEARCH} />}><TextField type="search" placeholder="Invoice or customer" /></InputGroup></Field>
          <Field label="Amount"><InputGroup start="$" end="USD"><TextField inputmode="decimal" value="120.00" /></InputGroup></Field>
          <Field label="Password"><PasswordField autocomplete="new-password" value="correct horse" /></Field>
          <Field label="Site" error="That address is taken"><InputGroup start="https://"><TextField value="acme" /></InputGroup></Field>
        </Grid>
        <Grid min="16rem">
          <Field label="Skills" description="Type to filter. Backspace removes the last one."><MultiSelect options={SKILLS} defaultValue={["CSS", "Rust"]} /></Field>
          <Field label="Labels" description="Type anything and press Enter."><MultiSelect allowCustomValue options={["bug", "feature", "docs"]} defaultValue={["docs"]} variant="filled" /></Field>
          <Field label="Reviewers" error="Pick up to 2"><MultiSelect max={2} placeholder="Choose people" options={["Ada", "Grace", "Linus", "Margaret"]} /></Field>
          <Field label="Locked"><MultiSelect disabled options={SKILLS} defaultValue={["Go", "HTML"]} /></Field>
        </Grid>
        <Grid min="16rem">
          <Field label="Seats" description="From 1 to 50. Hold a button to go faster."><NumberField min={1} max={50} value={5} /></Field>
          <Field label="Price"><NumberField step={0.5} min={0} start="$" end="USD" value={12.5} /></Field>
          <Field label="Weight" error="Enter 30 kg or less"><NumberField variant="filled" max={30} end="kg" value={42} /></Field>
          <Field label="Locked"><NumberField disabled value={3} /></Field>
        </Grid>
        <Grid min="16rem">
          <Field label="Volume"><Slider value={40} format={(n) => `${n}%`} /></Field>
          <Field label="Budget"><Slider min={0} max={5000} step={50} value={1200} format={(n) => `$${n.toLocaleString("en")}`} /></Field>
          <Field label="Opacity"><Slider max={1} step={0.05} value={0.8} showValue={false} /></Field>
          <Field label="Locked"><Slider value={70} disabled /></Field>
          <Field label="Price per night" description="Drag either thumb, or press the track."><RangeSlider max={500} step={10} value={[120, 340]} format={(n) => `$${n}`} /></Field>
          <Field label="Hours"><RangeSlider max={24} value={[9, 17]} format={(n) => `${n}:00`} /></Field>
          <Field label="Age" error="Choose a smaller range"><RangeSlider value={[18, 90]} /></Field>
          <Field label="Fixed"><RangeSlider value={[30, 60]} disabled /></Field>
        </Grid>
        <Grid min="16rem">
          <Field label="Due" description="Weekends can't be picked."><DatePicker defaultValue="2026-12-23" isDateDisabled={(d) => [0, 6].includes(new Date(d).getUTCDay())} /></Field>
          <Field label="Stay"><DateRangePicker defaultValue={{ start: "2026-12-23", end: "2027-01-04" }} /></Field>
          <Field label="Starts"><DateTimePicker defaultValue="2026-12-23T14:30" dayStart="08:00" dayEnd="18:00" /></Field>
          <Field label="Birthday" error="Enter your birthday"><DatePicker variant="filled" max="2026-12-24" /></Field>
          <Field label="Locked"><DatePicker disabled defaultValue="2026-12-23" /></Field>
        </Grid>
        <Calendar range months={2} />
        <Grid min="16rem">
          <UploadDemo />
          <Stack>
            <Field label="Avatar" error="Choose a picture"><FileUpload accept="image/*" /></Field>
            <Field label="Locked"><FileUpload disabled /></Field>
          </Stack>
        </Grid>
        <CheckboxGroup
          label="Notify me about"
          name="topics"
          value={topics}
          onValueChange={(v) => (topics = v)}
          description="Sent to your account email."
          error={topics.length ? undefined : "Choose at least one topic"}
        >
          <Checkbox value="billing">Billing</Checkbox>
          <Checkbox value="security">Security</Checkbox>
          <Checkbox value="news">Product news</Checkbox>
        </CheckboxGroup>
      </Section>

      <Section title="Numbers, lists and choice cards">
        <Grid columns={{ base: 1, sm: 3 }}>
          <Card><Stat label="Revenue" value="$48,200" change="12%" trend="up" description="than last month" /></Card>
          <Card><Stat label="Refunds" value="31" change="4" trend="down" tone="success" description="than last month" /></Card>
          <Card><Stat label="Open invoices" value="18" change="" trend="flat" description="since Monday" /></Card>
        </Grid>
        <Field label="Report"><DateRangePicker presets max={new Date().toLocaleDateString("sv")} value={report} onValueChange={(r) => (report = r)} /></Field>
        <RadioGroup label="Plan" variant="card" columns={3} value={plan} onValueChange={(v) => (plan = v)}>
          <Radio value="free" description="One project">Free</Radio>
          <Radio value="team" description="Up to 10 people">Team</Radio>
          <Radio value="company" description="No limits, and single sign-on">Company</Radio>
        </RadioGroup>
        <List label="Members" variant="outlined">
          {PEOPLE.map((name, i) => (
            <ListItem key={name} icon={<Avatar name={name} size="sm" />} title={name} description={`${name.split(" ")[0].toLowerCase()}@example.com`} meta={i ? "Member" : "Owner"} onSelect={() => {}}
              actions={<IconButton variant="ghost" size="sm" label={`Remove ${name}`}>×</IconButton>} />
          ))}
        </List>
      </Section>

      <Section title="Tabs, accordion and menu">
        <Tabs defaultValue="day" variant="segmented">
          <TabList aria-label="Range"><Tab value="day">Day</Tab><Tab value="week">Week</Tab><Tab value="month">Month</Tab></TabList>
          <TabPanel value="day"><p>182 requests.</p></TabPanel>
          <TabPanel value="week"><p>1,204 requests.</p></TabPanel>
          <TabPanel value="month"><p>5,310 requests.</p></TabPanel>
        </Tabs>
        <Accordion variant="boxed" type="single">
          <AccordionItem summary="Shipping" open>Ships in two working days.</AccordionItem>
          <AccordionItem summary="Returns">30 days, no questions asked.</AccordionItem>
        </Accordion>
        <div>
          <Menu>
            <MenuTrigger>Project</MenuTrigger>
            <MenuContent>
              <MenuItem>Rename</MenuItem>
              <MenuSeparator />
              <MenuItem tone="danger">Delete project</MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </Section>
    </div>
  );
}
