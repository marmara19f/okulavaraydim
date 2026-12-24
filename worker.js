// Kampüse gelinen dört durağın (Küçükyalı Metro, Küçükyalı Marmaray, Mimar Sinan KYK, Haydar Aliyev KYK) canlı varış bilgisini İETT'den alıp siteye ileten aracı.
// Cloudflare Workers'a olduğu gibi yapıştırılır. Şifre veya anahtar gerektirmez.
// Yemekhane menüsü de adres/?menu=1 ile Marmara SKS sayfasından alınır.
// Yalnızca bu duraklar sorulabilir: adres/?durak=metro, ?durak=marmaray, ?durak=kyk, ?durak=aliyev
const DURAKLAR = new Map([["metro", "291622"], ["marmaray", "227312"], ["kyk", "213883"], ["aliyev", "290591"]]);
// Haydar Aliyev durağından 19F de geçer ama kampüse girmez; orada yalnızca KM41 (KM41-1) gösterilir.
const SUZ = { aliyev: /^KM41/ };
const kaynak = kod => `https://iett.istanbul/tr/RouteStation/GetStationInfo?dcode=${kod}&langid=1`;
const SANIYE = 20; // İETT'yi yormamak için aynı cevap bu kadar süre tekrar kullanılır

const duz = s => s
  .replace(/<[^>]+>/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();

export function ayikla(html) {
  // Sayfa beklenen yapıda değilse boş liste değil hata ver: "otobüs yok" sanılmasın.
  if (!html.includes("line-list")) throw new Error("beklenmeyen cevap");
  const liste = [];
  for (const [, hat, govde] of html.matchAll(/<span>\s*([^<]+?)\s*<\/span>\s*<p>([\s\S]*?)<\/p>/g)) {
    const b = duz((govde.match(/<b>([\s\S]*?)<\/b>/) || [])[1] || "");
    const dk = b.match(/(\d+)\s*dk/i);
    if (!dk) continue;
    liste.push({
      hat: duz(hat),
      yon: duz(govde.replace(/<b>[\s\S]*?<\/b>/, "")),
      saat: (b.match(/\d{1,2}:\d{2}/) || [""])[0],
      dk: +dk[1],
      kesin: !/(^|[^A-ZÇĞİÖŞÜ])B([^A-ZÇĞİÖŞÜ]|$)/.test(b), // B: henüz kalkmamış veya sinyali sorunlu
    });
  }
  return liste.sort((x, y) => x.dk - y.dk);
}

const SKS = "https://sks.marmara.edu.tr/yemek";
export function menuAyikla(html) {
  const menu = {};
  const parcalar = html.split(/<h4[^>]*>\s*(Normal|Vejetaryen|Vegan)\s+Men[^<]*<\/h4>/);
  for (let i = 1; i < parcalar.length; i += 2) {
    const gunler = [];
    for (const satir of parcalar[i + 1].split(/<tr[\s>]/).slice(1)) {
      const t = satir.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      if (!t) continue;
      const yemek = [];
      for (const [, li] of satir.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
        const ad = duz((li.match(/<span[^>]*pull-left[^>]*>([\s\S]*?)<\/span>/) || [])[1] || "");
        if (!ad || /toplam/i.test(ad)) continue;
        const alt = duz((li.match(/<i[^>]*pull-left[^>]*>([\s\S]*?)<\/i>/) || [])[1] || "").replace(/\s*\(Alternatif\)/i, "");
        yemek.push(alt ? { ad, alt } : { ad });
      }
      if (yemek.length) gunler.push({ tarih: `${t[3]}-${t[2]}-${t[1]}`, yemek });
    }
    if (gunler.length) menu[parcalar[i].toLowerCase()] = gunler;
  }
  if (!menu.normal) throw new Error("menü okunamadı");
  return menu;
}

const cevap = (veri, status, sure) => new Response(JSON.stringify(veri), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "cache-control": sure ? `public, max-age=${sure}` : "no-store",
  },
});

