// Sürüm 11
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
  // İETT'nin canlı sistemi arızalıyken durak sayfası "Bu bilgi şu anda alınamıyor" yazar.
  if (/live-data-unavailable|şu anda alınamıyor/.test(html)) throw new Error("İETT canlı bilgisi kapalı");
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

// --- Yedek: İETT'nin durak ekranı çalışmazsa ---
// İBB'nin açık veri servisinden otobüslerin konumu alınır, durağa kalan yol ve yaklaşık süre hesaplanır.
const DURAK_AD = "Aliya İzzetbegoviç yurdu|Altıntepe|Alışveriş Merkezi|Araştırma Merkezleri|Bahar Sokak|Başhekimlik|Başıbüyük Caddesi|Başıbüyük Kampüsü|Başıbüyük Mahallesi|Bent|Bostancı Peronlar|Büyükbakkalköy Yolu|Candostum Sokak|Dervişbey Sitesi|Eskicibağ Caddesi|Girne Aile Sağlık Merkezi|Girne Caddesi|Girne Mahallesi|Gümüşçü Sokak|Hava Lojmanları|Haydar Aliyev yurdu|Kampüs Kontrol Kapısı|Kampüs Nizamiye|Kampüs ilk durak|Karayolları|Küçükyalı Atatürk Caddesi|Küçükyalı Marmaray|Küçükyalı Metro|Kırçiçeği Caddesi|Marmara Üniversitesi Alt Kapı|Marmara Üniversitesi durağı|Mavi Evler|Meslek Hastalıkları Hastanesi|Mimar Sinan yurdu|Murat Mertel İHO|Mustafa Kaymakçı Lisesi|Mühendislik Fakültesi|Narcity C Kapısı|Narlıdere Caddesi|Nörolojik Bilimler|Rüştü Sarp Caddesi|Sağlık Bilimleri Kampüsü|Seyrantepe A1 Kapısı|Spor Tesisi|Suzan Ahmet Yalkın Ortaokulu|Süreyyapaşa Hastanesi|Sırmakeş Sokak|TOKİ İlkokulu|Tıp Fakültesi|Yeni Yol|Zümrütlü Sokak|Şehit Orhun Göytan|Şehit İbrahim Cengiz İHO|Şen Sokak".split("|");
const ROTA = {
  "KM41_G_D3273": ["KM41-2", "4096246,2913381 -46,-12 -133,-77 -39,177 -102,263 -83,-64 -345,-372 -90,-67 -95,-114 -41,-17 -77,0 -165,-201 1,-16 -266,-129 -99,-75 72,-145 108,-155 96,-107 122,36 72,125 44,48 9,58 -27,315 4,58 -24,74 -22,28 64,87 112,11 23,17 96,115 93,75 123,126 204,228 91,65 108,-266 32,-170 184,93", "0:23 329:3 978:36 1373:21 2952:27 3325:28 3555:30 3719:22 3953:21 4397:36 4938:3 5304:23"],
  "KM41_G_D0": ["KM41", "4096246,2913381 -46,-12 -133,-77 -39,177 -102,263 -83,-64 -345,-372 -90,-67 -93,-113 -46,-16 -73,0 -18,-13 -53,-77 34,-65 7,-35 -4,-58 37,-402 -16,-54 0,-110 -22,-61 -141,-207 -5,-46 18,-24 30,-2 26,32 0,22 -35,63 -500,613 -161,184 -38,29 -83,108 -27,13 -20,-34 4,-24 16,-15 42,22 56,67 34,85 16,15 26,-4 50,-54 42,0 34,46 25,11 154,143 73,45 116,44 37,31 40,57 -22,130 226,312 -87,118 105,74 87,28 28,22 45,67 6,30 -21,119 -130,-81 -100,-29 -266,-7 -26,33 -76,176 -40,39 -39,1 -57,-129 -32,-33 -25,27 -46,159 -23,30 -39,20 -54,-12 -165,-118 103,-263 -1,-50 -31,-332 -118,-517 5,-35 32,-54 158,-109 76,-124 167,-210 126,-226 176,-218 34,-13 83,28 37,34 50,99 44,48 9,58 -27,315 4,58 -24,74 -22,28 12,25 65,68 68,-1 54,23 96,115 93,75 123,126 204,228 91,65 108,-266 32,-170 184,93", "0:23 329:3 978:36 1373:21 1756:30 1974:28 2359:2 2549:24 3232:27 3916:31 4590:49 5127:29 5321:39 5668:48 5907:7 6179:41 6640:45 6827:32 7237:5 7627:9 7962:38 8257:15 8573:17 8973:13 9362:31 9828:44 10223:27 10596:28 10827:30 10990:22 11223:21 11667:36 12209:3 12575:23"],
  "KM41_G_D5460": ["KM41-1", "4096248,2913393 143,48 273,48 113,-81 60,-22 -93,-316 -30,-48 -53,-165 -62,-151 -133,-273 -15,-55 -133,-268 -23,10 11,-1 279,570 -14,15 29,43 139,357 73,248 -130,105 -182,5 -255,-84", "0:23 760:50 1171:47 1397:0 1638:12 1930:20 2202:12 2537:0 2712:47 3112:50 3809:23"],
  "KM45_G_D0": ["KM45", "4096246,2913381 -46,-12 -133,-77 -39,177 -102,263 -83,-64 -345,-372 -90,-67 -93,-113 -46,-16 -73,0 -18,-13 -53,-77 34,-65 7,-35 -4,-58 37,-402 -16,-54 3,-84 -25,-87 -141,-207 -1,-55 21,-17 23,0 28,42 -37,75 -500,613 -161,184 -38,29 -83,108 -22,14 -14,-7 -11,-28 4,-24 25,-15 33,22 56,67 47,99 25,0 54,-57 42,0 34,46 25,11 154,143 73,45 116,44 37,31 40,57 -22,130 226,312 -87,118 105,74 87,28 28,22 45,67 6,30 -21,119 197,102 160,186 25,75 105,133 16,11 39,-45 54,35 8,118 29,127 4,387 74,171 -33,362 -109,216 -12,84 32,129 20,28 36,13 76,-29 32,18 -7,53 -43,44 -174,122 -128,28 -181,75 -6,-14 -43,10 -147,126 -140,83 -75,87 -41,-12 -45,-61 -67,-43 -66,5 -32,-16 -31,-36 -154,-46 -22,-14 -52,-83 -15,2 0,12 84,99 112,18 98,75 93,-1 60,61 28,59 27,12 101,-106 181,-111 10,-21 79,-65 21,6 223,-101 128,-28 174,-122 43,-44 7,-53 -32,-18 -76,29 -36,-13 -20,-28 -32,-129 12,-84 109,-216 33,-362 -74,-171 -4,-387 -29,-127 -8,-118 -54,-35 -69,-120 -116,-54 -53,-61 -117,-234 -5,100 -61,-21 -182,-116 -112,-53 -181,-25 -142,5 -26,33 -85,190 -31,25 -39,1 -88,-225 -4,-61 16,-200 -32,-246 -59,-227 -65,-155 -41,-68 -20,-71 17,-110 29,-45 35,-13 32,5 55,57 23,-24 -70,-64 -84,-11 -39,-56 1,-22 114,-149 30,1 26,31 74,-97 90,-171 77,-110 135,-163 34,-13 83,28 37,34 50,99 44,48 9,58 -27,315 4,58 -24,74 -22,28 12,25 65,68 68,-1 54,23 96,115 93,75 123,126 204,228 91,65 108,-266 32,-170 184,93", "0:23 329:3 978:36 1373:21 1756:30 1974:28 2360:2 2548:24 3229:27 3913:31 4587:49 5125:29 5318:39 5666:48 5905:7 6176:41 6451:43 6767:6 7005:8 7228:52 7547:53 7817:14 9025:11 9400:19 9642:37 10090:42 10519:33 11145:42 11576:37 11821:19 12219:11 13396:14 13665:53 13983:52 14268:8 14515:51 14878:43 15457:45 15642:32 16053:5 16896:16 17804:31 18339:44 18734:27 19107:28 19338:30 19501:22 19734:21 20178:36 20720:3 21086:23"],
  "KM45_G_D6142": ["KM45-1", "4096246,2913381 -46,-12 -133,-77 -39,177 -102,263 -83,-64 -345,-372 -90,-67 -93,-113 -46,-16 -73,0 -18,-13 -53,-77 34,-65 7,-35 -4,-58 37,-402 -16,-54 3,-84 -25,-87 -141,-207 -1,-55 21,-17 23,0 28,42 -37,75 -500,613 -161,184 -38,29 -83,108 -22,14 -14,-7 -11,-28 4,-24 25,-15 33,22 56,67 47,99 25,0 54,-57 42,0 34,46 25,11 154,143 73,45 116,44 37,31 40,57 -22,130 226,312 -87,118 105,74 87,28 28,22 45,67 6,30 -21,119 197,102 160,186 25,75 105,133 16,11 39,-45 54,35 8,118 29,127 4,387 66,147 10,53 -35,333 -109,216 -12,84 32,129 20,28 36,13 93,-27 15,16 0,29 -7,24 -43,44 -63,35 -82,74 -157,41 -181,75 -6,-14 -43,10 -147,126 -140,83 -82,88 -34,-13 -45,-61 -67,-43 -66,5 -32,-16 -31,-36 -154,-46 -22,-14 -57,-92 -206,-98 -58,-102 59,-41 29,-2 36,59 60,30 -23,117 99,58 63,85 40,22 78,-2 93,85 36,12 63,-24 55,52 41,83 27,12 101,-106 181,-111 10,-21 79,-65 21,6 223,-101 157,-41 82,-74 88,-58 18,-21 9,-39 -17,-30 -93,27 -36,-13 -20,-28 -32,-129 12,-84 109,-216 35,-333 -10,-53 -66,-147 -4,-387 -29,-127 -8,-118 -54,-35 -69,-120 -116,-54 -53,-61 -117,-234 -5,100 -61,-21 -182,-116 -112,-53 -181,-25 -142,5 -26,33 -85,190 -31,25 -39,1 -88,-225 -4,-61 16,-200 -32,-246 -59,-227 -65,-155 -41,-68 -20,-71 17,-110 29,-45 35,-13 32,5 55,57 23,-24 -70,-64 -84,-11 -39,-56 1,-22 114,-149 30,1 26,31 74,-97 90,-171 77,-110 135,-163 34,-13 83,28 37,34 50,99 44,48 9,58 -27,315 4,58 -24,74 -22,28 12,25 65,68 68,-1 54,23 96,115 93,75 123,126 204,228 91,65 108,-266 32,-170 184,93", "0:23 329:3 978:36 1373:21 1756:30 1974:28 2360:2 2548:24 3229:27 3913:31 4587:49 5125:29 5318:39 5666:48 5905:7 6176:41 6451:43 6767:6 7005:8 7228:52 7547:53 7814:14 9032:11 9403:19 9645:37 10092:42 10521:33 11017:34 11124:35 11956:42 12385:37 12630:19 13026:11 14205:14 14475:53 14793:52 15078:8 15325:51 15688:43 16267:45 16452:32 16863:5 17706:16 18614:31 19149:44 19544:27 19917:28 20148:30 20311:22 20544:21 20988:36 21530:3 21896:23"],
  "17L_D_D5467": ["17L-1", "4095043,2909823 -25,76 -104,43 -61,45 -11,38 13,26 111,-79 169,-183 31,4 129,198 18,36 -4,21 -148,131 -57,86 -66,132 -139,194 -159,122 -75,138 -39,133 -37,86 39,56 24,93 107,111 104,157 74,181 25,272 206,323 8,74 -15,103 26,93 -25,319 4,58 -24,74 -22,28 64,87 112,11 23,17 96,115 93,75 123,126 204,228 91,65 108,-266 32,-170 184,93", "0:10 892:46 1219:1 1584:4 2094:26 2331:18 2607:25 2889:40 3282:24 3455:2 3856:28 4087:30 4251:22 4484:21 4928:36 5469:3 5835:23"],
};
const HEDEF = { metro: ["KM41", "KM45"], marmaray: ["17L"], kyk: ["KM45"], aliyev: ["KM41"] };
const HEDEF_AD = { metro: "Küçükyalı Metro", marmaray: "Gümüşçü Sokak", kyk: "Mimar Sinan yurdu", aliyev: "Haydar Aliyev yurdu" };
const HIZ = 320; // metre/dakika, gerçek otobüsler izlenerek ölçüldü (25 Aralık 2026)
const xy = (enlem, boylam) => [boylam * 84100, enlem * 111200];
const yollar = {};
function yol(guz) {
  guz = { KM41_G_D5436: "KM41_G_D0", KM41_G_D6135: "KM41_G_D0" }[guz] ?? guz; // (M) seferi son bölümde düz KM41 ile aynı yoldan gider
  if (!Object.hasOwn(ROTA, guz)) return null; // metroda veya yurtta biten, kampüse dönmeyen seferler
  if (yollar[guz]) return yollar[guz];
  const [hat, cizgi, durak] = ROTA[guz], p = [];
  let a = 0, b = 0, m = 0;
  for (const s of cizgi.split(" ")) {
    const [y, x] = s.split(",").map(Number); a += y; b += x;
    const n = xy(a / 1e5, b / 1e5);
    if (p.length) m += Math.hypot(n[0] - p.at(-1)[0], n[1] - p.at(-1)[1]);
    p.push([...n, m]);
  }
  return yollar[guz] = { hat, p, boy: m, durak: durak.split(" ").map(s => s.split(":").map(Number)).map(([m, i]) => ({ m, ad: DURAK_AD[i] })) };
}
// Konumun güzergâh üzerinde gelebileceği yerler (metre). Gidiş ve dönüş aynı caddedeyse iki yer çıkar.
function yerler(y, [x, z]) {
  const c = [];
  for (let i = 1; i < y.p.length; i++) {
    const [ax, az, m] = y.p[i - 1], [bx, bz, n] = y.p[i], dx = bx - ax, dz = bz - az, u = dx * dx + dz * dz;
    const t = u ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / u)) : 0, d = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (d > 70) continue;
    const s = m + t * (n - m), son = c.at(-1);
    if (son && s - son.s < 150) { if (d < son.d) c[c.length - 1] = { s, d }; } else c.push({ s, d });
  }
  return c.map(k => Math.round(k.s));
}
// Yön, önceki konumla karşılaştırılarak bulunur: otobüs güzergâhta geri gidemez.
export function izle(once, o) {
  const y = yol(o.g);
  if (!y) return { g: o.g, t: o.t, k: o.k, s: [] };
  const c = yerler(y, xy(...o.k));
  let p = null;
  if (once && o.t - once.t < 9e5) {
    if (once.g === o.g) p = once.s;
    else { const a = xy(...once.k); if (Math.hypot(a[0] - y.p[0][0], a[1] - y.p[0][1]) < 200) p = [0]; } // yeni sefere başladı
  }
  let s = c;
  if (p?.length) {
    if (p.some(m => m > y.boy - 150)) p = [...p, 0]; // kampüse varan otobüs oradan yeniden kalkar
    const dk = (o.t - once.t) / 6e4, uygun = c.filter(m => p.some(q => m - q > -60 && m - q < 1000 * dk + 200));
    if (uygun.length) s = uygun;
  }
  return { g: o.g, t: o.t, k: o.k, s };
}
export function tahmin(iz, yer, simdi) {
  const y = yol(iz.g);
  if (!y || simdi - iz.t > 3e5) return null;
  // Metroya gidişte de uğranır; kampüs yönündeki (sonraki) durak alınır.
  const h = y.durak.findLast(d => d.ad === HEDEF_AD[yer]);
  if (!h) return null;
  const once = iz.s.filter(m => m <= h.m + 40);
  if (!once.length) return null;
  if (iz.s.length > 1) return iz.s.every(m => m < 120 || m > y.boy - 150) ? null : { belirsiz: true };
  const s = iz.s[0];
  if (s < 120) return null; // ilk durakta bekliyor, ne zaman kalkacağı bilinmiyor
  const yakin = y.durak.reduce((a, d) => Math.abs(d.m - s) < Math.abs(a.m - s) ? d : a);
  return { hat: y.hat, m: Math.max(0, h.m - s), dk: Math.max(0, Math.round((h.m - s) / HIZ - (simdi - iz.t) / 6e4)), nerede: yakin.ad, durak: y.durak.filter(d => d.m > s + 40 && d.m <= h.m).length };
}

