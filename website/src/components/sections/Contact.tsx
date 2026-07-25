import { Section } from "@/components/ui/Section";
import { SectionHead } from "@/components/ui/SectionHead";
import { Reveal } from "@/components/motion/Reveal";
import { ContactForm } from "@/components/contact/ContactForm";
import { SocialIcon } from "@/components/chrome/SocialIcon";
import { site } from "@/content/site";

/**
 * Contact.
 *
 * Two routes, side by side: the direct channels for anyone who'd
 * rather not use a form, and the form for everyone else. LinkedIn
 * leads because that is where a hiring conversation actually starts.
 */
export function Contact() {
  const linkedin = site.socials.find((s) => s.platform === "linkedin");
  const instagram = site.socials.find((s) => s.platform === "instagram");
  const realEstate = site.realEstateProfile;

  const channels = [
    {
      href: linkedin?.href ?? "#",
      icon: "linkedin" as const,
      primary: "Connect on LinkedIn",
      secondary: "Preferred for roles",
      external: true,
    },
    {
      href: `mailto:${site.contactEmail}`,
      icon: "email" as const,
      primary: site.contactEmail,
      secondary: "Straight to my inbox",
      external: false,
    },
    {
      href: instagram?.href ?? "#",
      icon: "instagram" as const,
      primary: "@rahuljakhar09",
      secondary: "Personal profile",
      external: true,
    },
    {
      href: realEstate.href,
      icon: "instagram" as const,
      primary: "@realtybyrahul",
      secondary: realEstate.note,
      external: true,
    },
  ];

  return (
    <Section id="contact" label="Contact">
      <SectionHead
        label="Contact"
        slate={`${channels.length} channels`}
        lines={[
          "Start the",
          <em key="l2" className="display-italic text-[var(--color-sodium-text)]">
            conversation.
          </em>,
        ]}
        className="mb-14 md:mb-20"
      />

      <div className="grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-20">
        <Reveal className="lg:col-span-5">
          <p className="mb-5 max-w-[42ch] text-pretty text-[1.0625rem] leading-[1.7] text-[var(--color-bone-soft)]">
            For in-house roles and select collaborations. Replies come from
            me, not an agency.
          </p>
          <p className="data mb-10 text-[var(--color-sodium-text)]">
            {site.availability.short}
          </p>

          <ul>
            {channels.map((channel) => (
              <li
                key={channel.primary}
                className="border-t border-[var(--color-line)] last:border-b"
              >
                <a
                  href={channel.href}
                  {...(channel.external
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                  className="group flex items-center gap-4 py-5 transition-colors duration-[var(--dur-base)]"
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line)] text-[var(--color-bone-soft)] transition-colors duration-[var(--dur-base)] group-hover:border-[var(--color-sodium)] group-hover:text-[var(--color-sodium-text)]">
                    <SocialIcon platform={channel.icon} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] text-[var(--color-bone)]">
                      {channel.primary}
                    </span>
                    <span className="data-sm mt-1 block text-[var(--color-bone-mute)]">
                      {channel.secondary}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="ml-auto text-[var(--color-bone-mute)] transition-[color,transform] duration-[var(--dur-base)] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 group-hover:text-[var(--color-bone)]"
                  >
                    →
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={0.1} className="lg:col-span-7">
          <ContactForm />
        </Reveal>
      </div>
    </Section>
  );
}
