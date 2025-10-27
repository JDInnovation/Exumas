
const CACHE = "plataforma-v1.2";
const ASSETS = [
  "./","./login.html","./index.html","./admin.html","./gestor.html","./dashboard.html","./warehouse.html","./compras.html","./faturacao.html","./rotas.html","./motorista.html",
  "./assets/styles.css","./js/app.js","./manifest.json"
];
self.addEventListener("install", e=>{ e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))); });
self.addEventListener("activate", e=>{ e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))); });
self.addEventListener("fetch", e=>{ e.respondWith(caches.match(e.request).then(r=> r || fetch(e.request))); });
