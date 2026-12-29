import { Accordion, AccordionItem } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Accordion type="single">
      <AccordionItem summary="متى سيصل الطلب؟" open>خلال يومين أو ثلاثة أيام عمل.</AccordionItem>
      <AccordionItem summary="هل يمكنني إعادته؟">نعم، خلال 30 يومًا.</AccordionItem>
      <AccordionItem summary="هل تشحنون إلى الخارج؟">نعم، إلى كل دول الخليج.</AccordionItem>
    </Accordion>
  );
}
