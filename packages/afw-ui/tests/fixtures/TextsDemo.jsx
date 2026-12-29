// One of everything that has a text of its own. The app's side is Greek, so any Latin letter
// on the page is a text the kit forgot to translate.
import { NavBar, NavBarLink, NavBarLinks } from "../../components/NavBar.jsx";
import { ResizablePanel, ResizablePanels, ResizeHandle } from "../../components/ResizablePanels.jsx";
import { VirtualList } from "../../components/VirtualList.jsx";
import { AppShell, AppShellCollapseButton, AppShellHeader, AppShellMain, AppShellMenuButton, AppShellSidebar } from "../../components/AppShell.jsx";
import { Calendar } from "../../components/Calendar.jsx";
import { Chip } from "../../components/Chip.jsx";
import { Switch } from "../../components/Choice.jsx";
import { Combobox } from "../../components/Combobox.jsx";
import { Confirmer } from "../../components/Confirm.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { DatePicker, DateRangePicker } from "../../components/DatePicker.jsx";
import { ContextMenu, ContextMenuTrigger } from "../../components/ContextMenu.jsx";
import { Dialog, DialogContent, DialogTitle, DrawerContent } from "../../components/Dialog.jsx";
import { PasswordField, Textarea, TextField } from "../../components/Field.jsx";
import { CopyButton } from "../../components/CopyButton.jsx";
import { SearchField } from "../../components/SearchField.jsx";
import { FileUpload } from "../../components/FileUpload.jsx";
import { MultiSelect } from "../../components/MultiSelect.jsx";
import { Breadcrumbs, Pagination, SideNav, SideNavItem } from "../../components/Navigation.jsx";
import { MenuContent, MenuItem } from "../../components/Menu.jsx";
import { NumberField, RangeSlider } from "../../components/Number.jsx";
import { Alert, Spinner } from "../../components/Status.jsx";
import { Stepper } from "../../components/Stepper.jsx";
import { Toaster } from "../../components/Toast.jsx";
import { Avatar, AvatarGroup } from "../../components/Avatar.jsx";
import { QRCode } from "../../components/QRCode.jsx";
import { Rating } from "../../components/Rating.jsx";
import { TimePicker } from "../../components/TimePicker.jsx";
import { TreeView } from "../../components/TreeView.jsx";
import { CodeBlock, TextLink } from "../../components/Typography.jsx";

const COLUMNS = [{ key: "a", label: "Α", sortable: true }, { key: "b", label: "Β" }];
const ROWS = [{ id: 1, a: "α", b: "β" }, { id: 2, a: "γ", b: "δ" }];

export function Everything(props) {
  return (
    <AppShell>
      <AppShellHeader><AppShellMenuButton /><AppShellCollapseButton /></AppShellHeader>
      <AppShellSidebar><SideNav><SideNavItem href="/">Ω</SideNavItem></SideNav></AppShellSidebar>
      <AppShellMain>
        <NavBar><NavBarLinks><NavBarLink href="/">Ω</NavBarLink></NavBarLinks></NavBar>
        <ResizablePanels><ResizablePanel>Ω</ResizablePanel><ResizeHandle /><ResizablePanel>Ω</ResizablePanel></ResizablePanels>
        <VirtualList label="Ω" items={[1]} renderItem={() => "Ω"} loading />
        <Breadcrumbs items={["/", "/a", "/b", "/c", "/d"].map((href) => ({ href, label: "Ω" }))} />
        <Pagination page={2} pageCount={3} pageSize={10} />
        <TextLink href="https://example.com" external>Ω</TextLink>
        <CodeBlock>Ω</CodeBlock>
        <Chip onRemove={() => {}}>Ω</Chip>
        <TreeView label="Ω" items={[{ id: "1", label: "Α", hasChildren: true }]} defaultExpanded={["1"]} loadChildren={() => Promise.reject(new Error("Ω"))} />
        <Stepper step={2} steps={[{ label: "Α" }, { label: "Β" }, { label: "Γ", skipped: true }]} />
        <Avatar name="Ω" status="busy" />
        <AvatarGroup items={[{ name: "Ω" }]} total={9} max={1} />
        <QRCode value="1" />
        <Rating />
        <Rating readonly value={2} />
        <TimePicker aria-label="Ω" />
        <ContextMenu><ContextMenuTrigger>Ω</ContextMenuTrigger><MenuContent><MenuItem>Ω</MenuItem></MenuContent></ContextMenu>
        <Switch>Ω</Switch>
        <PasswordField aria-label="Ω" />
        <SearchField aria-label="Ω" />
        <CopyButton text="Ω" />
        <Textarea aria-label="Ω" count={5} />
        <TextField aria-label="Ω" count={1} value="ΩΩ" />
        <NumberField aria-label="Ω" />
        <RangeSlider value={[1, 2]} />
        <Combobox aria-label="Ω" options={[]} />
        <MultiSelect aria-label="Ω" options={["α", "β"]} value={["α"]} />
        <Calendar locale="el" />
        <DatePicker aria-label="Ω" locale="el" />
        <DateRangePicker locale="el" />
        <DataTable caption="Ω" rows={ROWS} rowKey="id" columns={COLUMNS} selectable selected={[1]} actions={() => <b>Ω</b>} columnMenu />
        <DataTable caption="Ω" rows={[]} rowKey="id" columns={COLUMNS} selectable actions={() => <b>Ω</b>} />
        <DataTable caption="Ω" rows={[]} rowKey="id" columns={COLUMNS} loading />
        <DataTable caption="Ω" rows={[]} rowKey="id" columns={COLUMNS} error="Ω" onRetry={() => {}} />
        <FileUpload aria-label="Ω" multiple maxFiles={3} maxSize={10} status={(f) => props.states?.[f.name]} onRetry={() => {}} />
        <FileUpload aria-label="Ω" />
        <Spinner />
        <Alert onDismiss={() => {}}>Ω</Alert>
        <Dialog><DialogContent><DialogTitle>Ω</DialogTitle></DialogContent></Dialog>
        <Dialog><DrawerContent><DialogTitle>Ω</DialogTitle></DrawerContent></Dialog>
        <Toaster />
        <Confirmer />
      </AppShellMain>
    </AppShell>
  );
}

export function Own() {
  return (
    <main>
      <Spinner data-testid="kit" />
      <Spinner data-testid="own" label="Fetching" />
      <Spinner data-testid="none" label="" />
      <Calendar data-testid="calendar" labels={{ next: "Onwards" }} />
    </main>
  );
}
