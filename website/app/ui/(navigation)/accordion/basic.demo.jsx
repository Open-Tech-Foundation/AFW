import { Accordion, AccordionItem } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Accordion type="single">
      <AccordionItem summary="When will it arrive?" open>In two or three working days.</AccordionItem>
      <AccordionItem summary="Can I send it back?">Yes, within 30 days.</AccordionItem>
      <AccordionItem summary="Do you ship abroad?">To every country in the EU.</AccordionItem>
    </Accordion>
  );
}
