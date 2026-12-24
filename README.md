# ATLAS · مخطط رحلات محلي

ATLAS | Interactive travel planner with itineraries and budgets

تطبيق React وTypeScript مستقل. يبدأ بالإنجليزية ويدعم العربية. اختر دبوسًا أو مدينة من الفهرس، وأضف معلمين إلى اليوم الأول، ثم افتح الجدول وانقل أحدهما إلى اليوم الثاني. غيّر عدد المسافرين، وراجع الميزانية، وافتح الملخص للطباعة أو التصدير.

## Quick start

Node.js 24 and npm

```sh
npm ci
npm test
npm run build
npm run dev
```

Open the local URL printed by the development server. The production build is in `dist/`.

This portfolio demo runs in the browser. Use sample data only.

[Asset credits and licensing](ASSETS.md)

## Travel time and the street map

New trips check the time between visits. Each leg shows an estimate on foot, by public transport or by car, worked out from the straight-line distance plus a usual detour and waiting time (`src/transit.ts`). It is not routing, and the interface says so. A short gap gets a warning and a button that moves the next visit later. Fixed visits never move. Trips saved or imported without a travel check stay off until someone turns it on.

The day route is drawn over a MapLibre GL map with [OpenFreeMap](https://openfreemap.org/) tiles, loaded only when the map is near the screen. Opening an itinerary or summary therefore sends tile requests to tiles.openfreemap.org. No key is needed. Without tiles or WebGL, and in print, the original diagram is shown.

## ATLAS trip snapshots

The planner keeps working locally. Save now sends the current normalized ATLAS trips, language, selected city and bookmarks only after confirmation. This includes trips already imported into the planner. The upload omits source files, undo history, trip names, day notes and traveler aliases. Expense descriptions become numbered labels. Restore replaces this browser's ATLAS data with that sanitized copy. Keep a local JSON export if you need the original labels. Reset removes only the planner's atlas.v1 key through the app adapter.

The server checks trip and participant references, expense splits, schedule overlaps, transfer constraints, travel gaps the traveler set as minutes or speed, and local clock ambiguity. Resolve conflicts before saving. Legacy clocks remain unresolved until the planner converts them. Budget totals are per trip in whole currency units. Actual spending, settlement amounts and traveler balances are integer cents. The server recomputes these values on every snapshot. There is no cross-currency grand total. Snapshots are limited to 512 KiB and 2,500 derived rows.

For local verification run npm test, npm run build and node --experimental-strip-types --test qa/domain-cloud.test.mjs with Node 24. The fixture in qa/fixture.mjs exercises a Paris to Dubai overnight transfer, two visits and a three-person split. To verify the toolbar in a configured test workspace, save a valid demo trip, change a visit, restore, reopen the itinerary and compare the times, expense shares and calendar export.

## Guest workspace API

الحفظ السحابي اختياري لكل متصفح. استخدم بيانات تجريبية فقط. الحفظ والاستعادة والحذف تتم من زر السحابة. مسح ملفات تعريف الارتباط يفقدك الوصول للنسخة المحفوظة.

The local UI works offline after loading. A manual save sends a validated snapshot to a Node Vercel Function. No sign-in is required. The server uses Zod, Drizzle and PostgreSQL. A random HttpOnly cookie identifies this browser for 30 days of inactivity. Only its scoped hash is stored in the database. Restore explicitly before editing a copy from another tab. A version conflict preserves the local changes and rejects the write.

1. Use Node 24 and run `npm ci`. In a disposable local PostgreSQL database run `db/schema.sql` once as an administrator. Set the generated application role's password separately using psql's `\password`.
2. Set `DATABASE_URL` in the server process environment with that restricted role. Use a loopback host for local tests. Never expose the URL through a Vite variable.
3. Run `npm test`, `npm run build`, `npm run test:api` and `npm run preview:api`. The standard front-end dev server alone does not serve the API. Integration tests require a disposable local database.
4. Deploy with the normal build command and a sensitive `DATABASE_URL` pointing to Supabase's transaction pooler on port 6543. Schedule `db/expire.sql` hourly as the migration owner. The build generates the server bundle outside the static site.

The endpoint at `/api/workspace` requires the header `X-Workspace: 1`. GET reads the snapshot. PUT and DELETE require same-origin JSON and a matching version. Writes replace the snapshot and its domain rows in one transaction under row-level security. Limits include 512 KiB input, 2,500 projected rows and 40 writes per IP per minute. Only use sample data.

