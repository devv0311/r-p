# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are hiring decision-makers who will open the site link — Marketing/Creative Directors, Brokerage Owners/Founders, and Team Leaders at luxury Dubai real estate brokerages and developers. Visually literate, time-poor, and judge credibility within 15–20 seconds. Ranked audience priority: (1) luxury real estate brokerages, (2) premium Dubai developers, (3) top-performing individual agents, (4) real-estate marketing agencies. Many first open the link on a phone via Instagram DM or WhatsApp.

## Product Purpose

A single-creator portfolio site for Rahul Jakhar ("Realty by Rahul"), a Gurugram-based real estate content creator relocating to Dubai. The site's job is to land him a full-time, in-house real estate content creator role at a premium Dubai brokerage or developer — it is a hiring instrument, not a freelance storefront. Success means a recruiter understands who he is, the quality of his work, and why to hire him within 15–20 seconds of landing (the "15-second test").

## Positioning

"Rahul Jakhar is the content creator who makes Dubai real estate look like cinema — and who already commands an audience to prove it works." The differentiator a competitor could not truthfully copy: the combination of cinematic craft, a proven self-built audience (~88K YouTube, ~48K Instagram), and real estate sales fluency (family real estate background). Most videographers have craft but no distribution; most agents have market knowledge but no craft — he has both.

## Operating Context

- Longer arc: evolve "Realty by Rahul" into one of Dubai's leading real estate media personal brands; site must not architect away that future (journal/insights, multilingual, expanded services are future-ready, not v1).
- The link must work as a single, sharable asset across DMs, email signatures, applications, and outreach — rich Open Graph/social-share preview matters since it travels through social channels first.
- Primary conversion action is an inbound contact from a hiring decision-maker via a contact form; Instagram (@realtybyrahul) is the secondary CTA.
- No pricing or service packages anywhere — this is explicitly not a freelance storefront (non-goal).
- Not a property listings portal or lead-gen site for buyers; not e-commerce/booking (non-goals).
- English-first for v1; Arabic/multilingual is future-ready, not built now.
- Heavy video content is core to the pitch, creating a real performance-vs-cinematic-fidelity tension (see Capabilities and Constraints).

## Capabilities and Constraints

- Contact form must reliably deliver to a destination email with basic spam protection (destination email: open/unconfirmed per brief's Open Questions).
- Performance is a first-class, non-functional requirement despite heavy video: fast first paint, poster frames, lazy-loading, adaptive/streamed video, image optimization, CDN delivery, strong Core Web Vitals on mobile — because the primary target audience often opens the link on mobile over MENA networks.
- Content model must be modular/additive: work pieces, "worked with" logos, testimonials, and metrics are content slots that must drop in without redesign as assets arrive (several are currently open/unconfirmed — see Evidence on Hand).
- Copy lives in code at `website/src/content/`; media is convention-based — correctly named files dropped into `assets/` appear on the site, and nothing breaks when they're absent (per repo README).
- Reduced-motion support and keyboard navigation required; captions/controls on embedded video required.
- Stack: Next.js (a pinned version with breaking API/convention changes vs. training-data Next.js — consult `website/node_modules/next/dist/docs/` before writing Next.js code, per `website/AGENTS.md`).
- Domain name: open/unconfirmed (Open Question in brief).

## Brand Commitments

- Name/identity: **Rahul Jakhar** (person, used for the hiring narrative) anchors the site; **Realty by Rahul** / @realtybyrahul is the content brand/handle used for audience and social proof.
- No existing logo; a `brand/logo-master-1024.png` master exists (created during this project) and a lightweight logotype/wordmark is part of the design phase, not invented ad hoc.
- Visual direction is committed: **cinematic, dark-first theme — black / white / restrained gold**, editorial restraint (motion and detail serve the work, never compete with it).
- Explicitly avoided: generic portfolio templates, skill bars, progress circles, timeline-heavy layouts, stock imagery, overly flashy animation, clutter, long paragraphs, a custom cursor (considered and explicitly rejected as a usability tax / creative-world cliché with no hiring value).
- Tone of voice: premium, cinematic, modern, confident, authentic. Confident not boastful; sparse, declarative copy; no clichés, no hype, no exclamation marks; personal/human in the About section.
- Sample register: "I make properties impossible to scroll past." / "Cinematic content. Real audience. Built for Dubai."
- All website copy is drafted by the design/strategy team, not invented freely per-task — Rahul reviews and supplies raw inputs/assets. Every metric and claim on the site must be verified (résumé/owner-provided); never add numbers without a source (repo ground rule).

## Evidence on Hand

- High-res photos/stills: available (confirmed originals).
- Social links: available — @realtybyrahul (primary), @rahuljakhar09, YouTube.
- Résumé PDF: available at `resume/Rahul-Jakhar-CV.pdf`, served by the site at `/Rahul-Jakhar-CV.pdf`.
- Headline audience metrics known (~88K YouTube subscribers, ~48K Instagram followers); exact analytics, reach, and impressions are open/unconfirmed.
- **Open / not yet provided — do not fabricate:** actual work reel/film links and high-res masters; hero showreel master; exact analytics/standout stats; "worked with" brands/developers; competitor names; testimonials; About-section specifics and portrait photo; relocation timeline/framing; domain name and contact-form destination email.

## Product Principles

- The work and the CTA are never more than a moment away — craft always serves clarity and the hiring goal, never competes with it (over-design that obscures the work or the contact path is a named risk).
- Curate ruthlessly: fewer, stronger pieces protect the premium positioning better than a large gallery.
- Every claim is verified and sourced; open content gaps are represented as modular, clearly-open slots, never invented placeholders that read as real.
- Design and build for additive future growth (journal, multilingual, expanded services) without requiring a v1 redesign.
- Performance and a coherent lightweight visual identity are first-class requirements, not afterthoughts, given the video-heavy, mobile-first, premium-craft brief.

## Accessibility & Inclusion

Sensible accessibility within the dark cinematic theme: sufficient contrast, captions and controls on video, keyboard navigation, and reduced-motion support — without compromising the cinematic feel.
