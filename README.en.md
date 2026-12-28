# Wizardry Variants Daphne · Offline Guide

[简体中文](README.md) | English

An **offline desktop / Android / iOS (PWA) encyclopedia app** built from the Chinese wiki data of *Wizardry Variants Daphne*. All character, skill, equipment and guide data and images are bundled inside the app — no internet connection is required.

## Download

Go to **[Releases](https://github.com/jl77saka/wizdaphnewiki-offline/releases/latest)**:

| Platform | File | Notes |
|---|---|---|
| Windows | `wizapp.exe` | Double-click to run. Python is NOT required; opens in your default browser |
| Android | `wizapp-android-v1.4.apk` | Android 7.0+ (API 24); install and run (in-place update keeps local data) |
| iPhone / iPad (PWA) | [Open web app](https://jl77saka.github.io/wizdaphnewiki-offline/) | No jailbreak / signing needed: open in Safari → Share → **Add to Home Screen** |

> The Android version has the same features as the Windows version. The first launch may take a few seconds while resources are unpacked.

### iPhone / iPad (PWA) instructions
1. Open <https://jl77saka.github.io/wizdaphnewiki-offline/> in **Safari**;
2. Tap **Share → Add to Home Screen** — a "达芙妮图鉴" icon will appear and launch as a full-screen standalone app;
3. The core shell is cached on first load and works offline; data pages/images are cached as you view them;
4. Ratings, reward timer and achievements are stored in the Home Screen web app's local storage (separate from Safari tabs — always open from the Home Screen icon). Use Export / Import in the timer page to back up timer data.

## Features

### Personal Tier List (Character Ratings)
- Hidden by default — click the **个人排级** (Personal Tier List) button at the top-left of the top bar to open the panel; click again or switch tabs to close it
- S+ / S / A / B / C tiers with **drag-and-drop** character cards
- Click a portrait to edit / view notes: **recommended build & stat allocation** + **character review**
- Export ratings as JSON. On Windows, default ratings are embedded; changes are saved to `ratings.json` next to the exe

### Data Viewer (wiki DataSearcherV2 style, 14 tabs)
- **Characters**: filters by search / rarity / race / attribute / gender / alignment / fate / job
- **Skills**: search, kind, job, source, sub-effect filters; the detail modal follows the wiki skill modal with basic info (type, damage type, job/weapon restrictions, source, summons, etc.), same-name skill switching, multi-action tabs, and a **Detailed Values table** (one row per stat × Lv1…LvN columns, identical values merged into one cell: SP cost, power·stat, threshold, two-handed power/threshold, lower threshold, hit/critical modifiers, range, attack count, and every sub-effect's value, strength, turns, heal/effect amount, application rate, resistance type, target race, etc.)
- **Weapons / Armor**: type buttons, traits, bonus, fairy usability, max-enhance / max-material views, base-stat color comparison
- **Fairy / Junk / Achievements / Items / Shops / Relics / Enemies / Maps / Enemy Pools / Blessings**: all wiki data pages with filters, paging and detail modals
- Characters are sorted by release date (newest first)

### Character Detail (wiki style)
- Basic info: profile, info, Lv.1 initial stats, skills
- **Traits / Stats**: interactive calculator for level (1–70), grade, individual, willpower, discipline, job and manual corrections; growth rate, trait values and derived ability ranges
- **Dialogue**: camp dialogues + tavern dialogues (correct replies highlighted)
- **Gallery**: fate illustrations/avatars/full art, portraits, gacha banners and more
- Skills, equipment, enemies, items and shops are cross-linked across pages

### Reward Timer (wiki DropRecorder style)
- Near / Presets (fixed schedules + 6 areas, 112 entries) / Custom
- Quick record, edit timestamp, history (up to 100 records), last-check time, hide/show, hidden-item filter
- Custom items: add, edit, copy, delete, drag reorder, mark as junk
- Export / import JSON (overwrite / old-first / new-first)

### Guides
- 363 wiki guide pages bundled offline
- Groups: Getting Started, Dungeons & Maps, Quests, Challenge & Events, Bonds, Jobs & Skills, Systems, Special Equipment, Achievements & Misc
- Collapsible groups, title search, in-page links, images, tabbers and collapsible tables are supported
- Inline item / equipment / skill / character / enemy names open their detail pages inside the app

## About the 3D Model Viewer Page

As of v1.4, the in-app **3D model viewer page has been removed**: the model files in `app/` (GLBs, thumbnails and viewer scripts) and the model source/attribution section of v1.3 were removed as well. The installers are correspondingly smaller: Windows `wizapp.exe` about 129 MB (was about 241 MB in v1.3), Android APK about 120 MB (was about 234 MB in v1.3).

The 3D models in earlier versions were a series of works by Sketchfab creator **fiststate** (licensed under CC BY 4.0); those models are no longer included in any version of this project or app.

Related viewers are provided separately from this guide app:
- **Voice (audio) viewer — released**: <https://github.com/jl77saka/wvd-voice-viewer>
- An animation viewer may be released independently in the future (not released yet)

## Data Storage

| Data | Windows | Android |
|---|---|---|
| Character ratings | `ratings.json` next to the exe (falls back to embedded defaults) | WebView local storage (`localStorage`) |
| Reward timer | Browser `localStorage` | WebView local storage |
| Achievement checks | Browser `localStorage` | WebView local storage |

> On Windows the local server exits automatically about 4 seconds after the browser is closed.  
> On Android, reinstalling/updating keeps local data; uninstalling or clearing app data resets to embedded defaults.

## Project Structure

```
├── app/                  # Offline web app (HTML/CSS/JS, data, images, guide pages)
├── server.py             # Windows local HTTP server (stdlib only, PyInstaller entry)
├── default_ratings.json  # Embedded default ratings (101 entries)
├── android/              # Android WebView shell source (MainActivity / Manifest / icon)
└── tools/                # Python scripts used to scrape and generate the data
```

## Build

### Windows exe
```bash
pip install pyinstaller
pyinstaller --onefile --noconsole --clean --name wizapp \
  --add-data "app;app" --add-data "default_ratings.json;." server.py
```

### Android APK
Using Android SDK (platform 34 / build-tools 34.0.0) and JDK 17:
1. Copy `app/` to `assets/www/`;
2. `aapt2 compile --dir res -o res.zip`, then `aapt2 link` with manifest, resources and assets;
3. Compile `MainActivity.java` with `javac` (make sure `MainActivity$1.class` is included), convert with `d8` to `classes.dex` and add it to the APK;
4. `zipalign` and sign with `apksigner`.

## Data Source & Disclaimer

- Data and images were scraped from the [Wizardry Variants Daphne Chinese Wiki](https://wizdaphne.huijiwiki.com) (Data namespace + main-namespace guide pages).
- As of v1.4 no 3D models are included; models in earlier versions were by Sketchfab creator **fiststate**, licensed under CC BY 4.0 (see "About the 3D Model Viewer Page" above).
- This is an unofficial fan-made offline tool, not affiliated with the game or the wiki. All game content, images and related materials belong to their respective rights holders; for study and personal use only.
