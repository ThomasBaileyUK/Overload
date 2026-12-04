# Overload – gym tracker

A free, offline-first iPhone web app: workout logging with progressive-overload suggestions,
Boditrax 2.0 log, calorie calculator and weekly meal plans. All data stays on your phone.

## Put it on your iPhone (free, via GitHub Pages)
1. On github.com create a new **public** repository, e.g. `overload`.
2. **Add file → Upload files**, drag in everything from this folder (keep the `css`, `js`, `icons` folders), **Commit**.
3. **Settings → Pages** → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → **Save**.
4. After ~1 minute your app is live at `https://<your-username>.github.io/overload/`.
5. Open that link in **Safari** on your iPhone → **Share** → **Add to Home Screen**.

## Updating
Upload the changed files to the repo again. The app picks up the new version the next time it's opened twice (it caches itself for offline use).

## Your data
Stored only on the phone (in the Home Screen app). Use **Settings → Back up (JSON)** every few weeks and save it to Files/iCloud Drive.

## Versions & rolling back
Before uploading a new version, save the current one as a branch on GitHub:
branch dropdown (says `main`) → type e.g. `v1.1` → **Create branch v1.1 from main**. Then upload the new files to `main`.
To roll back: **Settings → Pages → Branch** → pick `v1.1` → **Save**. To go forward again, pick `main`.
Your workout data stays on the phone and works with either version.

## Changelog
- **v1.5** – Boditrax screenshots read inside the app (Choose screenshots, on-device text recognition); body figure from the Overload outline icons with brand-styled change states.
- **v1.4.1** – Add the Shortcut button.
- **v1.4** – first-launch setup (with cm/ft-in and kg/st-lb); routine editor Save button; Back returns where you came from; chip rows keep their place; Today shows strength trend and body changes; new body figure by sex; Settings FAQ with visuals, install guide, In development list; two-step Erase.
- **v1.3** – Boditrax body parts: muscle and fat by body part, water split, physique type; import several screenshots at once with an iPhone Shortcut; body map with left/right balance.
- **v1.2.2** – Boditrax import matched to the real Boditrax 2.0 screen (19 fields, body fat % calculated, Change column ignored).
- **v1.2.1** – network-first caching; automatic repair if the app fails to load.
- **v1.2** – notes per exercise and per set; left/right logging for single-arm/leg exercises; per-set weights remembered and planned; comeback after a break (weights scaled for time off + rebuild to previous best); weight finder from your first set; in-session coaching when a set falls short; ease-in sessions; Boditrax import from a screenshot (Live Text).
- **v1.1** – cobalt rebrand and logo; iPhone full-screen fix.
- **v1.0** – first release.
