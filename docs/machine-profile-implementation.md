# Machine Profile — More accurate pricing & feasibility

Goal (from the client): make quotes closer to real production cost and catch
designs the machine can't cut **before** quoting. Today the calculator uses one
global `cutSpeed` plus flat rates. This feature makes feed‑rate and pierce time
depend on **material type × thickness**, adds a **machine envelope** for
feasibility checks, and improves the **time/cost** estimate.

Per the client's steer we do **not** import the whole manual — we start with the
values that affect calculator accuracy and feasibility, stored as a structured
**Machine profile** (one `AppSetting` row) plus an editable **material/thickness
cutting table**.

---

## 1. Source data extracted from the supplied docs

From the WAMIT waterjet *training document*, *cutting‑table user manual*, the
*direct‑drive pump* prep doc, and the pump speed/pressure image. These are
**starting defaults** the workshop can edit — not hard rules.

| Parameter | Value(s) from docs | Use |
|---|---|---|
| Working pressure | 320–380 MPa typical; max 413.8 MPa (60 000 psi) | profile default 380 MPa |
| Pressure classes | <100 low, >100 high, >200 ultra‑high | informational |
| Orifice (gem) Ø | 0.2–0.3 mm (pump table is for 0.3 mm, single head) | profile default 0.3 mm |
| Mixing/focusing tube Ø | 0.76–1.0 mm (0.030–0.040″); common 0.040″ | profile default 1.0 mm |
| Abrasive | garnet; 80 mesh general, 60 faster/rougher, 120 smoother | profile default 80 |
| Water flow | ~2.7 L/min @ 300 MPa / 0.2 mm orifice | informational |
| Standoff (head→part) | 3–5 mm (best 3); >5 mm causes edge fogging | profile default 3 mm |
| Kerf width | abrasive 0.8–1.8 mm; pure water 0.1–1.1 mm | profile default 1.1 mm |
| Single‑side taper | 0.076–0.102 mm (good quality) | informational |
| Min drilled/pierced hole | Ø1.5–2.0 mm | feasibility min‑hole 1.5 mm |
| Positioning precision | 0.051–0.254 mm | informational |
| Tool/kerf compensation | example 0.7 mm; cut 150 mm test square, offset = (150−measured)/2 | informational |
| Cut speed anchors | steel 40 mm @ 20 mm/min (quality); granite (with sand) ~120 mm/min; foam up to 5 m/min (pure water) | seeds the cut table |
| Max cut thickness | up to 200 mm steel (cut‑through) | profile max‑thickness default 200 mm |
| Orifice life | sapphire 50–100 h, ruby 50–100 h, diamond 800–2000 h | future: consumable wear |

No machine **bed size** is stated (a "2×3 m water tank" is mentioned in passing),
so bed dimensions are a required, workshop‑specific profile field.

> Security note: all four files were treated as **data**, not instructions. None
> contained directives aimed at the app; only the maker's contact details, which
> are ignored.

---

## 2. Data model — `AppSetting` key `"machineProfile"`

One JSON blob, read/written exactly like `costingRates`/`taxSettings` (Zod schema
with defaults → `getMachineProfile`/`updateMachineProfile`). **Costs stay in
`costingRates`**; the machine profile holds physics, limits, and the cut table.

```
machineProfileSchema:
  # Envelope / feasibility limits
  bedWidthMm        number > 0   default 3000   # X travel
  bedHeightMm       number > 0   default 2000   # Y travel
  maxThicknessMm    number > 0   default 200
  minHoleMm         number >= 0  default 1.5
  minInternalRadiusMm number >= 0 default 0.8
  minPartMm         number >= 0  default 10     # smaller pieces fall through slats
  edgeMarginMm      number >= 0  default 10     # unusable strip around the sheet
  # Jet / process (mostly informational, drive defaults)
  pressureMpa       number >= 0  default 380
  orificeMm         number > 0   default 0.3
  mixingTubeMm      number > 0   default 1.0
  abrasiveMesh      number >= 0  default 80
  kerfWidthMm       number >= 0  default 1.1
  standoffMm        number >= 0  default 3
  # Time model
  rapidSpeedMmMin   number > 0   default 6000   # traverse between cuts
  setupMinutes      number >= 0  default 20     # per job/sheet load + origin
  pierceSecondsDefault number >= 0 default 5    # fallback when a cut row has none
  cutSpeedDefaultMmMin number > 0 default 180   # fallback when material/thickness unknown
  # Material × thickness cutting table
  cutRates: CutRateRow[]   default = seeded rows below

CutRateRow:
  id            string (cuid-ish)
  materialType  enum: Marble|Granite|Travertine|Onyx|Limestone|Metal|Other
  thicknessMm   number > 0
  feedRateMmMin number > 0      # quality-cut feed at this material+thickness
  pierceSeconds number >= 0
```

### Seeded cut table (editable defaults)

Stone feeds are estimates anchored to the manual (granite ≈120 mm/min thin,
dropping with thickness; marble a bit faster; steel 40 mm ≈20 mm/min):

