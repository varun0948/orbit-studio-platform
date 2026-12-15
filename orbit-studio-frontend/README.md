# Orbit Studio frontend

The React 19 / React Router 7 / Tailwind 4 / Vite application implements Phase 1 workspace discovery, bookings, inquiries, owner management, and administration. The Orbit Studio visual identity uses ivory, forest green, terracotta, local fonts, and workspace photography. All browser API requests use relative `/api` URLs with the HttpOnly session cookie.

## Run locally

Use Node.js 22.18 or a compatible later version. From the backend folder, configure the existing `.env`, then:

```powershell
npm ci
npm run migrate
npm run dev
```

The database needs migrations 001–008. In this frontend folder:

```powershell
npm ci
npm run dev
```

Open the URL Vite prints, normally `http://localhost:5173`. The API defaults to port 5000. If Vite chooses another port, add its exact origin to the backend's `ALLOWED_ORIGINS` before using authentication or other mutations. Avoid running duplicate servers.

`ORBIT_STUDIO_API_TARGET` optionally changes the development or preview proxy target. Vite also accepts the legacy `FLEXO_API_TARGET` setting when the new setting is empty. The default is `http://localhost:5000`.

## Choose PostgreSQL or MongoDB

The original `../flexo-spaces-backend` uses PostgreSQL on port **5000**. The independent `../flexo-spaces-backend-mongodb` uses MongoDB on port **5001**, with the same `/api` routes and response format. Both API servers can run together. Each frontend instance uses one backend.

From this frontend folder, run **`npm run dev:postgres`** or **`npm run dev:mongodb`**. Stop Vite with Ctrl+C before switching on the same port, then restart with the other command and reload the browser. Matching preview commands are `npm run preview:postgres` and `npm run preview:mongodb`. The existing `npm run dev` and `npm run preview` keep the original default.

Accounts, workspaces, bookings, and sessions belong to the selected database; there is no automatic copying or synchronization. MongoDB uses the separate `flexo_mongo_session` cookie. Sign in with an account that exists in the selected database. No React page, form, route, or API client needs to be edited when switching.

For local MongoDB startup, its replica set, sample accounts, and MongoDB Compass connection, see [the MongoDB backend guide](../flexo-spaces-backend-mongodb/README.md). The Vite proxy is for development and preview; a deployed site needs its server-side `/api` rewrite pointed at the selected backend.

## Launch locations

Eight clearly labeled fictional workspaces cover **Bodakdev (Ahmedabad)**, **Connaught Place (Delhi)**, and **MG Road (Bengaluru)**, across shared desks, private cabins, and meeting rooms. Sixteen amenity definitions support realistic filtering. Sample rates, capacities, addresses, and photographs do not represent a verified operator or an actual reservation offer.

From the backend folder:

```powershell
npm run migrate
npm run seed:ahmedabad
```

This setup is restricted to a local non-production database and is idempotent. It preserves existing accounts and edited sample listings. The dedicated sample operator has no usable login password by default. To enable its local review login, supply a password in `DEMO_CATALOG_PASSWORD` and run that script again; only this reserved sample operator is changed. Do not put passwords in source files or command-line arguments.

For a full role demonstration, use the backend's existing `npm run seed` on a separate migrated `flexo_demo_*` database, with `SEED_PASSWORD` supplied through the environment. It creates `member`, `owner.bengaluru`, `owner.pune`, and `admin` at `flexo.example.test`. The sample catalog setup adds `ahmedabad.catalog@flexo.example.test`. Choose the password privately; none is committed here. Public registrations always create ordinary users. Real owner access follows application review, and production administrators need trusted operator provisioning.

## Routes

