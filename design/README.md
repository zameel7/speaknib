# The design system

One look and one set of components for the desktop app, by Rabeeh T A. The colors, letters and logo are those of the phone apps.

| Path | What it is |
|---|---|
| `tokens.ts` | Every color (light and dark), letter size, space and radius |
| `icons.ts` | Every icon, as paths |
| `kit.ts` | The components and their props |
| `web/` | The components drawn |
| `Gallery.tsx` | A page with every component: `npm run design` |
| `fonts/`, `nib.svg` | Newsreader, Atkinson Hyperlegible Next and the logo |

## Rules

- Screens are made from the kit only. If a screen needs something the kit can't do, change the kit.
- Change a color or a size in `tokens.ts`, and nowhere else.
- White and ink are 70% of a page, sky 20% and amber 10%. The main button is sky, not amber.
