import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export function Faq({ items }: { items: readonly (readonly [string, string])[] }) {
  return (
    <Accordion type="multiple" className="border-y border-line">
      {items.map(([q, a]) => (
        <AccordionItem key={q} value={q}>
          <AccordionTrigger className="min-h-16 items-center py-5 text-left text-xl font-bold hover:no-underline hover:underline hover:decoration-sun hover:decoration-4 hover:underline-offset-4">{q}</AccordionTrigger>
          <AccordionContent className="max-w-2xl pb-6 text-lg text-soft">{a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
