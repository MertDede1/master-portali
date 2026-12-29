# Master portalı

Site: <https://mertdede1.github.io/master-portali/>

Louisiana Tech Business Economics sonrası için 240 yüksek lisans programı: ücret, sıralama, işe girme oranı, başvuru şartları, profile göre öneri ve her programa özel giriş yolu.

Kişisel bir sitedir, okullarla bağlantısı yoktur. Logolar okullarındır.

## Nasıl güncel kalıyor?

Her pazartesi `guncelle.py` okulların sayfalarını okur. Testler geçerse site yeniden yayımlanır, geçmezse son sağlam hâliyle kalır.

Bir bilgi sayfada üst üste iki kez bulunamazsa ya da bir sayı bir anda çok değişirse eskisi korunur ve sitedeki **Değişenler** ekranı kontrol etmeni ister. Tek seferlik aksamalar için uyarı çıkmaz.

Site **Bugün** ekranıyla açılır. **Değişenler**'e oradan ya da sayfanın altından gidilir.

Pazartesiyi beklemeden güncellemek için: **Actions > Haftalık güncelleme > Run workflow**.

## Bir sayıyı elle düzeltmek

1. `elle.csv` dosyasını GitHub'da aç, kalem simgesine bas.
2. Satırı düzelt ya da yeni satır ekle: `program,bilgi,değer,yıl,kaynak`
3. **Commit changes** de. Site birkaç dakikada yenilenir.

Programın adı, `ayar/programlar` içindeki dosyasının adıdır (`mit-mban` gibi). Elle yazdığın değer sayfadan okunanın yerine geçer; satırı silersen otomatik okuma geri gelir.

| Bilgi | Ne demek | Nasıl yazılır |
|---|---|---|
| `ucret` | programın okul ücreti | `96884 USD` (USD, EUR, GBP, CAD, CHF) |
| `cepten` | destekten sonra kalan okul ücreti | `15166 USD` |
| `prestij` | QS sırası | `24` |
| `ise_girme` | işe girme oranı ve süresi | `98.5 / 6 ay`, `84 / mezuniyette`, `92 / yazmıyor` |
| `maas` | mezun maaşı | `139496 USD ortalama` ya da `139496 USD ortanca` |
| `son_tarih` | son başvuru tarihi | `2027-01-05` |

**Yılda bir** bakılacaklar: işe girme oranı ve maaş (okulun yeni raporu), QS sıraları, garanti seçeneklerin destek tutarı, sınıf profilleri. 13 aydan eski olanları Değişenler ekranı listeler.

## E-posta hatırlatması

Bir bilgi 13 aydan eski kalınca ya da "kontrol et" durumuna düşünce haftalık iş **Issues** sekmesinde bir liste açar, GitHub da depo sahibine e-posta gönderir. Listede okulun adı, bakılacak sayfa ve düzeltme linki yazar.

- Aynı madde için ikinci kez e-posta gelmez, yeni madde eklenince gelir.
- Düzeltilen madde bir sonraki çalışmada silinir, hepsi bitince liste kapanır.
- Her çeyreğin başında ve sonunda da birer hatırlatma gelir. Hepsi "Çeyrek hatırlatmaları" adlı kapalı listeye yazılır, tarihler `ayar/yol.json`'dan okunur.
- E-postanın geldiğini görmek için **Run workflow** altında "Bana deneme e-postası gönder" kutusunu işaretle.
- Gelmiyorsa GitHub'da **Settings > Notifications** altında "Participating, @mentions and custom" için e-postanın açık olduğuna ve istenmeyen klasörüne bak.

## Program eklemek ve silmek

- **Eklemek:** `ayar/programlar` içinden benzer bir programın dosyasını kopyala. Dosyanın adıyla içindeki `kimlik` aynı olsun. Bilgileri okulun sayfasından yaz, bulamadığına `null` de.
- **Silmek:** Programın dosyasını ve `elle.csv`'deki satırlarını sil. Bu sırada çalışmalar kırmızı olur, sorun değil. Sonra **Run workflow** altında "Bilerek program sildim" kutusunu işaretleyip başlat.

## Bir şey bozulursa

| Ne görüyorsun | Ne yap |
|---|---|
| Sitede "Otomatik güncelleme durmuş" | **Actions > Haftalık güncelleme** sayfasını aç, **Enable workflow** varsa ona, sonra **Run workflow**'a bas |
| Kırmızı bir çalışma | Çalışmayı, sonra kırmızı adımı aç. Hangi dosyanın ya da programın yanlış olduğu yazar |
| Bir okulda "kontrol et" | Okulun sayfasına bak, doğrusunu `elle.csv`'ye yaz |
| Değişenler'de "O günden beri okunamıyor" | Döviz, çalışma izni ya da maaş kaynağı 45 gündür okunamamış. Kaynağın sayfası taşınmışsa `guncelle.py` içindeki adresini değiştir |
| "deprecated" uyarısı | `.github/workflows/haftalik.yml` içinde uyarının söylediği adımın sürümünü (`@v7` gibi) yükselt |

## Dosyalar

| Dosya | İşi |
|---|---|
| `guncelle.py` | sayfaları okur, eski ve yeni sayıları birleştirir |
| `hatirlat.py` | elle bakılacakların listesini açar, günceller, kapatır; her çeyreğin başında ve sonunda hatırlatma gönderir |
| `elle.csv` | elle yazılan sayılar |
| `ayar/programlar/` | her programın şartları ve sayfadan okuma tarifi |
| `ayar/yol.json` | Louisiana Tech dersleri, öneri sırası ve çeyrekler |
| `ayar/stajlar.json` | Stajlar ekranı: açık stajlar, sana kapalı olanlar, F-1 staj izni kuralları. Her sonbaharda yeniden bakılır |
| `ayar/izin.json` | mezuniyet sonrası çalışma izni kuralları; Ülkeler bölümünün iş vizesi, maaş ve oturum bilgileri (`kalma`, `karsilastirma`) |
| `veri/` | güncellemenin yazdığı dosyalar, elle değiştirme |
| `rota.js` | ders önerileri, uyarılar ve çeyrekler |
| `hesap.js` | puan, zorluk, öneri ve giriş yolu hesapları |
| `ekranlar.js`, `uygulama.js`, `stil.css` | site |
| `testler/` | yayından önce çalışan testler |

## Bilgisayarda çalıştırmak

```bash
python3 -m venv .venv
.venv/bin/pip install -r gerekli.txt
.venv/bin/python guncelle.py
.venv/bin/python -m unittest discover -s testler
node --test testler/hesap.test.js testler/rota.test.js testler/ekranlar.test.js
```

Sonra `index.html` dosyasını tarayıcıda aç. Notların, stajların ve yıldızların yalnızca kendi cihazında durur, bu klasöre yazılmaz.
