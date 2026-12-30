import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Tabs defaultValue="overview">
      <TabList aria-label="المشروع">
        <Tab value="overview">نظرة عامة</Tab>
        <Tab value="activity" count={12}>النشاط</Tab>
        <Tab value="billing">الفوترة</Tab>
      </TabList>
      <TabPanel value="overview"><p>12 تغييرًا هذا الأسبوع.</p></TabPanel>
      <TabPanel value="activity"><p>أعادت سارة تسمية المشروع.</p></TabPanel>
      <TabPanel value="billing"><p>الفاتورة التالية في أول الشهر.</p></TabPanel>
    </Tabs>
  );
}
