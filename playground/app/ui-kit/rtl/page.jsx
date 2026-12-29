// The kit's newer components in Arabic, right to left. The others have such a demo on
// their page of the site (website/app/ui).
import "@opentf/afw-ui-theme";
import {
  ActionBar, Alert, AspectRatio, Avatar, AvatarGroup, Button, CircularProgress, Collapsible, CollapsibleContent, CollapsibleTrigger,
  ButtonGroup, Combobox, CommandPalette, DateTimePicker, Field, Heading, IconButton, Inline, InputGroup, Listbox, MaskField, Menu, Menubar, MenuContent, MenuItem, MenuSub, MenuSubTrigger, MenuTrigger,
  NavBarLink, NavBarMenu, NavigationMenu, QRCode, Rating, Select, SplitButton, Stack, Stepper, Surface, Switch, Tab, TabList, TabPanel, Table, Tabs, Text, TextField, TimePicker,
  Timeline, TimelineItem, TreeView, CopyButton, DateRangePicker, Dialog, DialogClose, FormErrors, FormSection, List, ListItem, Radio, RadioGroup, Stat, DialogContent, DialogTitle, DialogTrigger, SearchField, Textarea, toast, Toaster,
} from "@opentf/afw-ui";

export const metadata = { title: "UI Kit, right to left" };

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const CITIES = [
  { value: "ruh", label: "الرياض", description: "السعودية", group: "آسيا" },
  { value: "amm", label: "عمّان", description: "الأردن", group: "آسيا" },
  { value: "cai", label: "القاهرة", description: "مصر", group: "أفريقيا" },
];
const TEAMS = ["التصميم", "الهندسة", "المالية", "التسويق", "المبيعات"];
const PEOPLE = ["سارة العتيبي", "عمر حداد", "ليلى منصور", "كريم ناصر", "هند سالم"].map((name) => ({ name }));
const FILES = [
  { id: "docs", label: "المستندات", children: [{ id: "reports", label: "التقارير", children: [{ id: "spring", label: "الربيع" }, { id: "autumn", label: "الخريف" }] }, { id: "contract", label: "العقد" }] },
  { id: "readme", label: "اقرأني" },
];

function Part({ title, children }) {
  return (
    <section style="display: grid; gap: 12px">
      <Heading level={2} size="sm">{title}</Heading>
      {children}
    </section>
  );
}