| Access | Routes | Experience |
| --- | --- | --- |
| Public | `/`, `/gallery` | Homepage, animated FAQs, inline facilities, gallery filters and keyboard lightbox |
| Public | `/plans`, `/perks` | Photo-reveal plan catalog and benefits linked to existing discovery and account flows |
| Public | `/workspaces` | Capacity, area, budget, city/locality, amenities, work-style matching, dated availability, sorting, pagination, removable filters |
| Public | `/workspaces/:id` | Listing details, photos, workspace-zone date picker, live quote, booking review, four inquiry types |
| Public | `/amenities`, `/locations` | API-backed discovery links |
| Guest | `/login`, `/register` | Existing rich auth screens, cookie flows, safe return paths |
| Public / user | `/request-tour`, `/become-an-owner` | Request selection and authenticated submission; owner application and status |
| Member or owner | `/dashboard`, `/dashboard/bookings`, `/dashboard/bookings/:id` | Personal activity, quotes, approval history, cancellation, completed-booking ratings |
| Member or owner | `/dashboard/inquiries`, `/dashboard/inquiries/:id` | Questions, visits, meetings, and separate introduction decisions |
| Signed in | `/account` | Profile editing, work styles, introduction consent, email preferences |
| Owner | `/owner`, `/owner/bookings`, `/owner/inquiries` | Operational overview and filtered request queues |
| Owner | `/owner/workspaces`, `/owner/workspaces/new`, `/owner/workspaces/:id/edit` | Drafts, photos, prices, amenities, review submission and pause |
| Owner | `/owner/workspaces/:id/schedule` | Weekly hours, date blocks, confirmed booking calendar |
| Admin | `/admin/dashboard` | Dated KPI snapshot and paginated activity |
| Admin | `/admin/owners`, `/admin/workspaces`, `/admin/amenities`, `/admin/users` | Owner verification, listing moderation, amenity editing, account overview |

`/apply-owner` retains its redirect to `/become-an-owner`. Old notification links such as `/dashboard?booking=ID` or `?inquiry=ID` open the relevant detail page. Unknown app routes show the existing 404 screen.

## Video-inspired interactions

The 27 November 2026 update follows the supplied `paragraphBusiness.mp4` recording (5 minutes 29 seconds). The full timeline was reviewed, including the plan photo expansion around 02:22, Facilities dropdown around 03:29, and Perks page around 04:00.

- **Plans:** `/plans` uses the recording's white four-column grid with corner photographs that reveal a full background on hover or keyboard focus. Nine views link to supported workspace types, team capacity, whiteboard rooms, quiet spaces, and the three launch neighbourhoods. There is no default or persistent card selection. Current rates and availability remain in the existing catalog. Cards stack into two columns on tablet and one on phones.
- **Navigation:** a compact sticky header provides Plans, Facilities, and live Locations dropdowns. Keyboard arrows, Home/End, Escape, outside clicks, visible focus, and a scrollable narrow-screen menu support access without hover.
- **Facilities:** homepage Amenities/Perks tabs use arrow-key navigation, plain informational tiles, and inline View all / Show fewer controls. The standalone Amenities page groups all API entries, including future custom amenities, into icon grids with catalog filters. `/perks` describes available features and links to those flows.
- **Motion:** photo masks, gentle intro settling, shared one-time scroll reveals, and quick control transitions respect the existing reduced-motion preference. This pass adds no backend endpoints or dependencies.

Source files changed in this pass: `src/App.jsx`, `src/App.css`, `src/index.css`, `src/Pages/Home.jsx`, `src/Pages/Amenities.jsx`, `src/Pages/Plans.jsx`, `src/Pages/Perks.jsx`, `src/component/AppShell.jsx`, `src/component/NavDropdown.jsx`, `src/component/HomeSections.jsx`, `src/component/HomeFacilities.jsx`, `src/component/FacilitiesNavigation.jsx`, `src/component/FacilityIcons.jsx`, and `src/lib/facilities.js`. This README was updated too.

Verification: production build, lint, and all 17 existing frontend tests passed. Browser checks at 375×812, 768×1024, and 1440×900 covered layout, loaded images, overflow, dropdowns, comparison selection, tab navigation, and type/amenity/neighbourhood filter links. No browser console warnings or errors were observed during that pass. Sign-in/register navigation and the existing password-visibility control were checked; authenticated sign-in/sign-out submissions were not repeated in this visual pass. Reduced motion was checked through the shared hook tests and CSS rules, rather than browser media emulation. Pure mouse hover was inspected in the handlers and styles; the automated browser controls verified the same expansion through focus and selection. Phone/tablet checks used viewport sizing, not a physical touch device.

Screenshots: [desktop plans](output/video-polish/plans-desktop.jpg), [mobile plans](output/video-polish/plans-mobile.jpg), [tablet plans](output/video-polish/plans-tablet.jpg), [mobile navigation](output/video-polish/navigation-mobile.jpg), and [desktop facilities](output/video-polish/facilities-desktop.jpg).

## Homepage redesign from the supplied video

