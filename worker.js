// Okul yönündeki iki durağın (Küçükyalı Metro ve Marmaray) canlı varış bilgisini İETT'den alıp siteye ileten aracı.
// Cloudflare Workers'a olduğu gibi yapıştırılır. Şifre veya anahtar gerektirmez.
// Yemekhane menüsü de adres/?menu=1 ile Marmara SKS sayfasından alınır.
// Yalnızca bu iki durak sorulabilir: adres/?durak=metro veya adres/?durak=marmaray
const DURAKLAR = new Map([["metro", "291622"], ["marmaray", "227312"]]);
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

export default {
  async fetch(istek, env, ctx) {
    if (istek.method !== "GET") return cevap({ hata: "yalnızca GET" }, 405, 0);
    const soru = new URL(istek.url).searchParams;
    const menuMu = soru.has("menu");
    const durak = menuMu ? "menu" : soru.get("durak") || "metro";
    const kod = DURAKLAR.get(durak);
    if (!kod && !menuMu) return cevap({ hata: "bilinmeyen durak" }, 400, 0);
    const anahtar = new Request(new URL("/" + durak, istek.url));
    const hazir = await caches.default.match(anahtar);
    if (hazir) return hazir;
    try {
      const r = await fetch(menuMu ? SKS : kaynak(kod), { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error("kaynak " + r.status);
      const metin = await r.text();
      const c = menuMu
        ? cevap({ zaman: Date.now(), menu: menuAyikla(metin) }, 200, 1800)
        : cevap({ durak, zaman: Date.now(), otobusler: ayikla(metin) }, 200, SANIYE);
      ctx.waitUntil(caches.default.put(anahtar, c.clone()));
      return c;
    } catch (e) {
      return cevap({ hata: menuMu ? "menü alınamadı" : "canlı bilgi alınamadı" }, 502, 0);
    }
  },
};
