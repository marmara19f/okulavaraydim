# Kampüs otobüsleri

Marmara Üniversitesi Maltepe kampüsünden kalkan otobüsler ve Küçükyalı Metro'dan okula canlı varışlar.
İETT'nin veya üniversitenin resmi sitesi değildir.

- `index.html`: sitenin tamamı
- `worker.js`: canlı bilgiyi İETT'den alıp siteye ileten aracı (Cloudflare Workers)

## 1. Siteyi yayınla (GitHub Pages)

1. GitHub'da **New repository** ile `kampus-otobus` adında, **Public** bir depo aç.
2. **Add file → Upload files** ile bu klasördeki dosyaları yükle, **Commit changes**'a bas.
3. **Settings → Pages** bölümünde **Deploy from a branch**, dal olarak `main` ve `/ (root)` seçip kaydet.
4. Birkaç dakika sonra site `https://KULLANICI-ADIN.github.io/kampus-otobus/` adresinde açılır.

Bu aşamada "Okuldan" bölümü tam çalışır, "Metrodan okula" bölümü "Canlı bilgi henüz bağlanmadı" der.

## 2. Canlı bilgiyi bağla (Cloudflare Workers)

1. Cloudflare'de ücretsiz hesap aç, **Workers** bölümünden yeni bir Worker oluştur, adını `kampus-otobus` koy.
2. **Edit code** ile düzenleyiciyi aç, içindekini sil, `worker.js` dosyasının tamamını yapıştır, **Deploy**'a bas.
3. Verilen adresi tarayıcıda aç. `{"zaman":...,"otobusler":[...]}` görüyorsan çalışıyor. Gece liste boş olabilir.
   `canlı bilgi alınamadı` görüyorsan İETT aracıyı engelliyor olabilir.
4. GitHub'da `index.html` dosyasını düzenle, `const CANLI="";` satırında tırnakların arasına bu adresi yaz ve kaydet.

## Tarife değişirse

Okuldan kalkış saatleri `index.html` içindeki `RAW` bölümünde durur ve 24 Aralık 2026 tarihlidir. Kendiliğinden güncellenmez.