The homepage follows the recording's photo-led composition: a full-width opening photograph, a split introduction, two lead workspace photographs beside the plans introduction, four-column catalog photo rows, a mint quote/lobby/benefits section, a photographic catalog-count banner, moving audience rows, a dark geometric amenities grid, a white invitation, staggered journey cards, FAQs, client testimonials, and a split light/dark footer. Workspace search is available on `/workspaces`. The homepage header also frames the redesigned `/plans` page; the reference-style footer is shared across all routes.

The refinements restore the "Make room for better work" hero text with a readable gradient, remove on-image controls and floating shortcuts, and make the four statistic tiles non-clickable. Amenities and Perks tiles are informational: View all expands their remaining entries in place, and Show fewer collapses them without navigation. Hidden entries are inert and excluded from the accessibility tree. `/plans` replaces the former radio selection and comparison panel with the reference-style photo-reveal grid described above.

The 28 November update makes the three Why Orbit Studio rows informational too. Join us has an image beside the copy, a rounded Book a tour button to the existing `/request-tour` route, and no quick-search form. The latest photo-fit refinement uses a responsive 4:5 portrait frame matching the supplied building image, preserving the complete façade rather than cropping it into a landscape box. The hero and Join us photographs use a three-second Morph + Slide transition: gentle horizontal movement, a gradually reshaping rounded mask, subtle scaling, and an opacity blend. A new transition begins every three seconds, including the last-to-first image. The outgoing photograph stays underneath to prevent blank edges. The pause/resume button and text remain removed, and hovering does not interrupt these control-free slideshows. Playback still stops for reduced motion, hidden browser pages, and offscreen images. The sticky header has an explicit stacking order to stay above the rotating photographs.

Changed source for the 28 November update: `src/Pages/Home.jsx`, `src/component/HomepageSections.jsx`, `src/component/PhotoCarousel.jsx`, and `src/App.css`. The latest motion refinement changes only `PhotoCarousel.jsx`, `App.css`, and this README. Build, clean lint, and all 17 existing frontend tests passed. Earlier checks at 375×812, 768×1024, and 1440×900 verified the informational Why Orbit Studio rows, removed search, tour destination, keyboard focus, and responsive layout. The latest desktop checks observed successive hero changes 2960/3064 ms apart and a Join us change after 3035 ms, including hero wraparound. Computed styles confirmed the morph/slide keyframes, animated mask, and three-second duration. The latest phone check found zero image controls, no horizontal overflow, and no missing images. Reduced motion was checked through the existing hook tests and CSS/source review, without browser media emulation. No authentication or API behavior was changed.

The default API target at `localhost:5000` was offline during the 28 November visual checks (Vite reported connection refused). Live authentication, catalog requests, and tour submissions were not revalidated; the existing request route and client behavior were preserved.

Current Join us screenshot: [desktop captured during the Morph + Slide blend](output/join-us-update/join-us-morph-slide-desktop.jpg).

The **Client testimonials** section is the homepage's final section, after the FAQs and directly before the shared footer. The latest version follows the video around 01:15–01:26: a dark photographic backdrop, alternating mint/white speech bubbles at staggered heights, circular portraits, and author, role, and company captions. Four fictional client profiles and their quotes are explicitly labeled as samples. The original AI-generated portraits are optimized local 256 × 256 WebP assets; generation mode, exact prompts, and source paths are recorded in [portrait provenance](src/assets/testimonials/SOURCES.md). They do not represent verified client endorsements.

The carousel shows three stories on desktop, two on tablet, and one on phones. It advances every three seconds with a 750 ms slide, then reverses at the first and last stories to move automatically in both directions. Manual keyboard movement still wraps around seamlessly. The pager buttons and Left/Right/Home/End keys select stories, and touch swipe handlers preserve vertical scrolling. Autoplay runs regardless of cursor or focus position and continues independently of transition events, so it cannot get stuck waiting for an animation callback. Reduced motion disables autoplay and makes manual movement immediate; hidden browser tabs pause playback. Existing shared one-time reveals remain in use.

To add approved testimonials, edit the `testimonials` array in `src/component/HomepageTestimonials.jsx`: replace `quote`, `author`, `role`, `company`, and `portrait`, then set that entry's `sample` to `false`. The sample note disappears when all entries are approved. Existing booking feedback records contain ratings, not public client quotes, so this section adds no API requests or backend changes.

