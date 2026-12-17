const API_SHOWS = "https://api.tvmaze.com/shows?page=0";
const API_FILMS = "https://ghibliapi.vercel.app/films";
const FAV_KEY = "cinego_favorites_v1";
const PLACEHOLDER =
  "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='450' viewBox='0 0 300 450'%3E%3Crect fill='%23142235' width='300' height='450'/%3E%3Ctext fill='%239eb1c8' font-family='sans-serif' font-size='20' x='50%25' y='50%25' text-anchor='middle' dy='.3em'%3ECineGo%3C/text%3E%3C/svg%3E";

const el = id => document.getElementById(id);

const state = {
  catalog: [],
  favorites: loadFavorites(),
  view: "all",
  search: "",
  type: "all",
  sort: "default",
  loading: false,
  message: ""
};

let installEvent = null;

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function toggleFavorite(item) {
  const exists = state.favorites.some(x => x.id === item.id);
  const next = exists
    ? state.favorites.filter(x => x.id !== item.id)
    : [...state.favorites, item];
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
    state.favorites = next;
  } catch {
    state.message = "Favori kaydedilemedi.";
  }
  render();
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function plainText(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

function mapShow(item) {
  return {
    id: `show-${item.id}`,
    title: item.name || "Adsız",
    type: "dizi",
    year: item.premiered ? item.premiered.slice(0, 4) : "",
    genres: Array.isArray(item.genres) ? item.genres : [],
    description: plainText(item.summary),
    image: safeUrl(item.image?.medium || item.image?.original),
    source: safeUrl(item.url)
  };
}

function mapFilm(item) {
  return {
    id: `film-${item.id}`,
    title: item.title || "Adsız",
    type: "film",
    year: item.release_date || "",
    genres: ["Animasyon"],
    description: plainText(item.description),
    image: safeUrl(item.image || item.movie_banner),
    source: safeUrl(item.url)
  };
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("Beklenmeyen veri biçimi");
  return data;
}

async function loadCatalog() {
  if (state.loading) return;
  state.loading = true;
  state.message = "Katalog yükleniyor...";
  render();

  const results = await Promise.allSettled([
    fetchJSON(API_SHOWS),
    fetchJSON(API_FILMS)
  ]);

  const shows = results[0].status === "fulfilled" ? results[0].value.map(mapShow) : [];
  const films = results[1].status === "fulfilled" ? results[1].value.map(mapFilm) : [];

  const merged = [];
  const seen = new Set();
  for (const item of [...films, ...shows]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  state.catalog = merged;

  const failures = results.filter(r => r.status === "rejected").length;
  state.message =
    failures === 2
      ? "Katalog alınamadı; internet bağlantını kontrol edip Yenile'ye bas."
      : failures === 1
      ? "Bir kaynak yanıt vermedi; erişilebilen katalog gösteriliyor."
      : "Katalog hazır.";

  state.loading = false;
  render();
}

function getVisibleItems() {
  const source = state.view === "favorites" ? state.favorites : state.catalog;
  const q = state.search.trim().toLowerCase();

  let items = source.filter(item => {
    const matchType = state.type === "all" || item.type === state.type;
    const matchQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.genres.some(g => g.toLowerCase().includes(q));
    return matchType && matchQuery;
  });

  if (state.sort === "title") {
    items = [...items].sort((a, b) => a.title.localeCompare(b.title, "tr"));
  } else if (state.sort === "year") {
    items = [...items].sort((a, b) => (b.year || "").localeCompare(a.year || ""));
  }
  return items;
}

function setImage(img, src) {
  img.src = src || PLACEHOLDER;
  img.onerror = () => {
    img.onerror = null;
    img.src = PLACEHOLDER;
  };
}

function createCard(item) {
  const col = document.createElement("div");
  col.className = "col-12 col-sm-6 col-md-4 col-lg-3";

  const card = document.createElement("article");
  card.className = "card h-100";

  const img = document.createElement("img");
  img.className = "card-img-top";
  img.alt = item.title;
  img.loading = "lazy";
  setImage(img, item.image);

  const body = document.createElement("div");
  body.className = "card-body d-flex flex-column gap-2";

  const title = document.createElement("h3");
  title.className = "card-title mb-0";
  title.textContent = item.title;

  const meta = document.createElement("p");
  meta.className = "small text-body-secondary mb-0";
  meta.textContent = `${item.year || "Yıl yok"} • ${item.type}`;

  const actions = document.createElement("div");
  actions.className = "d-flex flex-wrap gap-2 mt-auto";

  const detail = document.createElement("button");
  detail.type = "button";
  detail.className = "btn btn-sm btn-outline-light";
  detail.textContent = "Detay";
  detail.addEventListener("click", () => showDetail(item));

  const isFav = state.favorites.some(x => x.id === item.id);
  const fav = document.createElement("button");
  fav.type = "button";
  fav.className = `btn btn-sm ${isFav ? "favorite-active" : "btn-outline-warning"}`;
  fav.textContent = isFav ? "Favoride" : "Favori";
  fav.setAttribute("aria-pressed", String(isFav));
  fav.addEventListener("click", () => toggleFavorite(item));

  actions.append(detail, fav);
  body.append(title, meta, actions);
  card.append(img, body);
  col.append(card);
  return col;
}

function render() {
  el("favCount").textContent = state.favorites.length;
  el("heading").textContent = state.view === "favorites" ? "Favoriler" : "Keşfet";

  const items = getVisibleItems();
  el("status").textContent = `${state.message} (${items.length} sonuç)`;

  const grid = el("catalog");
  grid.innerHTML = "";

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "col-12 text-body-secondary";
    empty.textContent = "Sonuç bulunamadı.";
    grid.append(empty);
  } else {
    grid.append(...items.map(createCard));
  }

  el("retryBtn").disabled = state.loading;
  el("allBtn").classList.toggle("active", state.view === "all");
  el("favBtn").classList.toggle("active", state.view === "favorites");
}

function showDetail(item) {
  el("detail-title").textContent = item.title;
  el("detail-meta").textContent = [item.type, item.year || "Yıl yok", item.genres.join(", ")].filter(Boolean).join(" • ");
  el("detail-description").textContent = item.description || "Açıklama bulunamadı.";
  setImage(el("detail-image"), item.image);

  const link = el("detail-source");
  if (item.source) {
    link.href = item.source;
    link.hidden = false;
  } else {
    link.hidden = true;
  }
  el("detailModal").showModal();
}

el("allBtn").addEventListener("click", () => {
  state.view = "all";
  render();
});
el("favBtn").addEventListener("click", () => {
  state.view = "favorites";
  render();
});
el("retryBtn").addEventListener("click", loadCatalog);
el("search").addEventListener("input", e => {
  state.search = e.target.value;
  render();
});
el("typeFilter").addEventListener("change", e => {
  state.type = e.target.value;
  render();
});
el("sort").addEventListener("change", e => {
  state.sort = e.target.value;
  render();
});

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  installEvent = e;
  el("installBtn").hidden = false;
});

el("installBtn").addEventListener("click", async () => {
  if (!installEvent) return;
  await installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  el("installBtn").hidden = true;
});

window.addEventListener("appinstalled", () => {
  el("installBtn").hidden = true;
});

async function start() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (error) {
      console.warn("Service Worker kaydı başarısız:", error);
    }
  }
  loadCatalog();
}

start();