// UI kit demo: every @opentf/afw-ui component in the default theme, with mode and
// density switches. The kit sits on its own canvas so the playground's dark Tailwind
// chrome does not leak into it.
import "@opentf/afw-ui-theme";
import {
  Accordion, AccordionItem, Button, ButtonGroup, Checkbox, Combobox, CommandPalette,
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
  Field, Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem,
  MenuSeparator, MenuSub, MenuSubTrigger, MenuTrigger, Popover, PopoverClose, PopoverContent, PopoverTrigger,
  Radio, RadioGroup, Select, SplitButton, Switch, Tab, TabList, TabPanel, Tabs, Textarea, TextField,
  Toaster, toast, Tooltip,
  Code, CodeBlock, Heading, Kbd, Text, TextLink,
  Card, Container, DateTimePicker, Grid, QRCode, Stack, TimePicker, viewport,
} from "@opentf/afw-ui";

const LOGO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" rx="2" fill="#0a62d0"/><path d="M2.2 5.6 4 2.2l1.8 3.4" fill="none" stroke="#fff"/></svg>')}`;

export const metadata = { title: "UI Kit" };

export default function UiKit() {
  let theme = $state("light");
  let density = $state("comfortable");
  let searching = $state(false);
  let grid = $state(true);
  let sort = $state("name");
  let email = $state("");
  let touched = $state(false);
  let plan = $state("team");
  let saving = $state(false);
  const emailError = $derived(touched && !email.includes("@") ? "Enter an email address, like name@example.com" : "");

  const save = () => {
    saving = true;
    toast.promise(new Promise((resolve) => setTimeout(resolve, 1200)), { loading: "Saving the project…", success: "Project saved", error: "Not saved. Try again." }).then(() => (saving = false));
  };

  return (
    <div
      data-theme={theme}
      data-density={density}
      style="background: var(--afw-ui-canvas); color: var(--afw-ui-ink); font-family: var(--afw-ui-font); padding: 24px; border-radius: 12px; display: grid; gap: 28px; max-width: 760px"
    >
      <header style="display: flex; gap: 16px; align-items: center; flex-wrap: wrap; justify-content: space-between">
        <div>
          <h1 style="margin: 0; font-size: 22px">UI Kit</h1>
          <Text size="sm"><TextLink href="/ui-kit/variants">Variants, spinner and status components</TextLink></Text>
        </div>
        <div style="display: flex; gap: 16px; align-items: center; flex-wrap: wrap">
          <Switch checked={theme === "dark"} onCheckedChange={(on) => (theme = on ? "dark" : "light")}>Dark mode</Switch>
          <Field label="Density">
            <Select value={density} onValueChange={(v) => (density = v)}>
              <option value="compact">Compact</option>
              <option value="comfortable">Comfortable</option>
              <option value="spacious">Spacious</option>
            </Select>
          </Field>
        </div>
      </header>

      <section style="display: grid; gap: 12px">
        <h2 style="margin: 0; font-size: 16px">Actions</h2>
        <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center">
          <Button variant="primary" loading={saving} onclick={save}>Save changes</Button>
          <Button>Cancel</Button>
          <SplitButton menuLabel="More ways to publish" onSelect={() => toast("Published")} menu={<><MenuItem onSelect={() => toast("Scheduled")}>Schedule…</MenuItem><MenuItem onSelect={() => toast("Draft saved")}>Save as a draft</MenuItem></>}>Publish</SplitButton>
          <ButtonGroup label="History"><Button onclick={() => toast("Undone")}>Undo</Button><Button onclick={() => toast("Redone")}>Redo</Button></ButtonGroup>
          <Button onclick={() => (searching = true)}>Commands <Kbd>Ctrl+K</Kbd></Button>
          <CommandPalette open={searching} onOpenChange={(o) => (searching = o)} options={[
            { value: "save", label: "Save changes", group: "Project", onSelect: save },
            { value: "grid", label: "Show or hide the grid", group: "Project", onSelect: () => (grid = !grid) },
            { value: "form", label: "Book a room", description: "A form with every field", group: "Go to", href: "/ui-kit/form" },
            { value: "rtl", label: "Right to left", group: "Go to", href: "/ui-kit/rtl" },
          ]} />
          <Button variant="ghost">More</Button>
          <Tooltip content="Copy the share link to the clipboard">
            <button class="afw-ui-button" onclick={() => toast("Message archived", { action: { label: "Undo", onSelect: () => toast("Back in the inbox") } })}>Archive</button>
          </Tooltip>

          <Menu>
            <MenuTrigger>Actions</MenuTrigger>
            <MenuContent>
              <MenuItem shortcut="F2" onSelect={() => toast("Renamed")}>Rename</MenuItem>
              <MenuItem description="In the same folder" onSelect={() => toast("Duplicated")}>Duplicate</MenuItem>
              <MenuItem disabled>Archive</MenuItem>
              <MenuSub>
                <MenuSubTrigger>Export</MenuSubTrigger>
                <MenuContent>
                  <MenuItem onSelect={() => toast("Exported a PDF")}>PDF</MenuItem>
                  <MenuItem onSelect={() => toast("Exported plain text")}>Plain text</MenuItem>
                </MenuContent>
              </MenuSub>
              <MenuSeparator />
              <MenuCheckboxItem checked={grid} onCheckedChange={(v) => (grid = v)}>Show grid</MenuCheckboxItem>
              <MenuRadioGroup label="Sort by" value={sort} onValueChange={(v) => (sort = v)}>
                <MenuRadioItem value="name">Sort by name</MenuRadioItem>
                <MenuRadioItem value="date">Sort by date</MenuRadioItem>
              </MenuRadioGroup>
            </MenuContent>
          </Menu>

          <Popover>
            <PopoverTrigger>Filters</PopoverTrigger>
            <PopoverContent aria-label="Filters">
              <div style="display: grid; gap: 8px">
                <Checkbox>Only mine</Checkbox>
                <Checkbox checked>Include archived</Checkbox>
                <PopoverClose>Done</PopoverClose>
              </div>
            </PopoverContent>
          </Popover>

          <Dialog onOpenChange={(open, value) => !open && value === "delete" && toast("Project deleted", { tone: "danger" })}>
            <DialogTrigger>Delete project…</DialogTrigger>
            <DialogContent role="alertdialog">
              <DialogTitle>Delete this project?</DialogTitle>
              <DialogDescription>Its pages and history are removed. This can't be undone.</DialogDescription>
              <div style="display: flex; gap: 8px; justify-content: end">
                <DialogClose autofocus>Keep project</DialogClose>
                <DialogClose value="delete" class="afw-ui-button" data-variant="danger">Delete</DialogClose>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <p style="margin: 0; font-size: 13px; color: var(--afw-ui-muted)">
          Grid {grid ? "on" : "off"} · sorted by {sort}
        </p>
      </section>

      <section style="display: grid; gap: 12px">
        <h2 style="margin: 0; font-size: 16px">Tabs</h2>
        <Tabs defaultValue="overview">
          <TabList aria-label="Project">
            <Tab value="overview">Overview</Tab>
            <Tab value="activity">Activity</Tab>
            <Tab value="members" count={3}>Members</Tab>
            <Tab value="settings" disabled>Settings</Tab>
          </TabList>
          <TabPanel value="overview"><p>Arrow keys move between tabs; selection follows focus.</p></TabPanel>
          <TabPanel value="activity"><p>Hidden panels are hidden="until-found": try find-in-page for "deploy".</p><p>Last deploy: 2 hours ago.</p></TabPanel>
          <TabPanel value="members"><p>3 members.</p></TabPanel>
          <TabPanel value="settings"><p>Settings.</p></TabPanel>
        </Tabs>
        <Tabs defaultValue="general" orientation="vertical">
          <TabList aria-label="Settings">
            <Tab value="general">General</Tab>
            <Tab value="people" count={3}>People</Tab>
          </TabList>
          <TabPanel value="general"><p>Up and down move in a column of tabs.</p></TabPanel>
          <TabPanel value="people"><p>Three people.</p></TabPanel>
        </Tabs>
      </section>

      <section style="display: grid; gap: 16px">
        <h2 style="margin: 0; font-size: 16px">Form</h2>
        <Field label="Email" description="We only use it for receipts." error={emailError} required>
          <TextField name="email" type="email" autocomplete="email" value={email} onValueChange={(v) => (email = v)} onfocusout={() => (touched = true)} />
        </Field>
        <Field label="Country" description="Type to filter.">
          <Combobox
            name="country"
            placeholder="Choose a country"
            options={["Australia", "Brazil", "Canada", "France", "Germany", "India", "Japan", "Kenya", "Mexico", "Netherlands", "Singapore", "Spain", "Sweden", "United Kingdom", "United States"]}
          />
        </Field>
        <Field label="Notes">
          <Textarea name="notes" placeholder="Anything we should know" count={200} />
        </Field>
        <RadioGroup label="Plan" value={plan} onValueChange={(v) => (plan = v)} description="You can change it any time.">
          <Radio value="free">Free</Radio>
          <Radio value="team">Team</Radio>
          <Radio value="enterprise">Enterprise</Radio>
        </RadioGroup>
        <Field label="Alarm"><TimePicker defaultValue="07:45" /></Field>
        <Field label="Visit" description="Every half hour, 9 to 5."><TimePicker interval={30} min="09:00" max="17:00" /></Field>
        <Field label="Meeting"><DateTimePicker minuteStep={5} dayStart="08:00" dayEnd="18:00" /></Field>
        <Switch checked>Email alerts</Switch>
        <Switch size="lg" checked onLabel="" offLabel="" onIcon="✓" offIcon="✕">Open for bookings</Switch>
        <QRCode value="https://example.com/t/4821" label="Your ticket" logo={LOGO} />
        <Checkbox>I accept the terms</Checkbox>
      </section>

      <section style="display: grid; gap: 12px">
        <h2 style="margin: 0; font-size: 16px">Accordion</h2>
        <Accordion type="single">
          <AccordionItem summary="Shipping">Ships in two working days.</AccordionItem>
          <AccordionItem summary="Returns">30 days, no questions asked.</AccordionItem>
          <AccordionItem summary="Warranty">Two years on every part.</AccordionItem>
        </Accordion>
      </section>

      <section style="display: grid; gap: 12px">
        <h2 style="margin: 0; font-size: 16px">Typography</h2>
        <Heading level={3} size="display">Quarterly usage</Heading>
        <Heading level={3} size="3xl">Billing overview</Heading>
        <Heading level={3} size="2xl">Team members</Heading>
        <Heading level={4}>Invoices (h4, its default size)</Heading>
        <Text>
          Requests rose by a fifth on Tuesday after the export moved to the nightly queue. Read the{" "}
          <TextLink href="/ui-kit/shell">app shell demo</TextLink> or the{" "}
          <TextLink href="https://developer.mozilla.org/docs/Web/HTML/Element/p" external>paragraph reference</TextLink>.
        </Text>
        <Text tone="muted" size="sm">Updated hourly. Times are in your time zone.</Text>
        <Text tone="success" weight="semibold">All checks passed</Text>
        <Text tone="warning">Your plan renews in 3 days</Text>
        <Text tone="danger">2 invoices failed to send</Text>
        <div style="max-inline-size: 260px; display: grid; gap: 8px">
          <Text truncate>quarterly-usage-report-final-version-two.pdf</Text>
          <Text lines={2}>A long description that wraps onto a third line in this narrow column, so it is clipped after two with an ellipsis.</Text>
        </div>
        <Text>
          Press <Kbd keys={["Ctrl", "K"]} /> to search, <Kbd>Esc</Kbd> to close, or run <Code>afw dev</Code>.
        </Text>
        <CodeBlock label="Install" language="sh">{"npm install @opentf/afw-ui @opentf/afw-ui-theme"}</CodeBlock>
      </section>

      <section style="display: grid; gap: 12px">
        <h2 style="margin: 0; font-size: 16px">Responsive</h2>
        <Text tone="muted" size="sm">
          Drag the box's corner: the layout follows the box's width, not the window's. Window is{" "}
          {viewport.atLeast("md") ? "at least md" : "below md"}.
        </Text>
        <div style="resize: horizontal; overflow: auto; inline-size: 100%; min-inline-size: 16rem; max-inline-size: 100%; border: 1px dashed var(--afw-ui-control-border); border-radius: 10px; padding-block: 12px">
          <Container size="full">
            <Stack gap="md">
              <Stack direction={{ base: "column", sm: "row" }} gap="sm">
                <Button variant="primary">Create project</Button>
                <Button>Import</Button>
              </Stack>
              <Grid columns={{ base: 1, sm: 2, md: 3 }} gap={{ base: "sm", md: "lg" }}>
                <Card><h3>Requests</h3><p>4,210 today</p></Card>
                <Card><h3>Errors</h3><p>3 in the last hour</p></Card>
                <Card><h3>Latency</h3><p>182 ms p95</p></Card>
              </Grid>
            </Stack>
          </Container>
        </div>
      </section>

      <Toaster />
    </div>
  );
}
