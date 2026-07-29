# Phoenix Cafe — Digital Menu Board Platform

A self-contained, web-based digital menu board system (in the spirit of
[ScreenCloud's menu board app](https://screencloud.com/apps/digital-menu-board)).
No build step, no third-party accounts. Requires PHP hosting (any standard
shared host, including Siteground) since the menu data is stored as a real
file on your own server.

| Page | Purpose |
|---|---|
| `index.html` | Landing page — links to the admin and every screen/menu display URL |
| `admin.html` | Manage menus, locations, schedules, styling, and sync |
| `display.html?location=<slug>` | A physical screen — shows whatever menu is scheduled right now |
| `display.html?menu=<slug>` | A screen locked to one specific menu |
| `api/menus.php` | The storage endpoint — see "How storage works" below |

## Features

- **Multiple menus** — create, duplicate, rename, delete; each fully independent.
- **Locations (physical screens)** — define each real TV as a location (Cafe Counter, Drive-Thru…) so many menu boards run from this one instance. Each location has a default menu plus a schedule.
- **Scheduling (Outlook-style week calendar)** — click an empty slot to schedule a menu (e.g. *Breakfast, Mon–Fri 6:00–11:00*); click a block to edit or delete. Weekly repeating events and single-date events (which override weekly ones that day) are both supported. Outside scheduled times the location's default menu shows.
- **Sections & items** — items have a title, description, any number of size/price pairs (blank size = single price; `Market Price` style text works too).
- **Sold out** — one checkbox per item; boards show a badge, strike through, or hide it (per-menu choice).
- **Featured items** — one checkbox per item; the board draws it in a rounded box with an accent border and a ★ (highlight color in Design → Items).
- **Rounded item boxes** — Design → Items can put every item in a rounded box (color + corner radius).
- **Per-screen design** — a location's Design tab can override the design of every menu that screen shows (portrait TVs, screens that need bigger text…). Off by default: each menu's own design is used.
- **Shared themes** — save any design as a named theme and point menus (and screens) at it. Edits on a themed menu become per-menu **overrides**: "Apply to theme" folds them into the theme (updating everything that uses it), "Undo changes" drops them. Deleting a theme leaves every user with its current look as a custom design.
- **Full visual control (Design tab)** — columns (1–4), left/centered alignment, base size, spacing, background color/image + overlay, heading & body fonts (Bebas Neue, Google Sans, Montserrat, Playfair…), per-element sizes, **font weights (100–900)**, **line heights**, and colors, dividers, currency, sold-out treatment. Controls live in five flat sections (Layout, Background, Text, Colors, Items) switched with pills — one compact panel at a time. Prices always stack on the right, pinned to the top of each item, so long titles can never push them around.
- **Global board title** — Design tab → *Global*: one title shown on every menu's board (leave blank to use each menu's own name).
- **Auto-fit** — boards size text automatically: shrinking so nothing ever scrolls, and growing (up to 3× the base size) so the content fills the full screen instead of breaking columns early.
- **Live preview** — rendered by the same engine as the TVs; toggle between **16:9 and 9:16** to match landscape or portrait screens.
- **Automatic updates everywhere** — no publish button needed (a Save Now button exists for impatience).
- **Import/Export** — back up or move everything as a JSON file.

## How storage works

The menu data lives as a real file on **this server** (`data/store.json`,
managed by `api/menus.php`) — not in any browser's storage, and not in a
third-party service. Every device that opens this site — the admin on any
computer, and every TV — reads and writes the *same* file at the *same*
URL, so there is exactly one source of truth no matter how many computers,
browsers, or screens are involved.

- **Reading is open to anyone** who can reach the site (TVs need zero
  setup).
- **Writing requires a write key**, so a stranger who finds a display URL
  can't overwrite your menus. The very first admin to open a freshly
  deployed site gets this key automatically (see `api/menus.php`'s
  one-time `?claim=1`) — nothing to configure for the common case of one
  admin computer.
- To edit from a **second computer**, open **Server Sync** in the admin
  you set up first, copy the write key, and paste it into the new
  browser's Server Sync panel (also under *Save key*). This is a real,
  deliberate step — like sharing a website password — since the key
  controls who can change the live menus.
- Every save is written **atomically** (temp file + rename) under a file
  lock, so two admins saving at the same instant can't corrupt the data.
- Before every save, the previous version is copied into
  `data/backups/` (timestamped, pruned to the most recent 200) — a free
  safety net if something ever needs rolling back. `api/.data/` and
  `data/backups/` are blocked from direct web access (`.htaccess`); the
  write key itself is also never served even if `.htaccess` support is
  ever misconfigured (see the comments in `api/menus.php`).
- `data/menus.json` (bundled with the app) is only the starter sample —
  used before `data/store.json` exists yet, or if the API is briefly
  unreachable. It is never touched by real saves.

### Why this design (and not localStorage, or a free anonymous cloud paste-bin)

An earlier version of this app kept data in each browser's `localStorage`
and synced it through an anonymous, free cloud JSON paste-bin
(jsonblob.com). That could silently strand real edits: any browser/device
that opened the app for the first time minted its **own independent**
sync channel with no way to discover any other one, so a menu created in
one context (a laptop, a different browser profile, a fresh deploy opened
as if for the first time) could simply never reach any other context —
it wasn't lost, just stuck somewhere you weren't looking. Because
everything now goes through one fixed URL on one server you control, that
failure mode is gone by construction.

## Setting up a TV

1. In the admin, create a **location** for the screen (or select a menu for
   an unscheduled screen).
2. Click **Copy** next to its Display URL.
3. Point the TV's browser / ScreenCloud / signage player at that URL.

The display page is completely non-interactive (no controls, hidden cursor),
auto-fits 16:9 or 9:16 screens, and reloads itself every 12 hours as basic
kiosk hygiene. Opening `display.html` with no parameters shows a setup page
listing every available screen and menu URL.

Renaming a menu or location changes its slug (and so its URL) — displays
keep working via id-based URLs, but re-copy the link after renaming if the
TV used the slug URL.

## Deploying to Siteground (or any PHP host)

1. Upload the whole `cafe-menus/` folder (via Site Tools File Manager,
   FTP, or SSH) anywhere under your site's document root.
2. Make sure `api/menus.php` is reachable — visiting
   `https://yoursite.com/.../cafe-menus/api/menus.php` in a browser
   should show JSON, not an error. PHP is enabled by default on virtually
   every Siteground plan; nothing else needs configuring.
3. Open `admin.html`. The first time it loads, it automatically claims
   the server's write key for you — check **Server Sync** to confirm it
   says "Connected."
4. Build your menus, then set up your TVs as above.

If you ever need to move the write key to a second admin browser, see
*How storage works* above.

## Troubleshooting a screen (shows the setup page / "no menu to show")

The setup page prints a diagnosis: the player's clock, the schedule time
zone, and whether it could reach the menu data. Check in this order:

1. **Player clock / time zone** — schedules are wall-clock times. Signage
   players (Yodeck, BrightSign…) often run **UTC**, so "6:00–11:00" never
   matches. Set **Schedule time zone** (on any location's editor, applies to
   every screen, e.g. `America/Chicago`) so schedules ignore player clocks.
2. **No default menu** — outside scheduled times a location falls back to
   its default menu; without one the screen shows the setup page. The admin
   warns about this on the location editor.
3. **Stale URL** — renaming a menu/location changes its slug URL. Re-copy
   the display URL from the admin onto the player.
4. **Player can't reach the server** — the setup page says so, and falls
   back to the built-in sample so the screen never goes blank. Confirm the
   player can open `.../api/menus.php` directly.
5. **Player shows different menus than the admin** — the player is reading
   different data. The setup page warns loudly when it's showing the
   built-in SAMPLE data, and prints when its data was last updated (compare
   with the admin's "Synced" time).

## Data & files

```
cafe-menus/
├── index.html         landing page
├── admin.html/.css    admin app
├── admin.js
├── display.html/.css  TV display
├── display.js
├── shared.js           data model, sync, schedule resolver, render engine
├── api/menus.php        storage endpoint (read/write, auth, backups)
├── api/.data/            write key + lock file - not web-accessible
├── data/menus.json      bundled starter sample (not live data)
├── data/store.json       the real, live menu data (created on first save)
└── data/backups/         automatic timestamped snapshots before each save
```

All data is plain JSON — the Export button gives you the full picture, and
the app fills in any missing fields on import.
