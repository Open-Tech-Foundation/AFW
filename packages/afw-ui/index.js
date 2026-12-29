// Public barrel for @opentf/afw-ui — accessible, headless components.
//
// Components ship as JSX source and are compiled by the consuming app's pipeline (the
// @opentf/afw-docs model); each registers on the first read of its `.tag`, so a bundler
// drops every component you do not render. They draw nothing: style them with
// @opentf/afw-ui-theme or your own CSS through the `.afw-ui-*` classes and the
// ARIA/`data-*` state attributes.

export { Button, IconButton, VisuallyHidden } from "./components/Button.jsx";
export { ActionBar } from "./components/ActionBar.jsx";
export { Dialog, DialogTrigger, DialogContent, DrawerContent, DialogTitle, DialogDescription, DialogClose } from "./components/Dialog.jsx";
export { Confirmer, confirm } from "./components/Confirm.jsx";
export { Popover, PopoverTrigger, PopoverContent, PopoverClose } from "./components/Popover.jsx";
export { Tooltip } from "./components/Tooltip.jsx";
export {
  Menu,
  MenuTrigger,
  MenuContent,
  MenuGroup, MenuItem,
  MenuCheckboxItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubTrigger,
} from "./components/Menu.jsx";
export { Menubar } from "./components/Menubar.jsx";
export { ContextMenu, ContextMenuTrigger } from "./components/ContextMenu.jsx";
export { Tabs, TabList, Tab, TabPanel } from "./components/Tabs.jsx";
export { Accordion, AccordionItem } from "./components/Accordion.jsx";
export { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./components/Collapsible.jsx";
export { Field, TextField, PasswordField, InputGroup, Textarea } from "./components/Field.jsx";
export { SearchField } from "./components/SearchField.jsx";
export { CopyButton } from "./components/CopyButton.jsx";
export { OtpField } from "./components/OtpField.jsx";
export { MaskField } from "./components/MaskField.jsx";
export { Rating } from "./components/Rating.jsx";
export { NumberField, RangeSlider, Slider } from "./components/Number.jsx";
export { Checkbox, CheckboxGroup, Switch, RadioGroup, Radio, Select } from "./components/Choice.jsx";
export { ToggleGroup, ToggleItem } from "./components/Toggle.jsx";
export { ButtonGroup, SplitButton } from "./components/ButtonGroup.jsx";
export { CommandPalette } from "./components/CommandPalette.jsx";
export { Combobox } from "./components/Combobox.jsx";
export { Listbox } from "./components/Listbox.jsx";
export { Calendar } from "./components/Calendar.jsx";
export { DatePicker, DateRangePicker } from "./components/DatePicker.jsx";
export { DateTimePicker } from "./components/DateTimePicker.jsx";
export { TimePicker } from "./components/TimePicker.jsx";
export { FileUpload } from "./components/FileUpload.jsx";
export { MultiSelect } from "./components/MultiSelect.jsx";
export { Heading, Text, TextLink, Code, Kbd, CodeBlock } from "./components/Typography.jsx";
export { Stack, Inline, Grid, Container, Card, Surface, AspectRatio, Divider } from "./components/Layout.jsx";
export { DescriptionList } from "./components/DescriptionList.jsx";
export { breakpoints, viewport } from "./internal/responsive.js";
export { AppShell, AppShellHeader, AppShellMenuButton, AppShellSidebar, AppShellSidebarFooter, AppShellCollapseButton, AppShellMain } from "./components/AppShell.jsx";
export { NavBar, NavBarBrand, NavBarLinks, NavBarLink, NavBarMenu, NavBarActions, NavigationMenu } from "./components/NavBar.jsx";
export { ResizablePanels, ResizablePanel, ResizeHandle } from "./components/ResizablePanels.jsx";
export { VirtualList } from "./components/VirtualList.jsx";
export { SideNav, SideNavItem, SideNavGroup, SideNavSection, PageHeader, Breadcrumbs, Pagination, pageRange } from "./components/Navigation.jsx";
export { Stepper } from "./components/Stepper.jsx";
export { Spinner, Progress, CircularProgress, Meter, Skeleton, Badge, Alert, EmptyState } from "./components/Status.jsx";
export { Chip, ChipGroup } from "./components/Chip.jsx";
export { Avatar, AvatarGroup } from "./components/Avatar.jsx";
export { FormSection, FormErrors } from "./components/FormLayout.jsx";
export { List, ListItem } from "./components/List.jsx";
export { Stat } from "./components/Stat.jsx";
export { Timeline, TimelineItem } from "./components/Timeline.jsx";
export { QRCode } from "./components/QRCode.jsx";
export { DataTable } from "./components/DataTable.jsx";
export { Table } from "./components/Table.jsx";
export { TreeView } from "./components/TreeView.jsx";
export { updateTreeItem } from "./internal/tree.js";
export { Toaster, toast, updateToast, dismissToast, clearToasts } from "./components/Toast.jsx";
export { announce } from "./internal/announce.js";
export { connectTexts } from "./internal/texts.js";
