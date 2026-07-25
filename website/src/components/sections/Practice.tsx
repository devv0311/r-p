import { Section } from "@/components/ui/Section";
import { SectionHead } from "@/components/ui/SectionHead";
import { Reveal } from "@/components/motion/Reveal";
import { services } from "@/content/services";

/**
 * Practice.
 *
 * Five disciplines, one line each, nothing hidden behind interaction —
 * a hiring manager scanning this should be able to read the whole
 * offer without clicking anything.
 *
 * No 01–05 numbering: these are not a sequence, and numbering things
 * that have no order is decoration pretending to be structure. The
 * rule between rows does the same job honestly.
 */
export function Practice() {
  return (
    <Section id="practice" label="Practice">
      <SectionHead
        label="Practice"
        slate={`${services.length} disciplines`}
        lines={[
          "Five disciplines,",
          <em key="l2" className="display-italic text-[var(--color-sodium-text)]">
            one system.
          </em>,
        ]}
        lead="Shot, cut, graded and published by the same person — which is why the film and the feed never look like they came from different teams."
        className="mb-14 md:mb-20"
      />

      <ul>
        {services.map((service, i) => (
          <Reveal as="li" key={service.title} delay={i * 0.06}>
            <div className="group grid grid-cols-1 items-baseline gap-y-2 border-t border-[var(--color-line)] py-7 transition-colors duration-[var(--dur-base)] last:border-b hover:border-[var(--color-line-strong)] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-x-12 md:py-9">
              <h3 className="display flex items-baseline gap-4 text-[clamp(1.5rem,3vw,2.375rem)]">
                <span
                  aria-hidden="true"
                  className="inline-block h-px w-0 shrink-0 self-center bg-[var(--color-sodium)] transition-[width] duration-[var(--dur-slow)] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:w-8"
                />
                <span className="transition-transform duration-[var(--dur-slow)] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1">
                  {service.title}
                </span>
              </h3>
              <p className="text-pretty text-[0.9375rem] leading-[1.7] text-[var(--color-bone-soft)] md:text-[1rem]">
                {service.value}
              </p>
            </div>
          </Reveal>
        ))}
      </ul>
    </Section>
  );
}