export default function RightToLeft() {
  let searching = $state(false);
  let theme = $state("light");
  let team = $state("المالية");
  let time = $state("09:30");
  let at = $state("2026-12-23T14:30");
  let stars = $state(3);
  let phone = $state("0551234567");
  let selected = $state(false);
  let plan = $state("team");
  let wrong = $state(null);
  return (
    <div
      dir="rtl"
      lang="ar"
      data-theme={theme}
      style="background: var(--afw-ui-canvas); color: var(--afw-ui-ink); font-family: var(--afw-ui-font); padding: 24px; border-radius: 12px; display: grid; gap: 28px; max-width: 760px"
    >
      <Inline justify="between">
        <Heading level={1} size="xl">من اليمين إلى اليسار</Heading>
        <Switch
          checked={theme === "dark"}
          onCheckedChange={(on) => { theme = on ? "dark" : "light"; }}
          onLabel="نعم"
          offLabel="لا"
          onIcon={<Icon d="M13 9.5A5.5 5.5 0 0 1 6.5 3 5.5 5.5 0 1 0 13 9.5Z" />}
          offIcon={<Icon d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 1.5v1M8 13.5v1M1.5 8h1M13.5 8h1" />}
        >
          الوضع الداكن
        </Switch>
      </Inline>

      <Part title="شريط القوائم وقائمة التنقل">
        <Menubar label="المستند">
          <Menu>
            <MenuTrigger>ملف</MenuTrigger>
            <MenuContent>
              <MenuItem shortcut="Ctrl+N" description="ملف فارغ">جديد</MenuItem>
              <MenuSub>
                <MenuSubTrigger>تصدير</MenuSubTrigger>
                <MenuContent><MenuItem>ملف PDF</MenuItem><MenuItem>جدول بيانات</MenuItem></MenuContent>
              </MenuSub>
            </MenuContent>
          </Menu>
          <Menu><MenuTrigger>تحرير</MenuTrigger><MenuContent><MenuItem>تراجع</MenuItem><MenuItem>إعادة</MenuItem></MenuContent></Menu>
          <Menu><MenuTrigger>عرض</MenuTrigger><MenuContent><MenuItem>تكبير</MenuItem></MenuContent></Menu>
        </Menubar>
        <NavigationMenu label="الأقسام">
          <NavBarMenu label="الأدلة" columns={2} aside={<Text size="sm">جديد هنا؟ ابدأ بالدرس الأول.</Text>}>
            <NavBarLink href="/ui-kit" description="التثبيت وأول صفحة">البداية</NavBarLink>
            <NavBarLink href="/ui-kit/form" description="تحقق مما يُكتب">النماذج</NavBarLink>
          </NavBarMenu>
          <NavBarLink href="/ui-kit/rtl">من اليمين إلى اليسار</NavBarLink>
        </NavigationMenu>
      </Part>

      <Part title="الأزرار والأوامر">
        <Inline gap="sm">
          <SplitButton variant="filled" menuLabel="طرق أخرى للحفظ" menu={<><MenuItem>حفظ باسم…</MenuItem><MenuItem>حفظ نسخة</MenuItem></>}>حفظ</SplitButton>
          <ButtonGroup label="السجل"><Button>تراجع</Button><Button>إعادة</Button></ButtonGroup>
          <Button onclick={() => (searching = true)}>الأوامر</Button>
        </Inline>
        <CommandPalette open={searching} onOpenChange={(o) => { searching = o; }} label="الأوامر" placeholder="ابحث عن أمر" emptyText="لا نتائج" options={[
          { value: "new", label: "ملف جديد", description: "في هذا المجلد", group: "ملف", shortcut: "Ctrl+N" },
          { value: "save", label: "حفظ", group: "ملف", shortcut: "Ctrl+S" },
          { value: "form", label: "حجز غرفة", group: "الانتقال إلى", href: "/ui-kit/form" },
        ]} />
      </Part>

      <Part title="علامات التبويب">
        <Tabs defaultValue="general" orientation="vertical">
          <TabList aria-label="الإعدادات">
            <Tab value="general">عام</Tab>
            <Tab value="people" count={3}>الأشخاص</Tab>
          </TabList>
          <TabPanel value="general"><Text>اسم المشروع وعنوانه.</Text></TabPanel>
          <TabPanel value="people"><Text>ثلاثة أشخاص.</Text></TabPanel>
        </Tabs>
      </Part>

      <Part title="الحقول">
        <Field label="وقت البدء"><TimePicker value={time} onValueChange={(t) => { time = t; }} locale="ar" min="08:00" max="18:00" labels={{ choose: "اختر وقتًا" }} /></Field>
        <Field label="الموعد"><DateTimePicker value={at} onValueChange={(d) => { at = d; }} locale="ar" dayStart="08:00" dayEnd="18:00" labels={{ choose: "اختر تاريخًا ووقتًا", chooseTime: "اختر وقتًا" }} /></Field>
        <Field label="التقييم"><Rating value={stars} step={0.5} onValueChange={(n) => { stars = n; }} valueText={(n, max) => (n ? `${n} من ${max}` : "بلا تقييم")} /></Field>
        <Field label="الهاتف" description="عشرة أرقام."><MaskField mask="999 999 9999" type="tel" value={phone} onValueChange={(v) => { phone = v; }} /></Field>
        <Field label="المدينة"><Combobox clearable options={CITIES} defaultValue="cai" /></Field>
        <Field label="الوجهة"><Select placeholder="اختر مدينة" options={CITIES} /></Field>
        <Field label="الجوال">
          <InputGroup start={<Select aria-label="الدولة"><option>السعودية</option><option>مصر</option><option>الأردن</option></Select>}>
            <TextField type="tel" dir="ltr" />
          </InputGroup>
        </Field>
        <Field label="الفريق"><Listbox options={TEAMS} value={team} onValueChange={(v) => { team = v; }} /></Field>
      </Part>

      <Part title="الحالة">
        <Inline>
          <CircularProgress label="الرفع" value={40} showValue />
          <CircularProgress label="الاتصال" />
          <Avatar name="سارة العتيبي" status="online" />
          <Avatar name="عمر حداد" badge="3" />
          <AvatarGroup label="الفريق" items={PEOPLE} max={3} />
          <Button shape="pill" variant="filled">متابعة</Button>
          <IconButton shape="pill" label="إضافة"><Icon d="M8 3v10M3 8h10" /></IconButton>
        </Inline>
        <Alert loading title="جارٍ استيراد جهات الاتصال">قد يستغرق ذلك دقيقة.</Alert>
        <Stepper label="الحجز" step={3} steps={[{ label: "التواريخ" }, { label: "الإضافات", skipped: true }, { label: "الدفع" }, { label: "تم" }]} />
        <Timeline label="الطلب">
          <TimelineItem title="تم التسليم" time="اليوم" tone="success">تُرك عند الجيران.</TimelineItem>
          <TimelineItem title="خرج للتسليم" time="أمس" tone="accent" />
          <TimelineItem title="تم الطلب" time="الأحد" />
        </Timeline>
        <TreeView label="الملفات" lines items={FILES} defaultExpanded={["docs", "reports"]} defaultSelected="autumn" />
      </Part>

      <Part title="البحث والنسخ والرسائل">
        <Field label="ابحث عن قارب" description="بالاسم أو الرصيف."><SearchField value="مارلين" /></Field>
        <Field label="نبذة عنك" description="تظهر لفريقك."><Textarea count={120} value="أبحر عند الفجر." /></Field>
        <Inline>
          <CopyButton text="https://example.com" label="انسخ الرابط" copiedLabel="تم النسخ" failedLabel="تعذر النسخ" showLabel variant="outline" />
          <Button onclick={() => toast("حُذفت الرسالة", { action: { label: "تراجع", onSelect: () => toast("عادت الرسالة") } })}>حذف رسالة</Button>
          <Dialog>
            <DialogTrigger>نافذة صغيرة</DialogTrigger>
            <DialogContent size="sm" closeLabel="إغلاق"><DialogTitle>إعادة تسمية المشروع</DialogTitle><DialogClose>تم</DialogClose></DialogContent>
          </Dialog>
        </Inline>
        <Toaster label="الإشعارات" closeLabel="إغلاق" />
      </Part>

      <Part title="نموذج طويل">
        <form novalidate onsubmit={(e) => { e.preventDefault(); wrong = e.currentTarget.elements.guest.value ? null : { guest: "اكتب اسم الضيف" }; }}>
          <FormErrors errors={wrong} title="يجب تصحيح ما يلي" />
          <FormSection title="الحجز" description="يمكنك تغييره لاحقًا.">
            <Field label="اسم الضيف" error={wrong?.guest}><TextField name="guest" /></Field>
            <Field label="الفترة">
              <DateRangePicker locale="ar" presets={[{ label: "الصيف", range: { start: "2027-06-01", end: "2027-08-31" } }, { label: "رمضان", range: { start: "2027-02-08", end: "2027-03-08" } }]} labels={{ chooseRange: "اختر الفترة", start: "من", end: "إلى", presets: "اختيارات سريعة" }} />
            </Field>
            <RadioGroup label="الخطة" variant="card" columns={2} value={plan} onValueChange={(v) => (plan = v)}>
              <Radio value="free" description="مشروع واحد">مجانية</Radio>
              <Radio value="team" description="حتى عشرة أشخاص">الفريق</Radio>
            </RadioGroup>
            <Inline><Button type="submit" variant="filled">حجز</Button></Inline>
          </FormSection>
        </form>
      </Part>

      <Part title="أرقام وقائمة">
        <Inline gap="xl">
          <Stat label="الإيرادات" value="48,200" change="12%" trend="up" description="عن الشهر الماضي" />
          <Stat label="المرتجعات" value="31" change="4" trend="down" tone="success" />
        </Inline>
        <List label="الأعضاء" variant="outlined">
          {PEOPLE.slice(0, 3).map(({ name }, i) => (
            <ListItem key={name} icon={<Avatar name={name} size="sm" />} title={name} description={i ? "عضو" : "المالك"} onSelect={() => {}} actions={<IconButton variant="ghost" size="sm" label={`إزالة ${name}`}>×</IconButton>} />
          ))}
        </List>
      </Part>

      <Part title="التخطيط">
        <Collapsible defaultOpen>
          <CollapsibleTrigger>إعدادات متقدمة</CollapsibleTrigger>
          <CollapsibleContent><Text>تظهر هنا الإعدادات الأقل استخدامًا.</Text></CollapsibleContent>
        </Collapsible>
        <Inline align="start">
          <Surface level="raised">سطح مرتفع</Surface>
          <Surface level="accent">سطح مميز</Surface>
          <div style="inline-size: 10rem"><AspectRatio ratio="16 / 9"><Surface level="sunken">16 / 9</Surface></AspectRatio></div>
          <QRCode value="https://example.com" label="رمز يفتح example.com" size={112} />
        </Inline>
        <Table caption="الفواتير" head="dark">
          <thead><tr><th scope="col">الفاتورة</th><th scope="col">العميل</th><th scope="col" data-align="end">المبلغ</th></tr></thead>
          <tbody><tr><th scope="row">1042</th><td>شركة الشمال</td><td data-align="end">4,200</td></tr></tbody>
        </Table>
        <Button onclick={() => { selected = !selected; }}>{selected ? "إخفاء الشريط" : "إظهار شريط الإجراءات"}</Button>
        <ActionBar label="الصفوف المحددة" floating open={selected} start="المحدد: 3"><Button size="sm">نقل</Button><Button size="sm" tone="danger" variant="filled">حذف</Button></ActionBar>
      </Part>
    </div>
  );
}