The **shared footer** now follows the supplied Perks-page screenshot: a wide white brand/contact panel, three link columns on an original dark geometric pattern, and a full-width copyright bar with contact/location shortcuts and Back to top. Navigation, Plans, and Services use existing routes and supported catalog filters. Tablet layouts stack the contact panel above three columns; phone layouts use two link columns with comfortable tap targets. Direct login and Perks loads include the footer styles.

Real email, phone, website, and head-office details are pending. Add approved values to `src/lib/siteDetails.js`. Empty fields use the existing inquiry, tour, homepage, and workspace location links.

Latest changed files: `src/component/HomepageTestimonials.jsx`, `src/component/HomepageSections.jsx`, `src/component/HomepageFooter.jsx`, `src/component/AppShell.jsx`, `src/App.css`, `src/lib/siteDetails.js`, `src/assets/footer-pattern.svg`, the four WebP files and `SOURCES.md` in `src/assets/testimonials/`, and this README.

Verification for the footer and initial testimonial update: production build, clean lint, and all **17 frontend tests** passed. Browser checks at 1440×900, 768×1024, and 375×812 verified the responsive story counts, loaded portraits, no horizontal overflow, keyboard story selection and wraparound, hover pause beyond five seconds, bubble/portrait hover transforms, and the original autoplay timing. Footer checks verified the split proportions, stacked layouts, visible keyboard focus, Back to top, and the Workshop rooms link opening the existing catalog with Whiteboard checked. Direct login rendering retained its form and one styled footer, with no console warnings/errors. Authentication submissions were not repeated. Reduced motion was reviewed in the source and existing shared hook tests; browser preference emulation and physical touch swipe were not tested.

Current screenshots: [desktop testimonials](output/testimonials/video-testimonials-desktop.jpg), [mobile testimonials](output/testimonials/video-testimonials-mobile.jpg), [desktop footer](output/footer-reference/footer-desktop.jpg), and [mobile footer](output/footer-reference/footer-mobile.jpg).

The latest timing/alignment refinement changes only `src/component/HomepageTestimonials.jsx`, `src/App.css`, and this README. The two plan photographs and their labels now share identical top positions, with the former second-card stagger removed at every breakpoint. The attached building file exactly matches the existing local asset, so no replacement image or new dependency was needed. Build, clean lint, and all 17 tests passed again. Browser measurements at 1440×900, 768×1024, and 375×812 confirmed equal plan-image heights and label positions, the 4:5 building frame, no missing images, and no horizontal overflow. The observed automatic story sequence was Nisha → Rohan → Meera → Rohan → Nisha → Aarav → Nisha, with successive intervals approximately 2.92–3.04 seconds and a 750 ms transform transition. Mobile ArrowRight selected the next story correctly; no console warnings/errors were observed. Authentication and API code are unchanged.

Latest fit screenshots: [desktop building](output/homepage-fit-update/building-desktop.jpg), [mobile building](output/homepage-fit-update/building-mobile.jpg), [desktop plan alignment](output/homepage-fit-update/plans-desktop.jpg), [tablet plan alignment](output/homepage-fit-update/plans-tablet.jpg), and [mobile plan alignment](output/homepage-fit-update/plans-mobile.jpg). Browser timing observations are saved in `output/homepage-fit-update/slide-timing.json`.

The counters use current API totals, and sample listings remain marked. Audience and booking-journey content retains the existing product explanations. The existing shared observer handles section reveals. Motion, photo feedback, expansions, and count-up effects respect reduced motion. Workspace image provenance and prompts remain in [SOURCES.md](src/assets/workspaces/SOURCES.md).

Changed source for these refinements: `src/Pages/Home.jsx`, `src/Pages/Plans.jsx`, `src/App.css`, `src/component/AppShell.jsx`, `src/component/HomepageSections.jsx`, and `src/component/PhotoCarousel.jsx`. This README was updated too. Authentication, API calls, backend selection, proxy, and booking-flow code are unchanged.

Validation on 27 November 2026: production build, lint without warnings, and all 17 frontend tests passed. Browser checks at 375×812, 768×1024, and 1440×900 found no horizontal overflow or failed images. The hero and introduction have zero photo controls; the statistics and homepage facilities contain zero links. Amenities expand from 6 to 16 and perks from 4 to 8, with collapse and arrow-key/Enter operation verified without changing the URL. Plans display 8 cards without radios or selection state; the photo feedback resets when hover/focus leaves, and keyboard focus has a visible outline. The workshop card opened the existing meeting-room catalog with Whiteboard checked and three API-backed results. A clean browser session had no console warnings or errors.

