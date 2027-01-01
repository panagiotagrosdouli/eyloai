# EYLO design system

The existing EYLO interface is the authoritative design reference. This work does not replace or redesign it.

- Preserve existing branding, palette, typography, layouts, navigation, icons and animations.
- Extend existing components and Tailwind/design tokens.
- Preserve individual 77-product identities.
- Improve responsive and accessible behavior only where supported by existing implementation.
- No generic-template replacement or new visual identity.
- Significant visual changes require before/after screenshots and visual/functional tests.

## Landing redesign, 29 December 2026

The owner asked for a new landing design. Brand marks, colours and headline are kept. Display type on the landing is
Commissioner (Greek and Latin); the hero shows the five scholarly indexes converging through EYRA into a project.

## Work first, source visible, 1 January 2027

The owner asked for a design that beats comparable research tools. Three rules follow from that:

1. **The work is on the first screen.** Breadcrumb, research thread and page name share one navy band. No metric cards,
   banners or introductions stand between a page name and its first record.
2. **Highlighter colours mean "read from this sentence" and nothing else.** Blue is design, violet is sample, yellow is
   finding (`--pen-*` in `source-trace.css`). Never use them as decoration or to show quality or certainty.
3. **Say it once.** No small capitals above headings, no second sentence repeating the first, no section that sells what
   another section already shows.
