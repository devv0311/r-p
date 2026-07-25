import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/motion/Reveal";
import { MaskLines } from "@/components/motion/MaskLines";
import { Wordmark } from "./Wordmark";
import { SocialIcon } from "./SocialIcon";
import { site } from "@/content/site";
import { resumeHref } from "@/lib/assets";

/**
 * End credits.
 *
 * The positioning line gets one last, large statement — the same
 * title device the page opened on, closing it — above a flat colophon.
 */
export function Footer() {
  const year = new Date().getFullYear(); // evaluated at build (static prerender)
  const resume = resumeHref();

  return (
    <footer className="relative z-1 border-t border-[var(--color-line)] pb-14 pt-16 md:pt-24">
      <Container>
        <div className="mb-16 flex items-end justify-between gap-8 md:mb-24">
          <MaskLines
            as="p"
            lines={[
              site.hero.line1,
              <em
                key="l2"
                className="display-italic text-[var(--color-sodium-text)]"
              >
                {site.hero.line2}
              </em>,
            ]}
            className="display max-w-[14ch] text-[clamp(2rem,6vw,4.5rem)]"
          />

          <a
            href="#top"
            className="link-draw data group hidden shrink-0 items-center gap-2.5 pb-2 text-[var(--color-bone-soft)] transition-colors duration-[var(--dur-base)] hover:text-[var(--color-bone)] md:inline-flex"
          >
            Back to top
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="transition-transform duration-[var(--dur-base)] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1"
            >
              <path
                d="M8 13V3M4 7l4-4 4 4"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        </div>

        <Reveal
          y={16}
          className="flex flex-col gap-10 border-t border-[var(--color-line)] pt-10 md:flex-row md:items-end md:justify-between"
        >
          <div className="flex max-w-sm flex-col gap-5">
            <Wordmark />
            <p className="text-pretty text-[0.875rem] leading-[1.7] text-[var(--color-bone-soft)]">
              {site.availability.long}
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.8125rem]">
              <a
                href={`mailto:${site.contactEmail}`}
                className="link-draw text-[var(--color-bone-soft)] transition-colors duration-[var(--dur-base)] hover:text-[var(--color-bone)]"
              >
                {site.contactEmail}
              </a>
              {resume && (
                <a
                  href={resume}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-draw text-[var(--color-bone-soft)] transition-colors duration-[var(--dur-base)] hover:text-[var(--color-bone)]"
                >
                  Résumé
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-col items-start gap-6 md:items-end">
            <ul className="flex items-center gap-3">
              {site.socials.map((social) => (
                <li key={social.platform}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line)] text-[var(--color-bone-soft)] transition-colors duration-[var(--dur-base)] hover:border-[var(--color-sodium)] hover:text-[var(--color-sodium-text)]"
                  >
                    <SocialIcon platform={social.platform} />
                  </a>
                </li>
              ))}
            </ul>
            <p className="data-sm text-[var(--color-bone-mute)]">
              © {year} {site.name} · Gurugram → Dubai
            </p>
          </div>
        </Reveal>
      </Container>
    </footer>
  );
}