Reduced-motion handling was checked through the shared reveal tests and stylesheet review; an OS/browser media preference override and physical touch devices were not used. Authenticated sign-in/sign-out submissions were not repeated in this visual pass.

Latest screenshots: [desktop hero](output/homepage-refinements/home-desktop.jpg), [mobile hero](output/homepage-refinements/home-mobile.jpg), [expanded amenities](output/homepage-refinements/amenities-expanded-desktop.jpg), [desktop Plans](output/homepage-refinements/plans-desktop.jpg), [tablet Plans](output/homepage-refinements/plans-tablet.jpg), and [mobile Plans](output/homepage-refinements/plans-mobile.jpg).

## Demo flow

1. Browse the catalog. Combine Ahmedabad / Bodakdev, people, area, budget, required amenities, and an optional work-style preference.
2. Open a listing. Choose a future half-hour interval in its displayed time zone, for up to eight hours within the next 90 days.
3. Review the complete quote and notes. Sign in if needed; the draft is restored. Review again and request a booking.
4. Sign in as the owning operator in a separate session. Review the pending booking and approve or reject it. The requester sees the status and timeline. Approval reserves inventory; pending requests do not.
5. Try a conflicting interval, cancel an eligible future booking, and refresh availability.
6. Submit an owner application, approve it as administrator, then create a draft, save opening hours, submit it, and publish it through the admin review queue.
7. Opt two teams into introductions in their profiles. A target needs a confirmed or completed booking at the chosen workspace and a shared work style. The owner selects an eligible team. Each participant accepts separately; email appears only when returned by the server after mutual consent.
8. Save your email preferences and an optional contact phone number from your profile.
9. After a completed booking, submit satisfaction and, for an attributed search, match ratings. Inspect the admin KPI snapshot and its backing counts.

## Reliability and privacy

- Auth bootstrap and route guards distinguish temporary failures from a signed-out session. Sign-out sends JSON `{}`, clears private drafts, and preserves the retry flow.
- Booking and inquiry creates reuse an idempotency key for an unchanged payload after an ambiguous failure. Changed inputs create a new key.
- Active dated catalog/detail views refresh every ten seconds, pause in hidden tabs, back off on errors/429, and refresh on focus. Quotes need a successful check newer than 25 seconds before submission.
- A changed price or interval requires explicit review again. Owners/admins reconcile stale versions; schedule updates also advance the listing version.
- Inquiries refresh without clearing an owner’s typed reply. Authorization failures clear private records. Contact email is hidden when revalidation fails.
- Gallery and FAQ controls support keyboard operation. Closed FAQ answers are inert. The reduced-motion preference removes transitions, animations, and smooth scrolling.

## Checks

```powershell
npm test
npm run lint
npm run build
npm run preview
```

Production output is `dist/`. Build, lint, 17 frontend tests, and 17 isolated backend tests passed on 26 November 2026. See [Phase 1 coverage](docs/PHASE1_COVERAGE.md) for the requirement checklist, evidence, and browser limits. Logs and available screenshots are in `output/phase1/`.

## Notifications and deployment

The PostgreSQL backend uses an asynchronous outbox, Resend for inbox delivery, and local capture for simulated emails. `npm run worker` processes one batch. Schedule it on the deployed backend.

Real delivery requires `NOTIFICATION_MODE=provider`, `RESEND_API_KEY`, `RESEND_FROM` on a verified domain, and `APP_PUBLIC_ORIGIN` for email links. Use test inboxes for provider acceptance checks.

Follow [backend deployment instructions](../flexo-spaces-backend/DEPLOYMENT.md). Build this app with `npm run build` and publish `dist`. Proxy `/api/*` to the authorized HTTPS Express origin **before** the SPA fallback. Keep secrets in the backend. Verify direct route reloads, cookies, API 404s, worker scheduling, backup recovery, and provider delivery on staging. The 99.5% uptime figure is an operational target that needs deployed monitoring evidence.

Native apps, payments, dynamic/AI pricing, ERP/accounting integrations, offline bookings, and long-term leases remain outside Phase 1.