const IBB = "https://api.ibb.gov.tr/iett/FiloDurum/SeferGerceklesme.asmx";
export function konumAyikla(metin) {
  const j = metin.match(/GetHatOtoKonum_jsonResult>(\[[\s\S]*?\])<\//);
  if (!j) throw new Error("konum okunamadı");
  return JSON.parse(duz(j[1])).map(b => ({ no: String(b.kapino), g: String(b.guzergahkodu), t: Date.parse(String(b.son_konum_zamani).replace(" ", "T") + "+03:00"), k: [+b.enlem, +b.boylam] })).filter(b => b.t && b.k[0] && b.k[1]);
}
async function konumlar(hat) {
  const r = await fetch(IBB, {
    method: "POST", signal: AbortSignal.timeout(8000),
    headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: '"http://tempuri.org/GetHatOtoKonum_json"' },
    body: `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetHatOtoKonum_json xmlns="http://tempuri.org/"><HatKodu>${hat}</HatKodu></GetHatOtoKonum_json></soap:Body></soap:Envelope>`,
  });
  if (!r.ok) throw new Error("İBB " + r.status);
  return konumAyikla(await r.text());
}
const bellek = {}; // veritabanı bağlı değilse son konumlar burada tutulur
async function izler(hat, env) {
  const yeni = await konumlar(hat);
  let once = bellek[hat] ?? {};
  if (env.DB) {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS konum (hat TEXT PRIMARY KEY, veri TEXT NOT NULL)").run();
    once = JSON.parse((await env.DB.prepare("SELECT veri FROM konum WHERE hat = ?").bind(hat).first())?.veri ?? "{}");
  }
  const son = {};
  for (const b of yeni) son[b.no] = once[b.no]?.t >= b.t ? once[b.no] : izle(once[b.no], b);
  bellek[hat] = son;
  if (env.DB && yeni.some(b => son[b.no] !== once[b.no])) await env.DB.prepare("INSERT INTO konum (hat, veri) VALUES (?, ?) ON CONFLICT (hat) DO UPDATE SET veri = excluded.veri").bind(hat, JSON.stringify(son)).run();
  return Object.values(son);
}
async function konumdan(durak, env) {
  const simdi = Date.now(), saat = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" });
  const l = (await Promise.all(HEDEF[durak].map(h => izler(h, env)))).flat().map(z => tahmin(z, durak, simdi)).filter(Boolean);
  return {
    durak, zaman: simdi, kaynak: "konum", belirsiz: l.filter(x => x.belirsiz).length,
    otobusler: l.filter(x => !x.belirsiz && x.dk <= 45).sort((a, b) => a.dk - b.dk).slice(0, 6)
      .map(x => ({ hat: x.hat, yon: "", saat: saat.format(simdi + x.dk * 6e4), dk: x.dk, kesin: true, nerede: x.nerede, durak: x.durak })),
  };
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

// --- Yemek oylama (1-5, puan 0 oyu siler) ---
// Cloudflare D1 veritabanı DB adıyla bağlanınca çalışır; bağlı değilse site oylamayı göstermez.
// Saklanan: tarih, yemek adı, puan ve tarayıcının ürettiği rastgele numara. IP veya isim tutulmaz.
const OY_BAS = 11, OY_SON = 19; // yalnızca o günün yemeği, 11.00 ile 19.00 arasında oylanır
let tabloHazir = false;
async function tablo(db) {
  if (tabloHazir) return;
  // oy5: 5 üzerinden puanlar. İlk sürümde 10 üzerinden verilen oylar (oy tablosu) yarıya bölünüp taşınır.
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS oy (tarih TEXT NOT NULL, ad TEXT NOT NULL, kisi TEXT NOT NULL, puan INTEGER NOT NULL, PRIMARY KEY (tarih, ad, kisi)) WITHOUT ROWID"),
    db.prepare("CREATE TABLE IF NOT EXISTS oy5 (tarih TEXT NOT NULL, ad TEXT NOT NULL, kisi TEXT NOT NULL, puan REAL NOT NULL, PRIMARY KEY (tarih, ad, kisi)) WITHOUT ROWID"),
    db.prepare("INSERT OR IGNORE INTO oy5 (tarih, ad, kisi, puan) SELECT tarih, ad, kisi, MAX(1, puan / 2.0) FROM oy"),
    db.prepare("DELETE FROM oy"),
  ]);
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
  const { results } = await env.DB.prepare("SELECT tarih, ad, AVG(puan) AS ort, COUNT(*) AS n FROM oy5 WHERE tarih >= ? GROUP BY tarih, ad").bind(ilk).all();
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
  if (!Number.isInteger(puan) || puan < 0 || puan > 5 || typeof ad !== "string" || !/^[0-9a-f-]{36}$/.test(kisi)) return cevap({ hata: "geçersiz oy" }, 400, 0);
  const s = istanbul();
  if (tarih !== s.gun || s.saat < OY_BAS || s.saat >= OY_SON) return cevap({ hata: "oylama kapalı" }, 403, 0);
  // Yalnızca yayınlanan menüdeki yemeklere oy verilebilir.
  const { menu } = await (await menuGetir(istek, ctx)).json();
  if (!Object.values(menu).flat().some(g => g.tarih === tarih && g.yemek.some(y => y.ad === ad || y.alt === ad))) return cevap({ hata: "bu yemek menüde yok" }, 400, 0);
  await tablo(env.DB);
  if (puan === 0) await env.DB.prepare("DELETE FROM oy5 WHERE tarih = ? AND ad = ? AND kisi = ?").bind(tarih, ad, kisi).run();
  else {
  // İki ana yemek arasında tercih varsa kişi yalnızca birine oy verir; verdiği puanı değiştirebilir.
  const es = Object.values(menu).flat().filter(g => g.tarih === tarih).flatMap(g => g.yemek).filter(y => y.alt && y.alt !== y.ad && (y.ad === ad || y.alt === ad)).map(y => y.ad === ad ? y.alt : y.ad);
  for (const diger of es) {
    if (await env.DB.prepare("SELECT 1 AS var FROM oy5 WHERE tarih = ? AND kisi = ? AND ad = ?").bind(tarih, kisi, diger).first()) return cevap({ hata: "diğer ana yemeğe oy verildi" }, 409, 0);
  }
  await env.DB.prepare("INSERT INTO oy5 (tarih, ad, kisi, puan) VALUES (?, ?, ?, ?) ON CONFLICT (tarih, ad, kisi) DO UPDATE SET puan = excluded.puan").bind(tarih, ad, kisi, puan).run();
  }
  const t = await env.DB.prepare("SELECT AVG(puan) AS ort, COUNT(*) AS n FROM oy5 WHERE tarih = ? AND ad = ?").bind(tarih, ad).first();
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
      try {
        const c = cevap(await konumdan(durak, env ?? {}), 200, SANIYE);
        ctx.waitUntil(caches.default.put(anahtar, c.clone()));
        return c;
      } catch (e2) {
        return cevap({ hata: "canlı bilgi alınamadı" }, 502, 0);
      }
    }
  },
};
