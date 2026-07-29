////
// Phoenix Cafe Menu Board - Shared Core
// Data model, local storage/sync, and the menu render engine.
// Used by both the admin (admin.js) and the display (display.js).
////

var PC = (function () {
  'use strict';

  var LS_KEY = 'phoenixCafe.menus.v1';
  var CHANNEL_NAME = 'phoenix-cafe-menus';
  var DATA_URL = 'data/menus.json'; // published copy, relative to this folder

  //// ---------- Utilities ----------

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function slugify(text) {
    return String(text || '').toLowerCase().trim()
      .replace(/['"]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'menu';
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  //// ---------- Fonts ----------
  // Fonts available in the Design tab. "href" is the stylesheet that loads
  // the family (null = system font, nothing to load). Families are requested
  // with their full weight range so the font weight sliders work; families
  // with a single weight (Bebas Neue, Anton...) let the browser synthesize.

  var GF = 'https://fonts.googleapis.com/css2?family=';
  var FONTS = [
    { name: 'Bebas Neue',       css: "'Bebas Neue', sans-serif",       href: GF + 'Bebas+Neue&display=swap' },
    { name: 'Oswald',           css: "'Oswald', sans-serif",           href: GF + 'Oswald:wght@200..700&display=swap' },
    { name: 'Anton',            css: "'Anton', sans-serif",            href: GF + 'Anton&display=swap' },
    { name: 'Montserrat',       css: "'Montserrat', sans-serif",       href: GF + 'Montserrat:wght@100..900&display=swap' },
    { name: 'Lato',             css: "'Lato', sans-serif",             href: GF + 'Lato:wght@100;300;400;700;900&display=swap' },
    { name: 'Poppins',          css: "'Poppins', sans-serif",          href: GF + 'Poppins:wght@100;200;300;400;500;600;700;800;900&display=swap' },
    // Google Sans is not formally in the Google Fonts catalog; this older
    // endpoint serves it where available, with Product Sans/Roboto standing
    // in on devices that can't fetch it.
    { name: 'Google Sans',      css: "'Google Sans', 'Product Sans', Roboto, sans-serif",
      href: 'https://fonts.googleapis.com/css?family=Google+Sans:400,500,700&display=swap' },
    { name: 'Roboto',           css: "'Roboto', sans-serif",           href: GF + 'Roboto:wght@100..900&display=swap' },
    { name: 'Playfair Display', css: "'Playfair Display', serif",      href: GF + 'Playfair+Display:wght@400..900&display=swap' },
    { name: 'Cormorant Garamond', css: "'Cormorant Garamond', serif",  href: GF + 'Cormorant+Garamond:wght@300..700&display=swap' },
    { name: 'Lobster',          css: "'Lobster', cursive",             href: GF + 'Lobster&display=swap' },
    { name: 'Pacifico',         css: "'Pacifico', cursive",            href: GF + 'Pacifico&display=swap' },
    { name: 'Courier Prime',    css: "'Courier Prime', monospace",     href: GF + 'Courier+Prime:wght@400;700&display=swap' },
    { name: 'System Sans',      css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", href: null },
    { name: 'Georgia (Serif)',  css: "Georgia, 'Times New Roman', serif", href: null }
  ];

  function fontByName(name) {
    for (var i = 0; i < FONTS.length; i++) {
      if (FONTS[i].name === name) return FONTS[i];
    }
    return FONTS[0];
  }

  // One <link> per family so a family the fonts API doesn't know about can
  // never break the loading of the others.
  var loadedFontHrefs = {};
  function ensureFonts(names) {
    names.forEach(function (n) {
      var f = fontByName(n);
      if (!f.href || loadedFontHrefs[f.href]) return;
      loadedFontHrefs[f.href] = true;
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = f.href;
      document.head.appendChild(link);
    });
  }

  //// ---------- Default theme (every visual knob lives here) ----------

  var DEFAULT_THEME = {
    // Layout
    columns: 2,            // 1-4 columns on the board
    baseSize: 26,          // base font size in px (everything scales from this)
    autoFit: true,         // shrink to fit the screen with no scrolling
    align: 'left',         // left | center
    padding: 2.2,          // board padding, em
    maxWidth: 0,           // content max width in px, 0 = full screen
    sectionGap: 1.5,       // gap between sections, em
    itemGap: 0.85,         // gap between items, em
    columnGap: 2.4,        // gap between columns, em

    // Background
    background: '#161311',
    backgroundImage: '',   // URL, optional
    overlay: 0.55,         // darkness over the background image, 0-0.9

    // Typography
    headingFont: 'Bebas Neue',
    bodyFont: 'Montserrat',
    menuTitleSize: 2.8,    // em, relative to baseSize
    sectionTitleSize: 1.55,
    itemTitleSize: 1.0,
    descSize: 0.7,
    priceSize: 1.0,
    menuTitleWeight: 400,    // font weights, 100-900
    sectionTitleWeight: 400,
    itemTitleWeight: 600,
    descWeight: 400,
    priceWeight: 600,
    menuTitleLine: 1.0,      // line heights (multiplier)
    sectionTitleLine: 1.1,
    itemTitleLine: 1.25,
    descLine: 1.35,
    priceLine: 1.2,

    // Colors
    menuTitleColor: '#f6ecd9',
    sectionTitleColor: '#e8b95c',
    accentColor: '#e8b95c',      // section underline + accents
    itemTitleColor: '#f6ecd9',
    descColor: '#b3a68f',
    priceColor: '#f6ecd9',
    sizeLabelColor: '#93876f',   // size labels (12oz, 16oz) next to prices
    badgeColor: '#c0392b',       // sold out badge background
    badgeTextColor: '#ffffff',

    // Item boxes & featured items
    itemBox: false,              // draw every item in a rounded box
    itemBoxColor: '#221c17',
    itemBoxRadius: 0.5,          // corner radius, em
    featuredColor: '#e8b95c',    // border/star for items marked "featured"

    // Options
    showMenuTitle: true,
    showDescriptions: true,
    uppercaseSections: true,
    sectionDivider: true,        // accent underline below section titles
    soldOutStyle: 'badge',       // badge | strike | hide
    soldOutText: 'SOLD OUT',
    currency: '$'
  };

  //// ---------- Global settings (apply to every menu) ----------

  var DEFAULT_SETTINGS = {
    menuTitle: '',  // board title shown on ALL menus; '' = each menu's own name
    timezone: ''    // IANA zone for schedules (e.g. America/Chicago);
                    // '' = each player's own clock. Signage players often run
                    // UTC, which silently breaks wall-clock schedules.
  };

  //// ---------- Factories ----------

  function newItem(title) {
    return {
      id: uid('item'),
      title: title || 'New Item',
      description: '',
      prices: [{ size: '', price: '' }],
      soldOut: false,
      featured: false
    };
  }

  function newSection(name) {
    return {
      id: uid('sec'),
      name: name || 'New Section',
      items: []
    };
  }

  function newMenu(name) {
    return {
      id: uid('menu'),
      name: name || 'New Menu',
      slug: slugify(name || 'new-menu'),
      themeId: '',         // shared theme this menu follows ('' = custom design)
      themeOverrides: {},  // per-menu tweaks layered over the shared theme
      theme: clone(DEFAULT_THEME),
      sections: []
    };
  }

  // A "location" is a physical screen (Cafe Counter TV, Drive-Thru, ...).
  // Each location has a default menu plus scheduled menu assignments, so
  // many menu boards can run from this one instance.
  function newLocation(name) {
    return {
      id: uid('loc'),
      name: name || 'New Location',
      slug: slugify(name || 'new-location'),
      defaultMenuId: '',
      customDesign: false, // true = this screen styles every menu it shows
      themeId: '',         // shared theme this screen follows (when customDesign)
      themeOverrides: {},
      theme: null,         // the screen's own design (when customDesign is on)
      schedule: []   // list of schedule events, see newScheduleEvent()
    };
  }

  // Weekly recurring (days = [0..6], 0=Sunday) or a single date
  // (date = 'YYYY-MM-DD', which overrides weekly events that day).
  function newScheduleEvent(menuId) {
    return {
      id: uid('evt'),
      menuId: menuId || '',
      days: [1, 2, 3, 4, 5],
      date: '',
      start: '06:00',
      end: '11:00'
    };
  }

  function normalizeState(state) {
    // Fill in anything missing so old/hand-edited data never breaks the app.
    if (!state || typeof state !== 'object') return null;
    if (!Array.isArray(state.menus)) state.menus = [];
    state.version = state.version || 1;
    state.seed = !!state.seed; // true = shipped starter data, never beats real data
    state.settings = Object.assign(clone(DEFAULT_SETTINGS), state.settings || {});
    if (!Array.isArray(state.themes)) state.themes = [];
    state.themes.forEach(function (th) {
      th.id = th.id || uid('theme');
      th.name = th.name || 'Theme';
      th.theme = Object.assign(clone(DEFAULT_THEME), th.theme || {});
    });
    state.menus.forEach(function (m) {
      m.id = m.id || uid('menu');
      m.name = m.name || 'Menu';
      m.slug = m.slug || slugify(m.name);
      m.themeId = (m.themeId && themeById(state, m.themeId)) ? m.themeId : '';
      m.themeOverrides = (m.themeOverrides && typeof m.themeOverrides === 'object') ? m.themeOverrides : {};
      m.theme = Object.assign(clone(DEFAULT_THEME), m.theme || {});
      if (!Array.isArray(m.sections)) m.sections = [];
      m.sections.forEach(function (s) {
        s.id = s.id || uid('sec');
        s.name = s.name || 'Section';
        if (!Array.isArray(s.items)) s.items = [];
        s.items.forEach(function (it) {
          it.id = it.id || uid('item');
          it.title = it.title || '';
          it.description = it.description || '';
          it.soldOut = !!it.soldOut;
          it.featured = !!it.featured;
          if (!Array.isArray(it.prices) || !it.prices.length) it.prices = [{ size: '', price: '' }];
        });
      });
    });
    if (!Array.isArray(state.locations)) state.locations = [];
    state.locations.forEach(function (loc) {
      loc.id = loc.id || uid('loc');
      loc.name = loc.name || 'Location';
      loc.slug = loc.slug || slugify(loc.name);
      loc.defaultMenuId = loc.defaultMenuId || '';
      loc.customDesign = !!loc.customDesign;
      loc.themeId = (loc.themeId && themeById(state, loc.themeId)) ? loc.themeId : '';
      loc.themeOverrides = (loc.themeOverrides && typeof loc.themeOverrides === 'object') ? loc.themeOverrides : {};
      loc.theme = (loc.customDesign || loc.theme)
        ? Object.assign(clone(DEFAULT_THEME), loc.theme || {})
        : null;
      if (!Array.isArray(loc.schedule)) loc.schedule = [];
      loc.schedule.forEach(function (ev) {
        ev.id = ev.id || uid('evt');
        ev.menuId = ev.menuId || '';
        if (!Array.isArray(ev.days)) ev.days = [];
        ev.date = ev.date || '';
        ev.start = ev.start || '00:00';
        ev.end = ev.end || '23:59';
      });
    });
    return state;
  }

  //// ---------- Seed data ----------

  function seedState() {
    var menu = newMenu('Phoenix Cafe');
    menu.slug = 'phoenix-cafe';
    menu.theme.columns = 2;

    var espresso = newSection('Espresso Drinks');
    var latte = newItem('Latte');
    latte.description = 'Double shot of espresso with velvety steamed milk';
    latte.prices = [{ size: '12oz', price: '4.00' }, { size: '16oz', price: '4.75' }, { size: '20oz', price: '5.50' }];
    var mocha = newItem('Mocha');
    mocha.description = 'Espresso, house chocolate, and steamed milk topped with whip';
    mocha.prices = [{ size: '12oz', price: '4.50' }, { size: '16oz', price: '5.25' }, { size: '20oz', price: '6.00' }];
    var caramel = newItem('Caramel Macchiato');
    caramel.description = 'Vanilla, steamed milk, espresso, and caramel drizzle';
    caramel.prices = [{ size: '12oz', price: '4.75' }, { size: '16oz', price: '5.50' }, { size: '20oz', price: '6.25' }];
    var americano = newItem('Americano');
    americano.description = 'Espresso over hot water';
    americano.prices = [{ size: '12oz', price: '3.00' }, { size: '16oz', price: '3.50' }];
    espresso.items = [latte, mocha, caramel, americano];

    var brewed = newSection('Coffee & Tea');
    var drip = newItem('Drip Coffee');
    drip.description = 'Locally roasted, brewed fresh all morning';
    drip.prices = [{ size: '12oz', price: '2.25' }, { size: '16oz', price: '2.75' }];
    var coldBrew = newItem('Cold Brew');
    coldBrew.description = 'Steeped 18 hours, smooth and bold';
    coldBrew.prices = [{ size: '16oz', price: '4.25' }, { size: '20oz', price: '5.00' }];
    var chai = newItem('Chai Latte');
    chai.description = 'Spiced black tea with steamed milk';
    chai.prices = [{ size: '12oz', price: '4.25' }, { size: '16oz', price: '5.00' }];
    var hotTea = newItem('Hot Tea');
    hotTea.description = 'Ask about our rotating selection';
    hotTea.prices = [{ size: '', price: '2.50' }];
    brewed.items = [drip, coldBrew, chai, hotTea];

    var smoothies = newSection('Smoothies');
    var berry = newItem('Berry Blast');
    berry.description = 'Strawberry, blueberry, banana, and apple juice';
    berry.prices = [{ size: '16oz', price: '6.00' }, { size: '20oz', price: '7.00' }];
    var mango = newItem('Mango Sunrise');
    mango.description = 'Mango, pineapple, and orange juice';
    mango.prices = [{ size: '16oz', price: '6.00' }, { size: '20oz', price: '7.00' }];
    smoothies.items = [berry, mango];

    var pastries = newSection('Pastries');
    var muffin = newItem('Blueberry Muffin');
    muffin.prices = [{ size: '', price: '3.25' }];
    var croissant = newItem('Butter Croissant');
    croissant.description = 'Baked fresh daily';
    croissant.prices = [{ size: '', price: '3.75' }];
    var cinnamonRoll = newItem('Cinnamon Roll');
    cinnamonRoll.description = 'House favorite with cream cheese icing';
    cinnamonRoll.prices = [{ size: '', price: '4.25' }];
    cinnamonRoll.soldOut = true;
    pastries.items = [muffin, croissant, cinnamonRoll];

    menu.sections = [espresso, brewed, smoothies, pastries];

    // A small second menu so the scheduling calendar has something to show.
    var breakfast = newMenu('Breakfast');
    breakfast.slug = 'breakfast';
    var bfast = newSection('Breakfast');
    var burrito = newItem('Breakfast Burrito');
    burrito.description = 'Eggs, sausage, potatoes, and cheese in a flour tortilla';
    burrito.prices = [{ size: '', price: '6.50' }];
    var oatmeal = newItem('Steel-Cut Oatmeal');
    oatmeal.description = 'Brown sugar, dried fruit, and toasted almonds';
    oatmeal.prices = [{ size: '', price: '4.50' }];
    var parfait = newItem('Yogurt Parfait');
    parfait.description = 'Greek yogurt, granola, and fresh berries';
    parfait.prices = [{ size: '', price: '5.00' }];
    bfast.items = [burrito, oatmeal, parfait];
    breakfast.sections = [bfast];

    // One sample physical location running the boards.
    var location = newLocation('Cafe Main Screen');
    location.slug = 'cafe-main-screen';
    location.defaultMenuId = menu.id;
    var morning = newScheduleEvent(breakfast.id);
    morning.days = [1, 2, 3, 4, 5];
    morning.start = '06:00';
    morning.end = '11:00';
    location.schedule = [morning];

    return {
      version: 1,
      seed: true, // starter data: loses to any real (user-edited) data
      updatedAt: new Date().toISOString(),
      settings: clone(DEFAULT_SETTINGS),
      menus: [menu, breakfast],
      locations: [location]
    };
  }

  //// ---------- Local storage + cross-tab sync ----------

  var channel = null;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch (e) { /* older browser - storage events still work */ }

  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  function save(state) {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (e) { /* storage full or blocked */ }
    if (channel) {
      try { channel.postMessage({ type: 'update', updatedAt: state.updatedAt }); } catch (e) {}
    }
    return state;
  }

  // cb() is called whenever another tab/window on this device saves changes.
  function subscribe(cb) {
    if (channel) {
      channel.addEventListener('message', function (ev) {
        if (ev.data && ev.data.type === 'update') cb();
      });
    }
    window.addEventListener('storage', function (ev) {
      if (ev.key === LS_KEY) cb();
    });
  }

  //// ---------- Published data (cross-device) ----------

  function fetchPublished() {
    var url = DATA_URL + '?v=' + Date.now();
    return fetch(url, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (json) {
      return normalizeState(json);
    });
  }

  function newerOf(a, b) {
    if (!a) return b;
    if (!b) return a;
    // Real (user-edited) data always beats shipped starter data, no matter
    // what the timestamps say — a redeploy of the app files (which replaces
    // data/menus.json with a freshly-stamped starter copy) must never reset
    // anyone's menus or settings.
    if (!a.seed !== !b.seed) return a.seed ? b : a;
    return String(a.updatedAt || '') >= String(b.updatedAt || '') ? a : b;
  }

  //// ---------- Server sync (same-origin, durable) ----------
  // The menu data lives as a real file on whatever server hosts this app
  // (via api/menus.php - see that file for the storage/locking/backup
  // details), not in any browser's storage and not in a third-party
  // paste-bin. Every device that opens this site talks to the SAME
  // endpoint at the SAME origin, so there is exactly one source of truth
  // no matter how many computers, browsers, or screens are involved.

  var API_URL = 'api/menus.php';
  var TOKEN_KEY = 'phoenixCafe.writeToken';

  function getWriteToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }

  function setWriteToken(token) {
    try { localStorage.setItem(TOKEN_KEY, token || ''); } catch (e) {}
  }

  // One-time reveal of this server's write token, so the first admin to
  // open the app doesn't have to log into the server and read a file by
  // hand. Only works once per server - see api/menus.php.
  function claimWriteToken() {
    return fetch(API_URL + '?claim=1', { cache: 'no-store' }).then(function (res) {
      return res.json().then(function (json) {
        if (!res.ok) throw new Error(json.error || ('HTTP ' + res.status));
        setWriteToken(json.token);
        return json.token;
      });
    });
  }

  function syncGet() {
    return fetch(API_URL, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) { var e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
      return res.json();
    }).then(normalizeState);
  }

  function syncPut(state, opts) {
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getWriteToken() },
      body: JSON.stringify(state),
      keepalive: !!(opts && opts.keepalive)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) {
        if (!res.ok) { var e = new Error(json.error || ('HTTP ' + res.status)); e.status = res.status; throw e; }
        return true;
      });
    });
  }

  function findMenu(state, key) {
    if (!state || !state.menus || !state.menus.length) return null;
    if (!key) return null;
    var k = String(key).toLowerCase();
    for (var i = 0; i < state.menus.length; i++) {
      var m = state.menus[i];
      if (m.id.toLowerCase() === k || (m.slug || '').toLowerCase() === k || slugify(m.name) === k) return m;
    }
    return null;
  }

  function menuById(state, id) {
    if (!state || !id) return null;
    for (var i = 0; i < state.menus.length; i++) {
      if (state.menus[i].id === id) return state.menus[i];
    }
    return null;
  }

  function themeById(state, id) {
    if (!state || !id || !Array.isArray(state.themes)) return null;
    for (var i = 0; i < state.themes.length; i++) {
      if (state.themes[i].id === id) return state.themes[i];
    }
    return null;
  }

  // The design a menu or screen actually renders with: the shared theme it
  // follows (plus its own overrides), or its standalone custom theme.
  function resolveTheme(state, owner) {
    var t = clone(DEFAULT_THEME);
    var shared = owner && owner.themeId ? themeById(state, owner.themeId) : null;
    if (shared) {
      Object.assign(t, shared.theme || {});
      Object.assign(t, owner.themeOverrides || {});
    } else {
      Object.assign(t, (owner && owner.theme) || {});
    }
    return t;
  }

  function findLocation(state, key) {
    if (!state || !state.locations || !state.locations.length) return null;
    if (!key) return null;
    var k = String(key).toLowerCase();
    for (var i = 0; i < state.locations.length; i++) {
      var l = state.locations[i];
      if (l.id.toLowerCase() === k || (l.slug || '').toLowerCase() === k || slugify(l.name) === k) return l;
    }
    return null;
  }

  //// ---------- Schedule resolution ----------

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function localDateStr(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  var DAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  // Wall-clock parts (weekday, HH:MM, date) for schedule matching, in an
  // optional IANA time zone. Without a zone, the device's own clock is used.
  function zoneParts(now, tz) {
    if (tz) {
      try {
        var parts = {};
        new Intl.DateTimeFormat('en-US', {
          timeZone: tz, weekday: 'short', year: 'numeric', month: '2-digit',
          day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
        }).formatToParts(now).forEach(function (p) { parts[p.type] = p.value; });
        return {
          tz: tz,
          day: DAY_INDEX[parts.weekday],
          hm: parts.hour + ':' + parts.minute,
          date: parts.year + '-' + parts.month + '-' + parts.day
        };
      } catch (e) { /* unknown zone - fall back to the device clock */ }
    }
    return {
      tz: '',
      day: now.getDay(),
      hm: pad2(now.getHours()) + ':' + pad2(now.getMinutes()),
      date: localDateStr(now)
    };
  }

  // Which menu should this location's screen show right now?
  // Single-date events beat weekly events; among overlapping matches the
  // one that started latest wins; otherwise the location's default menu.
  // Times are evaluated in the global schedule time zone when one is set, so
  // a player whose clock runs UTC still switches menus at cafe time.
  function activeMenuForLocation(state, loc, now) {
    now = now || new Date();
    var p = zoneParts(now, state && state.settings ? state.settings.timezone : '');
    var day = p.day;
    var hm = p.hm;
    var today = p.date;
    var bestDate = null, bestWeekly = null;

    (loc.schedule || []).forEach(function (ev) {
      if (!ev.menuId) return;
      if (!(ev.start <= hm && hm < ev.end)) return;
      if (ev.date) {
        if (ev.date === today && (!bestDate || ev.start > bestDate.start)) bestDate = ev;
      } else if (ev.days && ev.days.indexOf(day) !== -1) {
        if (!bestWeekly || ev.start > bestWeekly.start) bestWeekly = ev;
      }
    });

    var ev = bestDate || bestWeekly;
    return menuById(state, ev ? ev.menuId : loc.defaultMenuId) ||
      (ev ? menuById(state, loc.defaultMenuId) : null);
  }

  //// ---------- Render engine ----------
  // Renders a menu into a container. The exact same code paints the TV
  // display and the admin live preview, so what you see is what you get.

  function priceText(theme, raw) {
    var p = String(raw == null ? '' : raw).trim();
    if (!p) return '';
    // Prefix the currency symbol only when the value starts with a number
    // (so "Market Price" or "€4" pass through untouched).
    if (/^[\d.]/.test(p)) return (theme.currency || '') + p;
    return p;
  }

  function renderMenu(board, menu, opts) {
    opts = opts || {};
    // opts.theme (a location's custom design) overrides the menu's own theme.
    var t = Object.assign(clone(DEFAULT_THEME), opts.theme || (menu && menu.theme) || {});
    ensureFonts([t.headingFont, t.bodyFont]);

    board.classList.add('pc-board');
    board.style.setProperty('--pc-bg', t.background);
    board.style.setProperty('--pc-overlay', String(t.overlay));
    board.style.setProperty('--pc-heading-font', fontByName(t.headingFont).css);
    board.style.setProperty('--pc-body-font', fontByName(t.bodyFont).css);
    board.style.setProperty('--pc-menu-title-color', t.menuTitleColor);
    board.style.setProperty('--pc-section-title-color', t.sectionTitleColor);
    board.style.setProperty('--pc-accent', t.accentColor);
    board.style.setProperty('--pc-item-title-color', t.itemTitleColor);
    board.style.setProperty('--pc-desc-color', t.descColor);
    board.style.setProperty('--pc-price-color', t.priceColor);
    board.style.setProperty('--pc-size-label-color', t.sizeLabelColor);
    board.style.setProperty('--pc-badge-color', t.badgeColor);
    board.style.setProperty('--pc-badge-text-color', t.badgeTextColor);
    board.style.setProperty('--pc-columns', String(t.columns));
    board.style.setProperty('--pc-column-gap', t.columnGap + 'em');
    board.style.setProperty('--pc-section-gap', t.sectionGap + 'em');
    board.style.setProperty('--pc-item-gap', t.itemGap + 'em');
    board.style.setProperty('--pc-padding', t.padding + 'em');
    board.style.setProperty('--pc-max-width', t.maxWidth > 0 ? t.maxWidth + 'px' : 'none');
    board.style.setProperty('--pc-menu-title-size', t.menuTitleSize + 'em');
    board.style.setProperty('--pc-section-title-size', t.sectionTitleSize + 'em');
    board.style.setProperty('--pc-item-title-size', t.itemTitleSize + 'em');
    board.style.setProperty('--pc-desc-size', t.descSize + 'em');
    board.style.setProperty('--pc-price-size', t.priceSize + 'em');
    board.style.setProperty('--pc-menu-title-weight', String(t.menuTitleWeight));
    board.style.setProperty('--pc-section-title-weight', String(t.sectionTitleWeight));
    board.style.setProperty('--pc-item-title-weight', String(t.itemTitleWeight));
    board.style.setProperty('--pc-desc-weight', String(t.descWeight));
    board.style.setProperty('--pc-price-weight', String(t.priceWeight));
    board.style.setProperty('--pc-menu-title-lh', String(t.menuTitleLine));
    board.style.setProperty('--pc-section-title-lh', String(t.sectionTitleLine));
    board.style.setProperty('--pc-item-title-lh', String(t.itemTitleLine));
    board.style.setProperty('--pc-desc-lh', String(t.descLine));
    board.style.setProperty('--pc-price-lh', String(t.priceLine));
    board.style.setProperty('--pc-item-box-color', t.itemBoxColor);
    board.style.setProperty('--pc-item-box-radius', t.itemBoxRadius + 'em');
    board.style.setProperty('--pc-featured-color', t.featuredColor);
    board.style.setProperty('--pc-align', t.align === 'center' ? 'center' : 'left');
    board.style.backgroundImage = t.backgroundImage ? 'url("' + encodeURI(t.backgroundImage) + '")' : 'none';
    board.classList.toggle('pc-center', t.align === 'center');
    board.classList.toggle('pc-uppercase-sections', !!t.uppercaseSections);
    board.classList.toggle('pc-section-divider', !!t.sectionDivider);
    board.classList.toggle('pc-has-bg-image', !!t.backgroundImage);
    board.classList.add('pc-stacked-prices'); // prices always stack on the right
    board.classList.toggle('pc-item-boxes', !!t.itemBox);
    board.style.fontSize = t.baseSize + 'px';

    board.innerHTML = '';
    var overlay = el('div', 'pc-overlay');
    board.appendChild(overlay);

    var inner = el('div', 'pc-inner');
    board.appendChild(inner);

    if (!menu) {
      var msg = el('div', 'pc-empty', 'Menu not found');
      inner.appendChild(msg);
      return;
    }

    if (t.showMenuTitle) {
      // The global board title (Design tab → Global) overrides every menu's
      // own name; blank falls back to the menu name.
      var settings = opts.settings || {};
      inner.appendChild(el('h1', 'pc-menu-title', settings.menuTitle || menu.name));
    }

    var cols = el('div', 'pc-columns');
    inner.appendChild(cols);

    (menu.sections || []).forEach(function (section) {
      var visibleItems = (section.items || []).filter(function (it) {
        return !(it.soldOut && t.soldOutStyle === 'hide');
      });

      var secEl = el('section', 'pc-section');
      secEl.appendChild(el('h2', 'pc-section-title', section.name));

      var itemsEl = el('div', 'pc-items');
      visibleItems.forEach(function (item) {
        var itemEl = el('div', 'pc-item');
        if (item.featured) itemEl.classList.add('pc-featured');
        if (item.soldOut) {
          itemEl.classList.add('pc-soldout');
          itemEl.classList.add(t.soldOutStyle === 'strike' ? 'pc-soldout-strike' : 'pc-soldout-badge');
        }

        var line = el('div', 'pc-item-line');

        // The prices come FIRST in the markup so that, in the stacked-price
        // float layout, the stack always sits at the very top of the item —
        // a float placed after a long (wrapping) title gets pushed below it.
        // CSS `order` restores the visual title → leader → prices order in
        // the flex layouts.
        var prices = el('div', 'pc-prices');
        (item.prices || []).forEach(function (pr) {
          var txt = priceText(t, pr.price);
          if (!txt) return;
          var priceEl = el('span', 'pc-price');
          if (pr.size) priceEl.appendChild(el('span', 'pc-size', pr.size));
          priceEl.appendChild(el('span', 'pc-amount', txt));
          prices.appendChild(priceEl);
        });
        line.appendChild(prices);

        var titleWrap = el('div', 'pc-item-title-wrap');
        titleWrap.appendChild(el('span', 'pc-item-title', item.title));
        if (item.soldOut && t.soldOutStyle === 'badge') {
          titleWrap.appendChild(el('span', 'pc-badge', t.soldOutText || 'SOLD OUT'));
        }
        line.appendChild(titleWrap);
        itemEl.appendChild(line);

        if (t.showDescriptions && item.description) {
          itemEl.appendChild(el('div', 'pc-item-desc', item.description));
        }
        itemsEl.appendChild(itemEl);
      });

      secEl.appendChild(itemsEl);
      cols.appendChild(secEl);
    });

    if (t.autoFit && !opts.noFit) {
      fitBoard(board, inner, t.baseSize);
    }
  }

  // Fit the base font size to the board: shrink until nothing scrolls, or
  // grow until the content fills the screen (so columns break at the bottom
  // edge instead of leaving empty space). Growth is capped at 3x the
  // configured base size so a near-empty menu doesn't become comically huge.
  function fitBoard(board, inner, baseSize) {
    var size = baseSize;
    var minSize = 8;
    var maxSize = baseSize * 3;
    var guard = 60;

    function overflows() {
      return inner.scrollHeight > board.clientHeight + 1 || inner.scrollWidth > board.clientWidth + 1;
    }

    if (overflows()) {
      while (guard-- > 0 && size > minSize && overflows()) {
        size = size * 0.94;
        board.style.fontSize = size + 'px';
      }
    } else {
      while (guard-- > 0 && size < maxSize) {
        var next = Math.min(maxSize, size * 1.03);
        board.style.fontSize = next + 'px';
        if (overflows()) {
          board.style.fontSize = size + 'px';
          break;
        }
        size = next;
      }
    }
  }

  //// ---------- Public API ----------

  return {
    LS_KEY: LS_KEY,
    DATA_URL: DATA_URL,
    FONTS: FONTS,
    DEFAULT_THEME: DEFAULT_THEME,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    uid: uid,
    slugify: slugify,
    clone: clone,
    ensureFonts: ensureFonts,
    newItem: newItem,
    newSection: newSection,
    newMenu: newMenu,
    newLocation: newLocation,
    newScheduleEvent: newScheduleEvent,
    normalizeState: normalizeState,
    seedState: seedState,
    load: load,
    save: save,
    subscribe: subscribe,
    fetchPublished: fetchPublished,
    sync: { get: syncGet, put: syncPut, claimToken: claimWriteToken, getToken: getWriteToken, setToken: setWriteToken },
    newerOf: newerOf,
    findMenu: findMenu,
    menuById: menuById,
    themeById: themeById,
    resolveTheme: resolveTheme,
    findLocation: findLocation,
    activeMenuForLocation: activeMenuForLocation,
    zoneParts: zoneParts,
    localDateStr: localDateStr,
    renderMenu: renderMenu
  };
})();