// --- Yemek oylama (1-10) ---
// Cloudflare D1 veritabanı DB adıyla bağlanınca çalışır; bağlı değilse site oylamayı göstermez.
// Saklanan: tarih, yemek adı, puan ve tarayıcının ürettiği rastgele numara. IP veya isim tutulmaz.
const OY_SAATI = 11; // o günün oylaması saat 11.00'de açılır
let tabloHazir = false;
async function tablo(db) {
  if (tabloHazir) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS oy (tarih TEXT NOT NULL, ad TEXT NOT NULL, kisi TEXT NOT NULL, puan INTEGER NOT NULL, PRIMARY KEY (tarih, ad, kisi)) WITHOUT ROWID").run();
  tabloHazir = true;
}
const istanbul = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { gun: `${p.year}-${p.month}-${p.day}`, saat: +p.hour };
};
async function menuGetir(istek, ctx) {
  const anahtar = new Request(new URL("/menu", istek.url));
  const hazir = await caches.default.match(anahtar);
  if (hazir) return hazir;
  const r = await fetch(SKS, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("kaynak " + r.status);
  const c = cevap({ zaman: Date.now(), menu: menuAyikla(await r.text()) }, 200, 1800);
  ctx.waitUntil(caches.default.put(anahtar, c.clone()));
  return c;
}
async function oylar(istek, env, ctx) {
  const anahtar = new Request(new URL("/oylar", istek.url));
  const hazir = await caches.default.match(anahtar);
  if (hazir) return hazir;
  await tablo(env.DB);
  const ilk = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare("SELECT tarih, ad, AVG(puan) AS ort, COUNT(*) AS n FROM oy WHERE tarih >= ? GROUP BY tarih, ad").bind(ilk).all();
  const o = {};
  for (const s of results) (o[s.tarih] ??= {})[s.ad] = [Math.round(s.ort * 10) / 10, s.n];
  const c = cevap({ oylar: o }, 200, 30);
  ctx.waitUntil(caches.default.put(anahtar, c.clone()));
  return c;
}
async function oyVer(istek, env, ctx) {
  const metin = await istek.text();
  if (metin.length > 500) return cevap({ hata: "geçersiz oy" }, 400, 0);
  let v;
  try { v = JSON.parse(metin); } catch { return cevap({ hata: "geçersiz oy" }, 400, 0); }
  const { tarih, ad, puan, kisi } = v ?? {};
  if (!Number.isInteger(puan) || puan < 1 || puan > 10 || typeof ad !== "string" || !/^[0-9a-f-]{36}$/.test(kisi)) return cevap({ hata: "geçersiz oy" }, 400, 0);
  const s = istanbul();
  if (!(tarih < s.gun || (tarih === s.gun && s.saat >= OY_SAATI))) return cevap({ hata: "oylama henüz açılmadı" }, 403, 0);
  // Yalnızca yayınlanan menüdeki yemeklere oy verilebilir.
  const { menu } = await (await menuGetir(istek, ctx)).json();
  if (!Object.values(menu).flat().some(g => g.tarih === tarih && g.yemek.some(y => y.ad === ad || y.alt === ad))) return cevap({ hata: "bu yemek menüde yok" }, 400, 0);
  await tablo(env.DB);
  await env.DB.prepare("INSERT INTO oy (tarih, ad, kisi, puan) VALUES (?, ?, ?, ?) ON CONFLICT (tarih, ad, kisi) DO UPDATE SET puan = excluded.puan").bind(tarih, ad, kisi, puan).run();
  const t = await env.DB.prepare("SELECT AVG(puan) AS ort, COUNT(*) AS n FROM oy WHERE tarih = ? AND ad = ?").bind(tarih, ad).first();
  return cevap({ sonuc: [Math.round(t.ort * 10) / 10, t.n] }, 200, 0);
}

export default {
  async fetch(istek, env, ctx) {
    const soru = new URL(istek.url).searchParams;
    if (soru.has("oy") || soru.has("oylar")) {
      if (!env.DB) return cevap({ hata: "oylama kapalı" }, 503, 0);
      try {
        if (istek.method === "POST" && soru.has("oy")) return await oyVer(istek, env, ctx);
        if (istek.method === "GET" && soru.has("oylar")) return await oylar(istek, env, ctx);
      } catch (e) {
        return cevap({ hata: "oylama şu an çalışmıyor" }, 502, 0);
      }
    }
    if (istek.method !== "GET") return cevap({ hata: "yalnızca GET" }, 405, 0);
    if (soru.has("menu")) {
      try { return await menuGetir(istek, ctx); } catch (e) { return cevap({ hata: "menü alınamadı" }, 502, 0); }
    }
    const durak = soru.get("durak") || "metro";
    const kod = DURAKLAR.get(durak);
    if (!kod) return cevap({ hata: "bilinmeyen durak" }, 400, 0);
    const anahtar = new Request(new URL("/" + durak, istek.url));
    const hazir = await caches.default.match(anahtar);
    if (hazir) return hazir;
    try {
      const r = await fetch(kaynak(kod), { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error("İETT " + r.status);
      const c = cevap({ durak, zaman: Date.now(), otobusler: ayikla(await r.text()).filter(x => !SUZ[durak] || SUZ[durak].test(x.hat)) }, 200, SANIYE);
      ctx.waitUntil(caches.default.put(anahtar, c.clone()));
      return c;
    } catch (e) {
      return cevap({ hata: "canlı bilgi alınamadı" }, 502, 0);
    }
  },
};
