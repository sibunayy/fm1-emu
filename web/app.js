// The app view: the playable FM-1 filling the screen, for an iPad first (or the page added to the Home
// Screen). index.html's head script sets <html data-app> when it was picked (?app=1, the full site's
// App view link; remembered, ?app=0 goes back); style.css lays it out. Over the synth sits one slim bar: the firmware's name (it opens
// the library) and small buttons for search, a random firmware, favourite, bookmark, settings and
// full screen. The library sheet has categories, favourites, bookmarks (a firmware with its clock
// and theme), categories of your own, and your own firmware sources: a .fwsc link, a firmware list
// (.json, in this page's firmwares.json format) or a GitHub repository. All of it is kept in this
// browser (localStorage), nowhere else.
(() => {
  const root = document.documentElement;
  if (!root.hasAttribute("data-app")) return;
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const KEY = "fm1app.";
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
  const keep = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* private mode */ } };
  const params = new URLSearchParams(location.search);

  // icons: 24 px line drawings
  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const STAR = svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"/>');
  const BOOKMARK = svg('<path d="M7 3.5h10a1 1 0 011 1v16l-6-4-6 4v-16a1 1 0 011-1z"/>');
  const FOLDER = svg('<path d="M3.5 7a1.5 1.5 0 011.5-1.5h4l2 2.5h8a1.5 1.5 0 011.5 1.5v8.5A1.5 1.5 0 0119 19.5H5A1.5 1.5 0 013.5 18z"/><path d="M12 11v5M9.5 13.5h5"/>');
  const TRASH = svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>');

  // ------------------------------------------------------------ what is kept
  let favs = new Set(load("favs", []));                 // firmware keys: a catalog id, or "src:" + package URL
  let marks = load("marks", []);                        // [{ name, key, pkgName, mhz, theme, at }]
  let cats = load("cats", {});                          // { category name: [keys] }
  let sources = load("sources", []);                    // [{ url, label, items: [{ name, package, author, version, about }] }]
  const saveAll = () => { keep("favs", [...favs]); keep("marks", marks); keep("cats", cats); keep("sources", sources); };

  // ------------------------------------------------------------ the page's own controls (main.js runs them)
  const fwSel = $("fw"), mhzSel = $("mhz"), themeSel = $("theme"), title = $("title");
  const has = (sel, v) => !!sel && [...sel.options].some((o) => o.value === String(v));
  const change = (sel, v) => { if (has(sel, v) && sel.value !== String(v)) { sel.value = String(v); sel.dispatchEvent(new Event("change")); } };
  const linkedKey = () => (params.get("package") ? "src:" + params.get("package") : null);
  const currentKey = () => (fwSel.value === "link" ? linkedKey() : fwSel.value);

  // ------------------------------------------------------------ the catalog and the built-in categories
  const KINDS = [
    ["groove", "Grooveboxes", /groovebox|sequencer|tracker|drum machine|step|beat|909|808|303|acid|jungle|break/],
    ["synth", "Synths", /synth|fm |operator|oscillator|wavetable|organ|piano|poly|mono|engine/],
    ["ambient", "Ambient", /ambient|generative|drone|writes itself|endless|soundscape|self-playing/],
    ["sample", "Samplers", /sampl|slice|chop|amen/],
    ["tool", "Tools & MIDI", /midi (controller|processor|monitor|router)|usb audio|interface|controller|editor|tuner|router|effects|lesson|teach|agent/],
  ];
  let items = [];                                       // the page's catalog, as the library lists it
  let shots = {};
  let blurbs = {};                                      // a sentence or two on each firmware (blurbs.json: from its catalog text)
  let pop = {};                                         // popular.json: each firmware's GitHub stars and forks, from one dated snapshot
  const firstWords = (about) => {                       // a firmware from your own source: the start of its own text
    const s = (about || "").replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/).slice(0, 2).join(" ");
    return s.length > 190 ? s.slice(0, 189).replace(/[\s,;:]+\S*$/, "") + "…" : s;
  };
  const shotOf = (id) => (shots[id]?.v ? `shots/${encodeURIComponent(id)}.webp?v=${shots[id].v}` : null);
  const tagsOf = (f) => { const t = `${f.name} ${f.about || ""}`.toLowerCase(); return KINDS.filter(([, , rx]) => rx.test(t)).map(([k]) => k); };
  async function loadCatalog() {
    try { shots = await (await fetch("shots/shots.json")).json(); } catch { shots = {}; }
    try { blurbs = await (await fetch("blurbs.json")).json(); } catch { blurbs = {}; }
    try { pop = (await (await fetch("popular.json")).json()).stars || {}; } catch { pop = {}; }
    let list = [];
    try { list = (await (await fetch("firmwares.json")).json()).firmwares || []; } catch { /* the page says so in its status line */ }
    items = list.filter((f) => !f.untested && !f.byo).map((f) => ({
      key: f.id, name: f.name, author: f.author || "", version: f.version || "", about: f.about || "", tags: tagsOf(f), shot: shotOf(f.id),
      blurb: blurbs[f.id] || firstWords(f.about), stars: pop[f.id]?.[0] ?? null, forks: pop[f.id]?.[1] ?? 0,
    }));
    syncDesc();
    if (open === "library") render();
  }
  const sourceItems = () => sources.flatMap((s) => s.items.map((f) => ({
    key: "src:" + f.package, name: f.name, author: f.author || s.label, version: f.version || "", about: f.about || "", tags: tagsOf(f),
    shot: null, source: s.label, blurb: firstWords(f.about),
  })));
  const allItems = () => [...items, ...sourceItems()];
  const byKey = (k) => allItems().find((i) => i.key === k);

  // ------------------------------------------------------------ playing a firmware
  function play(key, setup) {
    if (key.startsWith("src:")) {
      // a firmware from your own source: the page loads it from its link (then tap Start again)
      const q = new URLSearchParams({ package: key.slice(4), name: byKey(key)?.name || setup?.pkgName || "Firmware" });
      if (setup?.mhz) q.set("mhz", setup.mhz);
      if (setup?.theme) keep("pendingTheme", setup.theme);
      location.search = q;
      return;
    }
    if (!has(fwSel, key)) { location.search = new URLSearchParams({ fw: key, ...(setup?.mhz && { mhz: setup.mhz }) }); return; }
    if (setup?.mhz) change(mhzSel, setup.mhz);
    if (setup?.theme) change(themeSel, setup.theme);
    change(fwSel, key);
    show(null);
  }
  function randomFirmware() {
    const pool = [...fwSel.options].map((o) => o.value).filter((v) => v !== fwSel.value && items.some((i) => i.key === v));
    if (!pool.length) return;
    const key = pool[Math.floor(Math.random() * pool.length)];
    play(key);
    toast(`Random: ${byKey(key)?.name || key}`);
  }

  // ------------------------------------------------------------ feedback
  const toastEl = el("div", { className: "toast", role: "status" });
  document.body.append(toastEl);
  let toastTimer = 0;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("on"), 1800);
  }

  // ------------------------------------------------------------ the sheets
  const sheets = { library: $("library"), side: $("side") };
  const openers = { library: $("app-fw"), side: $("app-side") };
  const scrim = el("div", { className: "scrim" });
  document.body.append(scrim);
  let open = null;
  function show(name) {
    open = name || null;
    if (open) root.dataset.sheet = open; else delete root.dataset.sheet;
    if (open === "library") render();
    for (const [k, b] of Object.entries(openers)) b.setAttribute("aria-expanded", String(k === open));
    for (const [k, s] of Object.entries(sheets)) s.inert = k !== open;
  }
  function sheetFrame(sheet, label) {
    const done = el("button", { type: "button", className: "sheet-done", textContent: "Done" });
    done.addEventListener("click", () => show(null));
    const body = el("div", { className: "sheet-body" });
    body.append(...sheet.childNodes);
    sheet.append(el("div", { className: "sheet-bar" }, el("span", { textContent: label }), done), body);
    return body;
  }
  for (const [k, b] of Object.entries(openers)) b.addEventListener("click", () => show(open === k ? null : k));
  // a bar button lets go of the focus once pressed: the computer keyboard plays the synth again, and
  // Space (PLAY) does not press the button a second time
  for (const b of document.querySelectorAll(".appbar button")) b.addEventListener("click", () => { if (b !== $("app-search")) b.blur(); });
  scrim.addEventListener("click", () => show(null));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && open) show(null); });

  // ------------------------------------------------------------ the bar's small buttons
  const favBtn = $("app-fav");
  function syncFav() {
    const k = currentKey();
    favBtn.setAttribute("aria-pressed", String(!!k && favs.has(k)));
    favBtn.disabled = !k || k === "local";
  }
  favBtn.addEventListener("click", () => {
    const k = currentKey();
    if (!k || k === "local") return;
    if (favs.has(k)) { favs.delete(k); toast("Removed from Favourites"); } else { favs.add(k); toast("Added to Favourites"); }
    saveAll(); syncFav(); render();
  });
  $("app-mark").addEventListener("click", () => {
    const k = currentKey();
    if (!k || k === "local") { toast("A file from this device can't be bookmarked"); return; }
    const fwName = byKey(k)?.name || params.get("name") || k;
    const name = prompt("Name this bookmark", `${fwName} · ${mhzSel.value} MHz`);
    if (name === null) return;
    marks.unshift({ name: name.trim() || fwName, key: k, pkgName: fwName, mhz: Number(mhzSel.value), theme: themeSel.value, at: Date.now() });
    saveAll(); render();
    toast("Bookmarked");
  });
  $("app-random").addEventListener("click", randomFirmware);

  // full screen: the button, and the first Start (a browser only allows it on a tap)
  const canFull = !!(root.requestFullscreen || root.webkitRequestFullscreen) && !matchMedia("(display-mode: standalone)").matches;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const goFull = () => { try { (root.requestFullscreen || root.webkitRequestFullscreen).call(root)?.catch?.(() => {}); } catch { /* refused */ } };
  const leaveFull = () => { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {}); } catch { /* not full */ } };
  const fullBtn = $("app-full");
  fullBtn.hidden = !canFull;
  fullBtn.addEventListener("click", () => (isFull() ? leaveFull() : goFull()));
  const syncFull = () => fullBtn.setAttribute("aria-pressed", String(isFull()));
  document.addEventListener("fullscreenchange", syncFull);
  document.addEventListener("webkitfullscreenchange", syncFull);
  $("start").addEventListener("click", () => { if (canFull && load("autofull", true) && !isFull()) goFull(); });

  // ------------------------------------------------------------ Settings: the page's own column, the screen's controls, the full site
  const sideBody = sheetFrame(sheets.side, "Settings");
  const view = document.querySelector(".deck .view");
  const autoFull = el("label", { className: "toggle" }, el("input", { type: "checkbox", checked: load("autofull", true) }), "Full screen when I press Start");
  autoFull.querySelector("input").addEventListener("change", (e) => keep("autofull", e.target.checked));
  sideBody.prepend(el("section", { className: "box" }, el("h2", { className: "eyebrow", textContent: "Screen" }), view, ...(canFull ? [autoFull] : [])));
  sideBody.append(el("a", { className: "full-site", href: "?app=0", textContent: "Open the full site: guide, release notes and downloads" }));

  // the name in the bar, and the status line under it (main.js writes both)
  $("app-status").replaceWith($("status"));
  function sync() {
    $("app-name").textContent = title.textContent.replace(/^M-VAVE [^·]+·\s*/, "").replace(/\s*\(emulated\)$/, "");
    syncFav();
    syncDesc();
  }
  // the firmware playing, in a sentence or two, under its name
  function syncDesc() {
    const k = currentKey(), it = k && byKey(k);
    const d = it ? it.blurb || "No description in its catalog entry." :
      k === "local" ? "A firmware file from this device: no description." :
      k?.startsWith("src:") ? "A firmware from a link: no description." : !items.length ? "" : "No description for this one.";
    const desc = $("app-desc");
    desc.textContent = d;
    desc.hidden = !d;
    $("app-fw").title = it?.about || d;
  }
  new MutationObserver(sync).observe(title, { childList: true, characterData: true, subtree: true });

  // ------------------------------------------------------------ the library sheet
  const libBody = sheetFrame(sheets.library, "Firmwares");
  const quiet = (input) => { for (const t of ["keydown", "keyup"]) input.addEventListener(t, (e) => e.stopPropagation()); };   // letters, not notes
  const search = el("input", { type: "search", placeholder: "Search name, author or sound", autocomplete: "off" });
  search.setAttribute("aria-label", "Search the firmwares");
  quiet(search);
  const chips = el("div", { className: "chips" });
  const extra = el("div", { className: "extra" });
  const list = el("ul", { className: "fwrows" });
  libBody.append(el("div", { className: "finder" }, search), chips, extra, list);
  let tab = load("tab", "all");
  search.addEventListener("input", () => render());
  $("app-search").addEventListener("click", () => { show("library"); search.focus({ preventScroll: true }); });

  function chip(id, label) {
    const b = el("button", { type: "button", className: "chip", textContent: label });
    b.setAttribute("aria-pressed", String(id === tab));
    b.addEventListener("click", () => { tab = id; keep("tab", tab); render(); libBody.scrollTop = 0; });
    return b;
  }
  function iconButton(icon, label, pressed) {
    const b = el("button", { type: "button", className: "icon small", innerHTML: icon });
    b.setAttribute("aria-label", label);
    if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
    return b;
  }
  function row(it) {
    const pic = it.shot ? el("img", { src: it.shot, alt: "", loading: "lazy", decoding: "async", width: 56, height: 56 }) : el("span", { className: "noshot", textContent: "FM-1" });
    const pick = el("button", { type: "button", className: "pick" }, pic,
      el("span", { className: "txt" }, el("b", { textContent: it.name }),
        el("span", { className: "desc", textContent: it.blurb || "No description." }),
        el("small", { textContent: [tab === "popular" && (it.stars == null ? "no star count" : `${it.stars} star${it.stars === 1 ? "" : "s"}`),
          it.author, it.version, it.source && `from ${it.source}`].filter(Boolean).join(" · ") })));
    if (currentKey() === it.key) pick.setAttribute("aria-current", "true");
    pick.addEventListener("click", () => play(it.key));
    const star = iconButton(STAR, `Favourite ${it.name}`, favs.has(it.key));
    star.addEventListener("click", () => { favs.has(it.key) ? favs.delete(it.key) : favs.add(it.key); saveAll(); syncFav(); render(); });
    const folder = iconButton(FOLDER, `Categories for ${it.name}`);
    const li = el("li", {}, pick, star, folder);
    folder.addEventListener("click", () => {
      const had = li.querySelector(".catpick");
      for (const p of list.querySelectorAll(".catpick")) p.remove();
      if (!had) li.append(categoryPicker(it));
    });
    return li;
  }
  function categoryPicker(it) {
    const box = el("div", { className: "catpick" });
    for (const name of Object.keys(cats)) {
      const b = el("button", { type: "button", className: "chip", textContent: name });
      const mark = () => b.setAttribute("aria-pressed", String(cats[name].includes(it.key)));
      mark();
      b.addEventListener("click", () => {
        cats[name] = cats[name].includes(it.key) ? cats[name].filter((k) => k !== it.key) : [...cats[name], it.key];
        saveAll(); mark();
      });
      box.append(b);
    }
    const add = el("button", { type: "button", className: "chip add", textContent: "+ New category" });
    add.addEventListener("click", () => {
      const name = (prompt("Name the new category", "") || "").trim();
      if (!name) return;
      cats[name] = [...new Set([...(cats[name] || []), it.key])];
      saveAll(); render(); toast(`Added to ${name}`);
    });
    box.append(add);
    return box;
  }
  function markRow(m, i) {
    const go = el("button", { type: "button", className: "pick" },
      el("span", { className: "noshot", innerHTML: BOOKMARK }),
      el("span", { className: "txt" }, el("b", { textContent: m.name }),
        el("small", { textContent: [m.pkgName, m.mhz && `${m.mhz} MHz`, m.theme].filter(Boolean).join(" · ") })));
    go.addEventListener("click", () => play(m.key, m));
    const del = iconButton(TRASH, `Delete the bookmark ${m.name}`);
    del.addEventListener("click", () => { marks.splice(i, 1); saveAll(); render(); });
    return el("li", {}, go, del);
  }
  const matches = (it, words) => words.every((w) => `${it.name} ${it.author} ${it.version} ${it.about} ${it.source || ""}`.toLowerCase().includes(w));
  const note = (text) => el("li", { className: "empty", textContent: text });
  function render() {
    if (tab.startsWith("cat:") && !cats[tab.slice(4)]) tab = "all";
    chips.replaceChildren(chip("all", "All"), chip("popular", "Popular"), chip("favs", `★ Favourites${favs.size ? ` ${favs.size}` : ""}`),
      chip("marks", `Bookmarks${marks.length ? ` ${marks.length}` : ""}`),
      ...KINDS.map(([k, label]) => chip("kind:" + k, label)),
      ...Object.keys(cats).map((c) => chip("cat:" + c, c)),
      chip("sources", "My sources"));
    extra.replaceChildren();
    if (tab === "marks") {
      list.replaceChildren(...(marks.length ? marks.map(markRow) : [note("No bookmarks yet. The bookmark button at the top saves the firmware with its clock and theme.")]));
      return;
    }
    let pool = allItems(), empty = "Nothing matches.";
    if (tab === "favs") { pool = pool.filter((i) => favs.has(i.key)); empty = "No favourites yet. Tap a star to add one."; }
    else if (tab === "popular") {                       // the whole catalog, most GitHub stars first; ones with no count go last
      pool = items.slice().sort((a, b) => (b.stars ?? -1) - (a.stars ?? -1) || b.forks - a.forks || a.name.localeCompare(b.name));
      extra.append(el("p", { className: "dim", textContent: "Sorted by GitHub stars, counted Dec 14, 2026. Firmwares with no count are at the end." }));
    } else if (tab.startsWith("kind:")) pool = pool.filter((i) => i.tags.includes(tab.slice(5)));
    else if (tab.startsWith("cat:")) {
      const name = tab.slice(4);
      pool = pool.filter((i) => cats[name].includes(i.key));
      empty = "Nothing here yet. The folder button on a firmware adds it.";
      const del = el("button", { type: "button", className: "chip danger", textContent: `Delete “${name}”` });
      del.addEventListener("click", () => { if (confirm(`Delete the category “${name}”? Its firmwares stay in the library.`)) { delete cats[name]; tab = "all"; saveAll(); render(); } });
      extra.append(del);
    } else if (tab === "sources") { pool = sourceItems(); empty = ""; extra.append(sourcesPanel()); }
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) pool = pool.filter((i) => matches(i, words));
    list.replaceChildren(...(pool.length ? pool.map(row) : empty ? [note(empty)] : []));
  }

  // ------------------------------------------------------------ your own sources
  function sourcesPanel() {
    const input = el("input", { type: "url", placeholder: "GitHub repo, .fwsc link or firmware list (.json)", autocomplete: "off", autocapitalize: "off", spellcheck: false });
    input.setAttribute("aria-label", "Firmware source address");
    quiet(input);
    const add = el("button", { type: "button", className: "sheet-done", textContent: "Add" });
    const msg = el("p", { className: "dim", textContent: "A source's firmwares show up here and in search. Its site has to let other pages download its files: a GitHub repository's own files always do." });
    const box = el("div", { className: "srcbox" }, el("div", { className: "srcadd" }, input, add), msg);
    const go = async () => {
      const raw = input.value.trim();
      if (!raw) return;
      add.disabled = true; add.textContent = "Adding…";
      try {
        const s = await readSource(raw);
        sources = [s, ...sources.filter((x) => x.url !== s.url)];
        saveAll(); render();
        toast(`${s.items.length} firmware${s.items.length === 1 ? "" : "s"} from ${s.label}`);
      } catch (e) { msg.textContent = `Couldn't add it: ${e.message}.`; msg.classList.add("err"); add.disabled = false; add.textContent = "Add"; }
    };
    add.addEventListener("click", go);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    for (const s of sources) {
      const refresh = el("button", { type: "button", className: "chip", textContent: "Refresh" });
      refresh.addEventListener("click", async () => {
        try { Object.assign(s, await readSource(s.url)); saveAll(); render(); toast(`${s.label} refreshed`); } catch (e) { toast(`Couldn't refresh: ${e.message}`); }
      });
      const remove = el("button", { type: "button", className: "chip danger", textContent: "Remove" });
      remove.addEventListener("click", () => { sources = sources.filter((x) => x !== s); saveAll(); render(); });
      box.append(el("div", { className: "src" },
        el("span", {}, el("b", { textContent: s.label }), el("small", { textContent: ` · ${s.items.length} firmware${s.items.length === 1 ? "" : "s"}` })), refresh, remove));
    }
    return box;
  }
  async function readSource(raw) {
    const gh = raw.match(/^(?:https:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
    if (gh) return githubSource(gh[1], gh[2]);
    let url;
    try { url = new URL(raw); } catch { throw new Error("that isn't a web address or a GitHub owner/repo"); }
    if (url.protocol !== "https:") throw new Error("only https addresses work here");
    if (/\.fwsc$/i.test(url.pathname)) {
      const name = decodeURIComponent(url.pathname.split("/").pop()).replace(/\.fwsc$/i, "");
      return { url: url.href, label: name, items: [{ name, package: url.href }] };
    }
    const r = await fetch(url.href);
    if (!r.ok) throw new Error(`the site answered ${r.status}`);
    const j = await r.json();
    const fws = (Array.isArray(j) ? j : j.firmwares || []).flatMap((f) => {
      try {
        const p = new URL(f.package, url.href);
        return p.protocol === "https:" ? [{ name: String(f.name || f.id || "Firmware"), package: p.href, author: f.author, version: f.version, about: f.about }] : [];
      } catch { return []; }
    });
    if (!fws.length) throw new Error("that list has no firmwares with a package link");
    return { url: url.href, label: url.hostname, items: fws };
  }
  async function githubSource(owner, repo) {
    const api = `https://api.github.com/repos/${owner}/${repo}`;
    const info = await fetch(api);
    if (!info.ok) throw new Error(info.status === 404 ? "GitHub can't find that repository" : `GitHub answered ${info.status}`);
    const branch = (await info.json()).default_branch;
    const found = [];
    const tree = await fetch(`${api}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    if (tree.ok) {
      for (const t of (await tree.json()).tree || []) if (t.type === "blob" && /\.fwsc$/i.test(t.path)) {
        found.push({ name: t.path.split("/").pop().replace(/\.fwsc$/i, ""), author: owner,
          package: `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${t.path.split("/").map(encodeURIComponent).join("/")}` });
      }
    }
    const rel = await fetch(`${api}/releases?per_page=5`);
    if (rel.ok) {
      for (const r of await rel.json()) for (const a of r.assets || []) if (/\.fwsc$/i.test(a.name)) {
        found.push({ name: a.name.replace(/\.fwsc$/i, ""), version: r.tag_name, package: a.browser_download_url, author: owner,
          about: "From a GitHub release: the browser may not be let download it." });
      }
    }
    if (!found.length) throw new Error("no .fwsc files in that repository or its latest releases");
    return { url: `https://github.com/${owner}/${repo}`, label: `${owner}/${repo}`, items: found };
  }

  // ------------------------------------------------------------ start
  // a bookmark of a firmware from your own source opened its link: its theme follows once the page is up
  const pendingTheme = load("pendingTheme", null);
  if (pendingTheme) { keep("pendingTheme", null); setTimeout(() => change(themeSel, pendingTheme), 1500); }
  fwSel.addEventListener("change", () => { syncFav(); syncDesc(); if (open === "library") render(); });
  show(null);
  sync();
  loadCatalog();
})();
