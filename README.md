# Relay CRM

Relay is a frontend-only CRM demo for Indian sales teams. It uses Next.js 16, React and TypeScript. Next.js exports every page as static files with locally bundled fonts, profile photos, charts and PWA assets.

## Run locally

Use Node.js 22.12 or later and npm.

```sh
npm ci
npm run dev
```

For the installable build, run the following commands and open [the local preview](http://127.0.0.1:4180/).

```sh
npm run build
npm start
```

The production build lives in `out/`. Serve that directory at the root of an HTTPS origin or on localhost. The service worker precaches Next.js pages, route payloads, fonts, icons and portraits. The development server does not register a service worker.

The App Router serves the dashboard at `/`, with dedicated paths for `/leads/`, `/follow-ups/`, `/team/`, `/reports/`, `/activity/`, `/firms/`, `/settings/` and `/help/`. Dashboard drill-downs use query parameters, so a filtered view such as [new leads from the last 30 days](http://127.0.0.1:4180/leads/?stage=New&period=30) works after a refresh. Links outside the selected role’s scope return to the dashboard.

Browser storage is specific to the origin, including the port. The preview on port 4180 starts with its own demo records. To work with earlier data saved at 127.0.0.1 on port 4173, serve the same export there using `npx --no-install http-server out -a 127.0.0.1 -p 4173 -c-1`. Close the earlier preview tabs and reopen the site after the service worker updates.

## Appearance

Relay uses three colors: **mocha brown** for the brand, **platinum silver** for neutral surfaces and **champagne gold** for accents and highlights. Light and dark are two renderings of that palette. Surfaces are frosted glass over a soft platinum, champagne and mocha backdrop, and both the navigation drawer and mobile bottom navigation bar use the same mocha glass panel in both themes. Browsers without `backdrop-filter`, and people who set reduced transparency, get opaque surfaces with the same colors.

Relay starts in **Light** on every new browser, including devices set to dark mode. Use the moon or sun button in the header or on the sign-in screen to switch. **Settings → Appearance** shows both options with previews. Choose either option to apply it immediately. Keyboard users can focus the theme button and press Enter or Space, or move between the Settings options with the arrow keys.

The choice is local to this browser and origin, shared across demo roles and windows. It survives logout, refresh and offline reload. Removing the `relay-theme` entry from local storage restores Light. A small inline script in the page head applies a saved dark preference before first paint. If your hosting configuration adds a Content Security Policy, allow the build’s inline scripts by their hashes.

## Explore the roles

The first visit opens the Firm dashboard for Nexa Solutions. Use **Switch role** in the sidebar or the account menu. On mobile, tap the avatar or **More**.

| Role | Example | What to try |
| --- | --- | --- |
| Super Admin | Arun Kumar | Create a firm with zero manager seats, change seat limits and suspend or restore access. |
| Firm | Aarav Mehta | Review conversions, add accounts, edit reporting relationships and assign leads. |
| Manager | Priya Nair | Inspect direct reports and move a lead between Rohan Sharma and Arjun Rao. |
| Sales Executive | Rohan Sharma | Schedule a follow-up, log a call, save a WhatsApp message and convert a lead. |

Craftline Studio is a sample firm without managers. New firms appear immediately in the demo account picker. New accounts use the same picker and require no password.

The example monthly plan is ₹5,000 per manager seat and ₹2,000 per sales executive seat. Purchased capacity drives the price. Active members consume seats. Deactivation transfers the member’s leads and direct reports to the firm.

Dashboard and performance reports use lead creation dates and current status. The comparison uses the preceding period of the same duration. Pending follow-ups include overdue appointments. A lead can have one pending appointment and a history of completed activities. The clock and reminder times use the browser’s local timezone.

## Boundaries of the demo

- All data is fictional. Use sample contact details only. Calls and messages create activity entries without contacting anyone. Reminders appear in the app.
- Local storage persists mock records under `relay.crm.v1`. Browser storage events update other windows on the same origin. Different browsers, devices and isolated PWA storage do not synchronize.
- Web Locks simulate one active window per account, with a local lease fallback when locks are unavailable. A second login shows **Already logged in**. Use the profile menu to log out.
- Permissions constrain the interface. The demo picker and browser storage are intentionally accessible. A deployed system needs server-side authorization, session management and data isolation.
- Managers and sales executives have an **Install app** action and mobile navigation. A browser can still expose its own installation controls to other roles. On iOS, use Safari’s share menu to add the app to the home screen.
- To start over, clear site data for this local preview origin. This removes the local demo edits.

## Verification

With the production preview running, launch the checks in another terminal. They use an isolated browser context and require installed Chrome. Set `CHROME_CHANNEL=msedge` to use Edge or `RELAY_URL` for a different preview address.

```sh
npm test
npm run test:theme
npm run test:a11y
```

`npm run test:contrast` needs no browser or preview. It computes WCAG contrast for every text, status and drawer color against the worst-case backdrop under each glass surface, because axe-core cannot evaluate text on translucent, blurred surfaces.

The browser checks cover sign-in, duplicate sessions, role boundaries, local updates, seat limits, lead workflows and offline reload. They inspect layouts from 320 to 1440 pixels and write screenshots to `test-output/`. Theme tests check the initial HTML before hydration, keyboard switching, cross-tab updates, invalid preferences and offline reload. The accessibility suite runs axe-core on ten desktop and mobile states in each theme, plus the mobile navigation drawer. Automated checks do not cover every assistive technology or device.

## Code map

- `src/model.ts`, `seed.ts` and `session.ts` define records, data scopes, example data and local sessions.
- `src/app/` defines the shared layout, route pages, error view and metadata. `src/main.tsx` and `src/context.ts` coordinate navigation, dialogs, state and browser updates.
- `src/ui.tsx`, `charts.tsx`, `styles.css`, `theme.css` and `responsive.css` contain the shared design system.
- `src/palette.css` defines the light and dark colors and the glass tokens. `src/theme.css` applies the glass surfaces and the mocha drawer. `src/theme-config.ts` configures startup and `src/appearance.tsx` manages the theme controls and synchronization. Run `npm run icons` after changing the brand mark to regenerate the PWA icons.
- `src/leads.tsx`, `leadDialogs.tsx`, `reports.tsx`, `team.tsx`, `admin.tsx` and `account.tsx` implement the user flows.
- `worker.js` and `build-pwa.mjs` generate a versioned offline cache from production assets.

## Assets

Icons use Lucide. Next’s local font loader bundles DM Sans and Space Grotesk from Fontsource. Small profile thumbnails come from [Pexels](https://www.pexels.com/), with the source photo IDs in the filenames under `public/people`. Names, firms and records are fictional and unrelated to the people depicted.
