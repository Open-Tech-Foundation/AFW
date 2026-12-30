// Tabs with icons and counts, in a column and in a row that doesn't fit; DateTimePicker.
import { DateTimePicker, Field, Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

const Dot = () => <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function TabsPage() {
  let month = $state("October");
  let at = $state("2026-12-23T14:30");
  let fresh = $state(null);
  onMount(() => (window.__afwTabsReady = true));
  return (
    <main style="padding: 24px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; max-width: 480px; box-sizing: border-box">
      <h1>Tabs</h1>
      <Tabs defaultValue="inbox">
        <TabList aria-label="Mail" id="mail">
          <Tab value="inbox" icon={<Dot />} count={12}>Inbox</Tab>
          <Tab value="drafts" icon={<Dot />} count={0}>Drafts</Tab>
          <Tab value="sent">Sent</Tab>
        </TabList>
        <TabPanel value="inbox"><p>Twelve letters</p></TabPanel>
        <TabPanel value="drafts"><p>No drafts</p></TabPanel>
        <TabPanel value="sent"><p>Nothing sent</p></TabPanel>
      </Tabs>
      <Tabs value={month} onValueChange={(m) => (month = m)}>
        <TabList aria-label="Months" id="months">{MONTHS.map((m) => <Tab key={m} value={m}>{m}</Tab>)}</TabList>
        {MONTHS.map((m) => <TabPanel key={m} value={m}><p>{m}</p></TabPanel>)}
      </Tabs>
      <button type="button" id="first" onclick={() => (month = "January")}>January</button>
      <Tabs defaultValue="general" orientation="vertical">
        <TabList aria-label="Settings" id="settings">
          <Tab value="general" icon={<Dot />}>General</Tab>
          <Tab value="people" icon={<Dot />} count={3}>People and permissions</Tab>
          <Tab value="off" disabled>Billing</Tab>
          <Tab value="danger">Danger zone</Tab>
        </TabList>
        <TabPanel value="general"><p>The name of the project and its address, in a longer text that wraps.</p></TabPanel>
        <TabPanel value="people"><p>Three people</p></TabPanel>
        <TabPanel value="off"><p>Billing</p></TabPanel>
        <TabPanel value="danger"><p>Delete it</p></TabPanel>
      </Tabs>
      <div dir="rtl" id="rtl" style="display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px">
        <Tabs defaultValue="ا" orientation="vertical">
          <TabList aria-label="الإعدادات"><Tab value="ا" count={2}>عام</Tab><Tab value="ب">الأشخاص</Tab></TabList>
          <TabPanel value="ا"><p>اسم المشروع</p></TabPanel>
          <TabPanel value="ب"><p>الأعضاء</p></TabPanel>
        </Tabs>
        <Tabs defaultValue="1">
          <TabList aria-label="الشهور" id="rtl-months">{["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر"].map((m, i) => <Tab key={m} value={String(i + 1)}>{m}</Tab>)}</TabList>
          <TabPanel value="1"><p>يناير</p></TabPanel>
        </Tabs>
      </div>
      <div id="grid" style="display: grid; inline-size: 240px">
        <Tabs defaultValue="May">
          <TabList aria-label="In a grid">{MONTHS.map((m) => <Tab key={m} value={m}>{m}</Tab>)}</TabList>
          <TabPanel value="May"><p>May</p></TabPanel>
        </Tabs>
      </div>
      <form id="form" style="display: grid; gap: 16px">
        <Field label="Starts" description="Between 8 and 6, not at noon."><DateTimePicker interval={30} name="at" locale="en-US" min="2026-12-10T10:00" max="2027-01-15T12:00" dayStart="08:00" dayEnd="18:00" isTimeDisabled={(t) => t === "12:00"} isDateDisabled={(d) => d === "2026-12-25"} value={at} onValueChange={(d) => (at = d)} /></Field>
        <Field label="Reminder"><DateTimePicker interval={30} class="fresh" locale="en-US" value={fresh} onValueChange={(d) => (fresh = d)} /></Field>
      </form>
      <output id="state">{`${at}|${fresh}`}</output>
    </main>
  );
}
