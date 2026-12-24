import { Accordion, AccordionItem } from "@opentf/afw-ui";

export default function Boxed() {
  return (
    <Accordion variant="boxed">
      <AccordionItem summary="Notifications" open>Email and browser alerts are on.</AccordionItem>
      <AccordionItem summary="Privacy" open>Only your team can see this project.</AccordionItem>
    </Accordion>
  );
}
