// Keeps the app itself on the phone, so it also opens without a connection. Prices and transactions are not in here.
// The build turns this into sw.js: vite.config.ts fills in the page and the names of its files.
const PAGE = "%PAGE%", FILES = "%FILES%".map((name) => new URL(name, location).href);
const kept = () => caches.open("app");

addEventListener("install", (e) => e.waitUntil((async () => {
  const cache = await kept(), there = (await cache.keys()).map((r) => r.url);
  await cache.addAll(FILES.filter((f) => !there.includes(f)));
  await skipWaiting();
})()));

addEventListener("activate", (e) => e.waitUntil((async () => {
  const cache = await kept();
  for (const r of await cache.keys()) if (!FILES.includes(r.url)) await cache.delete(r);
  await clients.claim();
})()));

/** The newest version. The one on the phone when the site cannot be reached, is gone, or takes longer than three seconds. */
function page(request) {
  const copy = new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  const newest = fetch(request).then((r) => (r.status < 400 ? r : copy), () => copy);
  return Promise.race([newest, new Promise((done) => setTimeout(done, 3000, copy))]);
}

addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") e.respondWith(page(e.request));
  else if (FILES.includes(e.request.url)) e.respondWith(kept().then((cache) => cache.match(e.request.url)).then((file) => file ?? fetch(e.request)));
});