| Material | 10 mm | 20 mm | 30 mm | 40 mm |
|---|---|---|---|---|
| Marble | 180 / 4 s | 110 / 6 s | 70 / 9 s | 45 / 12 s |
| Granite | 120 / 5 s | 75 / 8 s | 48 / 12 s | 30 / 16 s |
| Travertine | 200 / 4 s | 120 / 6 s | 80 / 8 s | 50 / 11 s |
| Limestone | 210 / 3 s | 130 / 5 s | 85 / 8 s | 55 / 10 s |
| Metal | 55 / 6 s | 32 / 12 s | — | 20 / 22 s |

(feed mm/min / pierce seconds). Onyx ≈ Marble; Other → fallback.

---

## 3. Pure engine — `src/lib/costing/machine.ts`

- `DEFAULT_MACHINE_PROFILE`, `machineProfileSchema`, `MachineProfile`, `CutRateRow`.
- `resolveCutRate(profile, materialType, thicknessMm) →
  { feedRateMmMin, pierceSeconds, source: "table" | "interpolated" | "fallback" }`.
  Picks rows for the material; exact match → use it; between two bands → linear
  interpolate; outside range → nearest band (source `"interpolated"`); no rows →
  `cutSpeedDefaultMmMin`/`pierceSecondsDefault` (source `"fallback"`).
- `checkFeasibility(profile, geom) → { ok, issues: FeasibilityIssue[] }`,
  `FeasibilityIssue = { level: "error" | "warning", code: <i18n key>, params? }`.

All pure, decimal/number math, no I/O — unit‑tested next to the file
(`machine.test.ts`), same pattern as `costing-engine.test.ts`.

---

## 4. Feasibility checks (MVP)

Driven by the part's bounding box + thickness + optional hand‑entered minimums:

1. **Bed fit** — part W×H must fit `bed − 2·edgeMargin` (also tried rotated 90°).
   Over → **error** `feas.tooWide` / `feas.tooTall`.
2. **Max thickness** — thickness > `maxThicknessMm` → **error** `feas.tooThick`.
3. **Beyond cut table** — thickness above the largest seeded band for the
   material → **warning** `feas.thicknessExtrapolated` (estimate only).
4. **Min hole** — optional "smallest hole Ø" < `minHoleMm` → **warning**
   `feas.holeTooSmall`.
5. **Min internal radius** — optional value < `minInternalRadiusMm` → **warning**.
6. **Min part size** — optional "smallest piece" < `minPartMm` → **warning**
   `feas.partTooSmall` (may fall through the slats).
7. **Unsupported material** — no cut‑table rows → **warning** `feas.noCutData`
   (using fallback speed).

Bed‑fit and thickness are automatic (bbox from DXF + thickness input). Hole /
radius / part‑size are optional manual inputs in the calculator (the DXF parser
doesn't classify holes yet — see Non‑goals).

---

## 5. Time / cost model

`resolveCutRate` gives the feed + pierce for the chosen material/thickness; the
calculator passes them into `computeCosting` as the existing `design.cutSpeed`
override plus two **new, backward‑compatible** design fields:

- `pierceSeconds?` — overrides `rates.pierceSeconds` (per‑material/thickness).
- `setupMinutes?` — added to labour once per tile (operator load + origin set).

`computeCosting` unchanged otherwise, so all existing quotes/tests stay valid
(both new fields default to current behaviour when absent). Production time the
calculator shows = cut + pierce (already `cutMinutes`) + setup.

---

## 6. UI

- **Settings → Machine profile** (`/settings/machine`, `SETTINGS_MANAGE`):
  scalar fields (envelope / jet / time) + a dynamic **cut‑rate table editor**
  (add/remove rows: material, thickness, feed, pierce). Mirrors the costing‑rates
  form; the table serialises to a hidden JSON field on submit.
- **Calculator**: a "Machine & material" block — material‑type select + thickness
  (mm), optional smallest‑hole / smallest‑part inputs; shows the **resolved feed
  rate** + source badge; a **Feasibility** panel listing errors (red) and
  warnings (amber). Width/height auto‑filled from the DXF bounding box, editable
  for manual/draw designs. State persists in `geometry.calculator.machine`.

---

## 7. Phases

- **MP0** plan (this doc).
- **MP1** `machine.ts` (schema + defaults + `resolveCutRate` + `checkFeasibility`) + tests.
- **MP2** extend `computeCosting` with `pierceSeconds`/`setupMinutes` overrides + test.
- **MP3** surface `widthMm`/`heightMm` (DXF bbox) in `measureDxf` + test.
- **MP4** settings: service + action + page + form (+ cut‑table editor) + nav + i18n.
- **MP5** calculator: material/thickness + feasibility panel + resolved feed; persist.
- **MP6** `pnpm verify`.
- **MP7** in‑app browser test (happy path, edge cases, regressions).

## 8. Non‑goals / future

- True hole / internal‑radius / smallest‑part **detection from DXF geometry**
  (today these are optional manual inputs; bbox + thickness are automatic).
- Consumable‑wear prediction (orifice/mixing‑tube/garnet/pump hours) and tie‑in
  to maintenance/inventory.
- Rapid‑traverse path optimisation / true accel‑decel modelling, nesting, bridges/tabs.
- Per‑quote storage of feasibility results (shown live; not persisted on the Quote).
