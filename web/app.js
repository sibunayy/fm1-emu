// The app view: the synth filling the screen, for an iPad or a phone (or the page added to the Home
// Screen). index.html's head script sets <html data-app> on a touch screen at least 600 px across,
// with ?app=1, or when the page runs as a Home Screen app; ?app=0 goes back to the full site and is
// remembered. style.css lays it out; this file opens and closes its two sheets (the firmwares and
// the settings) and keeps the app bar's name in step with the firmware that runs.
(() => {
  const root = document.documentElement;
  if (!root.hasAttribute("data-app")) return;
  const sheets = { firmwares: document.getElementById("firmwares"), side: document.getElementById("side") };
  const buttons = { firmwares: document.getElementById("app-fw"), side: document.getElementById("app-side") };
  const titles = { firmwares: "Firmwares", side: "Settings" };
  const scrim = Object.assign(document.createElement("div"), { className: "scrim" });
  document.body.append(scrim);
  let open = null;
  const show = (name) => {
    open = name || null;
    if (open) root.dataset.sheet = open; else delete root.dataset.sheet;
    for (const [k, b] of Object.entries(buttons)) b.setAttribute("aria-expanded", String(k === open));
    for (const [k, s] of Object.entries(sheets)) s.inert = k !== open;
  };
  for (const [k, sheet] of Object.entries(sheets)) {
    const bar = document.createElement("div");
    bar.className = "sheet-bar";
    const head = Object.assign(document.createElement("span"), { textContent: titles[k] });
    const done = Object.assign(document.createElement("button"), { type: "button", className: "sheet-done", textContent: "Done" });
    done.addEventListener("click", () => show(null));
    bar.append(head, done);
    // what the sheet holds scrolls under its bar, the bar stays
    const body = Object.assign(document.createElement("div"), { className: "sheet-body" });
    body.append(...sheet.childNodes);
    sheet.append(bar, body);
    buttons[k].addEventListener("click", () => show(open === k ? null : k));
  }
  scrim.addEventListener("click", () => show(null));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && open) show(null); });
  // a firmware picked from its card: back to the synth (main.js loads it)
  document.getElementById("fwlist").addEventListener("click", (e) => {
    if (e.target.closest(".head button, .pic")) show(null);
  });
  // typing in the search: letters, not notes (main.js plays the keyboard everywhere else)
  for (const input of document.querySelectorAll("#firmwares input")) {
    for (const type of ["keydown", "keyup"]) input.addEventListener(type, (e) => e.stopPropagation());
  }
  // the app bar's name: the firmware's, from the player's title
  const title = document.getElementById("title"), name = document.getElementById("app-name");
  const sync = () => { name.textContent = title.textContent.replace(/^M-VAVE [^·]+·\s*/, "").replace(/\s*\(emulated\)$/, ""); };
  new MutationObserver(sync).observe(title, { childList: true, characterData: true, subtree: true });
  sync();
  show(null);
})();
