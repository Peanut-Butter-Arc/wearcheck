# WearCheck â€” Before-You-Buy AI Wardrobe & Virtual Try-On Copilot

**HackTheFashion Global'26** Â· Track: **Styling & Wardrobe** Â· Platform: **Android (Expo / React Native) + Next.js Backend (Vercel) + Supabase + Gemini Vision + Clothsy AI**

WearCheck helps online shoppers stop guessing before checkout by connecting what they want to buy with the clothes they **already own**:

1. **Digital Closet & Capsule DNA (Gemini Vision):** Snap existing garments on Android; Gemini auto-tags category, colors, style tags, and season, while **Closet DNA** calculates versatility score, estimated outfit combos, neutral/accent palette balance, and missing wardrobe gaps.
2. **Pre-Buy Compatibility Score (Camera, Screenshot, or Store Link):** Snap in-store, upload a screenshot, or paste any store product link (`POST /api/wearcheck/extract-url`) to get a 0â€“100% compatibility score and concrete outfits built from pieces already in your closet.
3. **Duplicate Guard & Cost-Per-Wear:** Detects near-duplicates already hanging in your closet and estimates real annual wears and cost-per-wear.
4. **Virtual Try-On Studio (Clothsy AI):** Enforces explicit adult (18+) consent, runs server-side `clothsy-ai` calls (`images.upload` + `tryons.create` + `tryons.retrieve`), caches results deterministically by SHA-256(`personHash:garmentHash`) so repeats spend **0 credits**, persists Clothsy's 24h output permanently into Supabase Storage, and presents an interactive Before/After split slider.
5. **Closed Wardrobe Loop & Savings Tracker:** Mark items as **Skip** (tracking impulse spend saved), **Save to Buy**, **Ask a Friend** via Android Share, or tap **Bought It â†’ Add to Closet** to move purchases straight into your digital wardrobe.


---

## Screenshots (Android App)

| Onboarding | Home Studio | Closet & DNA |
|:---:|:---:|:---:|
| ![Onboarding](docs/screenshots/01-onboarding.png) | ![Home Studio](docs/screenshots/02-home-studio.png) | ![Closet DNA](docs/screenshots/03-closet-dna.png) |

| Clothsy AI Live Try-On | Duplicate Guard & Outfits | 18+ Consent & Safety |
|:---:|:---:|:---:|
| ![Clothsy Try-On](docs/screenshots/04-clothsy-tryon-blazer.png) | ![Duplicate Guard](docs/screenshots/05-duplicate-guard-outfits.png) | ![Consent](docs/screenshots/06-profile-consent.png) |

---

## Architecture & Security

```text
â”œâ”€â”€ apps/
â”‚   â”œâ”€â”€ api/                 # Next.js 16 App Router backend API deployed on Vercel
â”‚   â”‚                        # Holds CLOTHSY_API_KEY, GEMINI_API_KEY, SUPABASE_SERVICE_ROLE_KEY strictly server-side
â”‚   â””â”€â”€ mobile/              # Expo SDK 58 React Native Android app (eas.json preview APK ready)
â”œâ”€â”€ supabase/
â”‚   â””â”€â”€ schema.sql           # Postgres tables, strict RLS policies, indexes, and Storage buckets
â””â”€â”€ LICENSE                  # MIT License
```

* **Zero client secrets:** No Clothsy, Gemini, or Supabase secret keys ever touch the Android bundle or repository.
* **Responsible image use:** Explicit 18+ confirmation and try-on consent toggles are required server-side (`403 CONSENT_REQUIRED`) before saving a shopper photo or calling Clothsy AI.

---

## Setup & Running Locally

### 1. Backend API (`apps/api`)
Live production endpoint: `https://wearcheck-api.vercel.app`

To run locally, copy `apps/api/.env.example` to `apps/api/.env.local` and configure:

```env
GEMINI_API_KEY=your_gemini_api_key
CLOTHSY_API_KEY=clothsy_live_...
CLOTHSY_MODE=live            # Use "mock" for zero-credit local testing
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Apply `supabase/schema.sql` to your Supabase Postgres project, then run:

```bash
npm install --prefix apps/api
npm run dev:api
```

### 2. Android App (`apps/mobile`)
`apps/mobile` connects to `https://wearcheck-api.vercel.app` by default (customizable in the **Profile** tab or via `EXPO_PUBLIC_API_URL`):

```bash
npm install --prefix apps/mobile
npm run android
```

### 3. Build an Installable Android Preview APK (Judges / Physical Devices)
```bash
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

---

## Backend API Endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | `GET` | Service status, active `CLOTHSY_MODE`, live Clothsy credits remaining, Gemini & Supabase health |
| `/api/demo/seed` | `POST` | Seeds preloaded "Alex (Demo)" closet (5 items) & cached try-on for instant judge evaluation |
| `/api/profile` | `GET` | Fetches shopper profile and wardrobe/savings counts |
| `/api/profile/photo` | `POST` | Saves adult shopper photo to private Supabase Storage bucket after validating explicit 18+ consent |
| `/api/closet/items` | `GET`, `POST` | Lists wardrobe items; `POST` auto-tags photos with Gemini Vision |
| `/api/closet/items/[id]` | `DELETE` | Removes a wardrobe item |
| `/api/closet/dna` | `GET` | Returns Capsule Wardrobe DNA (versatility score, outfit combos, palette ratio, wardrobe gap tip) |
| `/api/wearcheck/extract-url` | `POST` | SSRF-safe extractor for store product image, title, and price metadata |
| `/api/wearcheck/analyze` | `POST` | Analyzes candidate garment (photo, sample, or `productUrl`) against user's closet |
| `/api/wearcheck/analyses` | `GET` | Lists evaluations with hydrated `latestTryOn` results and cumulative savings summary |
| `/api/wearcheck/analyses/[id]` | `GET`, `PATCH` | Fetches single analysis + `latestTryOn`, or updates verdict (`buy` / `skip` / `pending`) |
| `/api/wearcheck/analyses/[id]/promote` | `POST` | Moves a purchased candidate garment straight into `wardrobe_items` |
| `/api/tryon` & `/api/tryon/[id]` | `POST`, `GET` | Enforces consent, checks SHA-256 cache, invokes Clothsy AI, polls status, and persists results to Supabase Storage |

