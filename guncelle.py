"""Master portalının haftalık güncelleme programı.

Ne yapar?
    1. ayar/programlar içindeki program dosyalarını okur.
    2. Okulların sayfalarını indirir, ücreti ve son tarihi "okuma tarifi" ile bulur.
    3. Yeni değeri eskisiyle karşılaştırır. Şüpheliyse eskisini korur ve "kontrol" der.
    4. elle.csv'ye yazdıklarını üstüne koyar. Elle yazılan her zaman kazanır.
    5. Sitenin okuduğu veri/portal.js dosyasını yazar.

Nasıl çalıştırılır?
    python guncelle.py                internete bakar, her şeyi yeniler
    python guncelle.py --cevrimdisi   internete bakmaz, elindeki dosyaları birleştirir
"""

import argparse
import csv
import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

KLASOR = Path(__file__).resolve().parent
PROGRAMLAR = KLASOR / "ayar" / "programlar"
YOL = KLASOR / "ayar" / "yol.json"
IZIN = KLASOR / "ayar" / "izin.json"
STAJLAR = KLASOR / "ayar" / "stajlar.json"
ELLE = KLASOR / "elle.csv"
BILGILER = KLASOR / "veri" / "bilgiler.json"
DEGISENLER = KLASOR / "veri" / "degisenler.json"
PORTAL_JS = KLASOR / "veri" / "portal.js"

BASLIK = {"User-Agent": "Mozilla/5.0 (compatible; master-portali/1.0)"}

# elle.csv'ye yazılabilecek bilgiler ve doğru yazılışları.
# Örnek değer, hata çıkarsa kullanıcıya gösterilir.
BICIMLER = {
    "ucret": (r"\d+ (USD|EUR|GBP|CAD|CHF|SEK|NOK)", "96884 USD"),
    "cepten": (r"\d+ (USD|EUR|GBP|CAD|CHF|SEK|NOK)", "15166 USD"),
    "prestij": (r"\d{1,3}", "24"),
    "ise_girme": (r"\d{1,3}(\.\d+)? / (\d{1,2} ay|mezuniyette|yazmıyor)", "98.5 / 6 ay"),
    "maas": (r"\d+ (USD|EUR|GBP|CAD|CHF|SEK|NOK) (ortalama|ortanca)", "139496 USD ortalama"),
    "son_tarih": (r"\d{4}-\d{2}-\d{2}", "2027-01-05"),
}

# Resmî kaynakların Değişenler ekranındaki adı ve tarayıcıda açılacak sayfası.
RESMI = {
    "kurlar": ("Döviz kurları", "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html"),
    "abd_kurallari": ("ABD'de çalışma izni belgeleri", "https://www.federalregister.gov/agencies/homeland-security-department"),
    "ingiltere_izni": ("İngiltere mezun vizesi", "https://www.gov.uk/graduate-visa"),
    "abd_maaslari": ("ABD'de mezun maaşları", "https://collegescorecard.ed.gov/"),
}

EN_COK_UCRET_DEGISIMI = 0.15   # ücret bir seferde %15'ten fazla değişirse kabul edilmez
ELLE_OMRU = timedelta(days=395)  # elle yazılan değer 13 ay sonra "eski" sayılır
SUSKUN_GUN = 45                # bu kadar gündür okunamayan resmî kaynak sitede yazılır
UZAKLIK = 120                  # sayı, tarifteki sözden en çok bu kadar harf uzakta olabilir


class Dur(ValueError):
    """Bilerek durduran hata. Mesajı kullanıcı okur: neyin yanlış olduğunu ve nerede olduğunu söyler."""


# ---------------------------------------------------------------- sayfa okuma

def sadelestir(metin):
    """Boşlukları teke indirir, süslü tırnakları düz tırnağa çevirir."""
    metin = metin.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    return re.sub(r"\s+", " ", metin).strip()


def duz_metin(html):
    """Sayfadaki kodları atar, yalnızca okunan yazıyı döndürür."""
    sayfa = BeautifulSoup(html, "html.parser")
    for parca in sayfa(["script", "style", "noscript", "svg"]):
        parca.decompose()
    return sadelestir(sayfa.get_text(" "))


ISARET = {"$": None, "US$": "USD", "USD": "USD", "C$": "CAD", "CA$": "CAD", "CAD": "CAD",
          "€": "EUR", "EUR": "EUR", "EURO": "EUR", "EUROS": "EUR",
          "£": "GBP", "GBP": "GBP", "CHF": "CHF"}
_ISARET = r"US\$|CA\$|C\$|USD|CAD|GBP|CHF|EUROS?|EUR|\$|€|£"
_SAYI = r"(?<![\d.,])(?:\d{1,3}(?:[.,' ]\d{3})+|\d{4,6})(?:[.,]\d{2})?(?!\d)"
TUTAR = re.compile(rf"(?:(?P<on>{_ISARET})\s?)?(?P<sayi>{_SAYI})(?:\s?(?P<arka>{_ISARET})(?![A-Za-z]))?", re.I)


def tutarlari_bul(metin, para):
    """Metindeki para tutarlarını (başlangıç, bitiş, sayı) olarak sıralar.

    Para işareti ya da binlik ayracı olmayan sayılar (2027 gibi yıllar) sayılmaz.
    """
    tutarlar = []
    for eslesme in TUTAR.finditer(metin):
        isaret = (eslesme["on"] or eslesme["arka"] or "").upper()
        yazi = re.sub(r"[.,]\d{2}$", "", eslesme["sayi"])          # kuruşu at
        if not isaret and not re.search(r"\D", yazi):
            continue
        if ISARET.get(isaret) not in (None, para):                  # başka para birimi
            continue
        tutarlar.append((eslesme.start(), eslesme.end(), int(re.sub(r"\D", "", yazi))))
    return tutarlar


AYLAR = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
_AY = r"(?P<ay>jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?"
_GUN = r"(?P<gun>\d{1,2})(?:st|nd|rd|th)?"
TARIHLER = [
    re.compile(rf"\b{_AY} {_GUN}(?:,? (?P<yil>20\d\d))?\b", re.I),   # January 5, 2027
    re.compile(rf"\b{_GUN} {_AY}(?:,? (?P<yil>20\d\d))?\b", re.I),   # 5 January 2027
]


def tarihleri_bul(metin, bugun):
    """Metindeki tarihleri (başlangıç, bitiş, tarih) olarak sıralar."""
    tarihler = []
    for kalip in TARIHLER:
        for eslesme in kalip.finditer(metin):
            ay = AYLAR.index(eslesme["ay"][:3].lower()) + 1
            yillar = [int(eslesme["yil"])] if eslesme["yil"] else [bugun.year - 1, bugun.year, bugun.year + 1]
            for yil in yillar:
                try:
                    gun = date(yil, ay, int(eslesme["gun"]))
                except ValueError:          # 30 Şubat gibi olmayan bir gün
                    continue
                # Yıl yazmıyorsa: son üç ay ile önümüzdeki dokuz ay arasına düşen yıl.
                if eslesme["yil"] or timedelta(days=-90) <= gun - bugun < timedelta(days=275):
                    tarihler.append((eslesme.start(), eslesme.end(), gun))
    return sorted(set(tarihler))


def soze_en_yakin(metin, soz, yon, adaylar):
    """Tarifteki söz sayfada kaç kez geçiyorsa, her birine en yakın adayı toplar."""
    bulunan = set()
    for eslesme in re.finditer(re.escape(sadelestir(soz)), metin, re.I):
        if yon == "sonra":
            yakin = [a for a in adaylar if 0 <= a[0] - eslesme.end() <= UZAKLIK]
            bulunan.update(a[2] for a in yakin[:1])
        else:
            yakin = [a for a in adaylar if 0 <= eslesme.start() - a[1] <= UZAKLIK]
            bulunan.update(a[2] for a in yakin[-1:])
    return bulunan


def para_oku(metin, tarif):
    """Tarife uyan tutarı "62955 USD" biçiminde döndürür. Tek bir sayı uymuyorsa None."""
    metin = sadelestir(metin)
    adaylar = soze_en_yakin(metin, tarif["yakin"], tarif["yon"], tutarlari_bul(metin, tarif["para"]))
    toplamlar = {round(sayi * tarif.get("carpan", 1) + tarif.get("ek", 0)) for sayi in adaylar}
    uygun = [t for t in toplamlar if tarif["en_az"] <= t <= tarif["en_cok"]]
    return f"{uygun[0]} {tarif['para']}" if len(uygun) == 1 else None


def tarih_oku(metin, tarif, bugun):
    """Tarife uyan tarihi "2027-01-05" biçiminde döndürür. Tek bir tarih uymuyorsa None."""
    metin = sadelestir(metin)
    adaylar = soze_en_yakin(metin, tarif["yakin"], tarif["yon"], tarihleri_bul(metin, bugun))
    uygun = [t for t in adaylar if timedelta(days=-400) <= t - bugun <= timedelta(days=550)]
    return uygun[0].isoformat() if len(uygun) == 1 else None


def cumle_var(metin, tarif):
    """Tarifteki cümle sayfada hâlâ duruyor mu?"""
    return sadelestir(tarif["cumle"]).lower() in sadelestir(metin).lower()


def rapor_yili(metin, tarif):
    """Sayfada bildiğimizden yeni bir işe girme raporu varsa yılını döndürür."""
    rapor = r"(?:employment|placement|career outcomes)"
    yillar = re.findall(rf"(20\d\d)[^.]{{0,40}}?{rapor}", metin, re.I)
    yillar += re.findall(rf"{rapor}[^.]{{0,40}}?(20\d\d)", metin, re.I)
    yeni = [int(y) for y in yillar if tarif["yil"] < int(y) <= tarif["yil"] + 5]
    return max(yeni) if yeni else None


# ---------------------------------------------------------------- sayfa indirme

def robots_izni(kurallar, adres):
    """Sitenin robots.txt dosyası bu sayfayı okumamıza izin veriyor mu?"""
    okuyucu = RobotFileParser()
    okuyucu.parse(kurallar.splitlines())
    return okuyucu.can_fetch("master-portali", adres)


def indir(adres, deneme=2):
    """Sayfayı indirir. Açılmazsa bir kez daha dener; yine olmazsa nedenini yazar, None döndürür."""
    for kacinci in range(deneme):
        if kacinci:
            time.sleep(3)
        try:
            cevap = requests.get(adres, headers=BASLIK, timeout=(6, 20))
        except requests.RequestException as hata:
            neden = type(hata).__name__
            continue
        if cevap.status_code == 200:
            return cevap
        neden = f"cevap {cevap.status_code}"
        if cevap.status_code < 500 and cevap.status_code != 429:
            break                                 # 403, 404: yeniden denemenin yararı yok
    print(f"  açılmadı ({neden}): {adres.split('?')[0]}")   # soru işaretinden sonra anahtar olabilir
    return None


def robots_oku(site, deneme=2):
    """Sitenin robots.txt yazısı. Dosya yoksa boş yazı, siteye ulaşılamazsa None."""
    for kacinci in range(deneme):
        if kacinci:
            time.sleep(3)
        try:
            cevap = requests.get(f"{site}/robots.txt", headers=BASLIK, timeout=(6, 15))
        except requests.RequestException as hata:
            neden = type(hata).__name__
            continue
        if cevap.status_code < 500:
            return cevap.text if cevap.status_code == 200 else ""
        neden = f"cevap {cevap.status_code}"
    print(f"  siteye ulaşılamadı ({neden}): {site}")
    return None


def sayfa_mi(tur, icerik):
    """PDF ve resimler yazı gibi okunmaz; yalnızca gerçek sayfalar okunur."""
    return ("html" in tur or not tur) and not icerik.lstrip().startswith(b"%PDF")


def siteyi_indir(adresler):
    """Aynı sitedeki sayfaları sırayla indirir, aralarında en az bir saniye bekler."""
    parca = urlsplit(adresler[0])
    kurallar = robots_oku(f"{parca.scheme}://{parca.netloc}")
    sayfalar = dict.fromkeys(adresler)
    for adres in adresler if kurallar is not None else []:
        if not robots_izni(kurallar, adres):
            print(f"  açılmadı (robots.txt izin vermiyor): {adres}")
            continue
        time.sleep(1)
        cevap = indir(adres)
        if cevap is None:
            continue
        if sayfa_mi(cevap.headers.get("Content-Type", ""), cevap.content):
            sayfalar[adres] = cevap.content
        else:
            print(f"  açılmadı (sayfa değil, dosya): {adres}")
    return sayfalar


def sayfalari_indir(adresler):
    """Bütün sayfaları indirir. Farklı siteler aynı anda, aynı site sırayla okunur."""
    siteler = {}
    for adres in sorted(set(adresler)):
        siteler.setdefault(urlsplit(adres).netloc, []).append(adres)
    sayfalar = {}
    with ThreadPoolExecutor(max_workers=12) as isciler:
        for sonuc in isciler.map(siteyi_indir, siteler.values()):
            sayfalar.update(sonuc)
    return sayfalar


def sayfa_basligi(html):
    """Tarayıcı sekmesinde yazan başlık. Beklenen yerine gelen sayfayı kayıtta tanımak için."""
    baslik = BeautifulSoup(html, "html.parser").title
    return re.sub(r"[^\w\s.,:&|'()/-]", "", sadelestir(baslik.get_text()))[:80] if baslik else "yok"


def programlari_tara(programlar, sayfalar, bugun):
    """İndirilen sayfalara okuma tariflerini uygular: {(program, bilgi): değer}."""
    metinler = {adres: duz_metin(html) for adres, html in sayfalar.items() if html}
    okunan = {}
    for kimlik, program in programlar.items():
        for bilgi, tarif in program.get("oku", {}).items():
            metin = metinler.get(tarif["sayfa"])
            if metin is None:
                okunan[kimlik, bilgi] = None
            elif bilgi == "rapor":
                linkler = " ".join(a["href"] for a in BeautifulSoup(sayfalar[tarif["sayfa"]], "html.parser").find_all("a", href=True))
                okunan[kimlik, bilgi] = rapor_yili(metin + " " + linkler, tarif) or 0
            elif "cumle" in tarif:
                okunan[kimlik, bilgi] = cumle_var(metin, tarif)
            elif bilgi == "son_tarih":
                okunan[kimlik, bilgi] = tarih_oku(metin, tarif, bugun)
            else:
                okunan[kimlik, bilgi] = para_oku(metin, tarif)
    bos = {programlar[kimlik]["oku"][bilgi]["sayfa"] for (kimlik, bilgi), deger in okunan.items() if not deger and bilgi != "rapor"}
    for adres in sorted(bos & set(metinler)):
        print(f"  aranan yazı yok: {adres} (başlığı: {sayfa_basligi(sayfalar[adres])})")
    return okunan


# ---------------------------------------------------------------- birleştirme

def kabul_et(bilgi, eski, yeni):
    """Yeni değere güvenelim mi? (kullanılacak değer, "tamam" ya da "kontrol") döndürür."""
    if yeni is None:
        return eski, "kontrol"
    if eski is None or eski == yeni:
        return yeni, "tamam"
    if bilgi in ("ucret", "cepten"):
        eski_sayi, eski_para = eski.split()
        yeni_sayi, yeni_para = yeni.split()
        fark = abs(int(yeni_sayi) - int(eski_sayi))
        if eski_para != yeni_para or fark > EN_COK_UCRET_DEGISIMI * int(eski_sayi):
            return eski, "kontrol"
    if bilgi == "son_tarih" and yeni < eski:
        return eski, "kontrol"
    return yeni, "tamam"


def elle_oku(yol):
    """elle.csv'yi okur. Yanlış yazılmış satırı, satır numarasıyla hata olarak söyler."""
    satirlar = yol.read_text(encoding="utf-8-sig").splitlines()
    ayrac = ";" if satirlar and satirlar[0].count(";") > satirlar[0].count(",") else ","
    degerler = {}
    for sira, satir in enumerate(csv.reader(satirlar, delimiter=ayrac), start=1):
        if sira == 1 or not any(satir):
            continue
        yer = f"elle.csv {sira}. satır"
        if len(satir) != 5:
            raise Dur(f"{yer}: 5 sütun olmalı (program, bilgi, değer, yıl, kaynak), {len(satir)} var")
        program, bilgi, deger, yil, kaynak = (s.strip() for s in satir)
        if bilgi not in BICIMLER:
            raise Dur(f"{yer}: '{bilgi}' diye bir bilgi yok. Olabilecekler: {', '.join(BICIMLER)}")
        kalip, ornek = BICIMLER[bilgi]
        if not re.fullmatch(kalip, deger):
            raise Dur(f"{yer}: '{deger}' yanlış yazılmış. Doğrusu şöyle: {ornek}")
        if not yil or not kaynak.startswith("https://"):
            raise Dur(f"{yer}: yıl boş olamaz, kaynak https:// ile başlamalı")
        if (program, bilgi) in degerler:
            raise Dur(f"{yer}: {program} için {bilgi} iki kez yazılmış")
        degerler[program, bilgi] = {"deger": deger, "yil": yil, "kaynak": kaynak}
    return degerler


def okundugu_yil(bilgi, deger, bugun):
    """Otomatik değişen bir değerin yanına yazılacak yıl."""
    if bilgi == "son_tarih":
        yil, ay = int(deger[:4]), int(deger[5:7])
        return f"{yil + 1 if ay >= 9 else yil} girişi"
    return f"{bugun.year} yılında okul sayfasından okundu"


def otomatik_satir(bilgi, tarif, eski, okunan, acilmadi, bugun):
    """Bir bilginin bu haftaki hâli. okunan: sayfadan çıkan değer, None: bulunamadı."""
    gun = bugun.isoformat()
    satir = dict(eski or {"kaynak": tarif["sayfa"], "bakildi": gun, "yil": str(bugun.year)})
    for eskimis in ("elle", "neden", "not"):
        satir.pop(eskimis, None)
    if tarif.get("not"):                       # "eyalet dışı", "2. tur" gibi kısa açıklama
        satir["not"] = tarif["not"]
    neden = "Sayfa açılmadı" if acilmadi else None

    if "cumle" in tarif:                       # yalnızca söz yerinde mi diye bakılan bilgi
        satir["durum"] = "tamam" if okunan else "kontrol"
        neden = neden or "Sayfadaki söz değişmiş ya da kalkmış"
    elif bilgi == "rapor":
        satir["durum"] = "kontrol" if okunan else "tamam"
        neden = f"{okunan} raporu çıkmış olabilir"
        if okunan is None:                     # sayfa açılmadıysa rapor için telaş etme
            return satir | {"durum": "tamam"}
    else:
        deger, satir["durum"] = kabul_et(bilgi, satir.get("deger"), okunan)
        if deger is None:                      # ne eski değer var ne yenisi
            return None
        if deger != satir.get("deger"):
            satir |= {"deger": deger, "yil": okundugu_yil(bilgi, deger, bugun), "kaynak": tarif["sayfa"]}
        neden = neden or (f"Sayfada {okunan} yazıyor, eskisinden çok farklı" if okunan else "Sayfada bulunamadı")

    if satir["durum"] == "tamam":
        satir["bakildi"] = gun
        satir.pop("okunamadi", None)
    elif not okunan and eski and eski["durum"] == "tamam" and "okunamadi" not in eski:
        # Okulun sitesi arada bir açılmıyor ya da başka sayfa veriyor. İlkinde beklenir, üst üste ikincisinde uyarılır.
        satir |= {"durum": "tamam", "okunamadi": gun}
    else:
        satir["neden"] = neden
    return satir


def elle_satir(yazilan, eski, bugun):
    """elle.csv'den gelen değer. İlk görüldüğü günü saklar, 13 ay sonra "eski" der."""
    ayni = eski and eski.get("elle") and all(eski.get(a) == yazilan[a] for a in ("deger", "yil", "kaynak"))
    bakildi = eski["bakildi"] if ayni else bugun.isoformat()
    return yazilan | {"bakildi": bakildi, "durum": omru(bakildi, bugun), "elle": True}


def omru(bakildi, bugun):
    """Elle girilen bilgi 13 aydan eskiyse "eski", değilse "tamam"."""
    return "eski" if bugun - date.fromisoformat(bakildi) > ELLE_OMRU else "tamam"


def birlestir(programlar, eski, okunan, elle, bugun, acilmayan=frozenset()):
    """Eski değerleri, sayfalardan okunanları ve elle yazılanları birleştirir.

    (yeni bilgiler, bu seferki değişiklikler) döndürür.
    """
    yeni, degisenler = {"programlar": {}}, []
    for kimlik, program in programlar.items():
        eskiler = eski.get("programlar", {}).get(kimlik, {})
        tarifler = program.get("oku", {})
        satirlar = {}
        for bilgi in sorted(set(tarifler) | {b for k, b in elle if k == kimlik}):
            onceki = eskiler.get(bilgi)
            if (kimlik, bilgi) in elle:
                satir = elle_satir(elle[kimlik, bilgi], onceki, bugun)
            elif (kimlik, bilgi) in okunan:
                acilmadi = tarifler[bilgi]["sayfa"] in acilmayan
                satir = otomatik_satir(bilgi, tarifler[bilgi], onceki, okunan[kimlik, bilgi], acilmadi, bugun)
            else:
                satir = onceki
            if satir is None:
                continue
            satirlar[bilgi] = satir
            if onceki and onceki.get("deger") != satir.get("deger"):
                degisenler.append({"tarih": bugun.isoformat(), "program": kimlik, "bilgi": bilgi,
                                   "eski": onceki.get("deger"), "yeni": satir.get("deger"), "kaynak": satir["kaynak"]})
        sinif = program.get("sinif")
        if sinif and "sinif" not in tarifler:      # PDF ya da kapalı sayfa: otomatik bakılamıyor, yaşına bakılır
            satirlar["sinif"] = {"kaynak": sinif["kaynaklar"][0], "yil": sinif["yil"], "bakildi": sinif["bakildi"],
                                 "durum": omru(sinif["bakildi"], bugun)}
        yeni["programlar"][kimlik] = satirlar
    return yeni, degisenler


# ---------------------------------------------------------------- resmî kaynaklar

def kur_coz(xml):
    """Avrupa Merkez Bankası dosyasından 1 avronun karşılıklarını çıkarır."""
    gun = re.search(r"time=['\"](\d{4}-\d{2}-\d{2})", xml)
    kurlar = dict(re.findall(r"currency=['\"](USD|GBP|CAD|CHF|SEK|NOK)['\"] rate=['\"]([\d.]+)", xml))
    if not gun or len(kurlar) < 6:                 # biri eksikse o ücretler dolara çevrilemez
        return None
    return {"tarih": gun[1], "EUR": 1.0} | {para: float(kur) for para, kur in kurlar.items()}


def kurlari_oku():
    cevap = indir("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml")
    return kur_coz(cevap.text) if cevap is not None else None


def abd_kurallari_oku():
    """ABD Resmî Gazetesi'ndeki mezuniyet sonrası çalışma izni belgeleri, yeniden eskiye."""
    turler = {"Rule": "kural", "Proposed Rule": "teklif", "Notice": "duyuru", "Presidential Document": "başkanlık kararı"}
    belgeler = {}
    for konu in ('"optional practical training"', '"H-1B"'):
        cevap = indir("https://www.federalregister.gov/api/v1/documents.json?per_page=20&order=newest"
                      "&fields[]=title&fields[]=html_url&fields[]=publication_date&fields[]=type"
                      "&conditions[agencies][]=homeland-security-department"
                      f"&conditions[term]={requests.utils.quote(konu)}")
        if cevap is None:
            return None
        for belge in cevap.json().get("results", []):
            if re.search(r"student|practical training|H-1B|nonimmigrant|specialty", belge["title"], re.I):
                belgeler[belge["html_url"]] = {"tarih": belge["publication_date"], "baslik": belge["title"],
                                               "tur": turler.get(belge["type"], "belge"), "kaynak": belge["html_url"]}
    return sorted(belgeler.values(), key=lambda b: b["tarih"], reverse=True)[:12]


def ingiltere_izni_oku():
    """gov.uk'deki Graduate visa sayfasının son değişme günü ve izin süreleri."""
    cevap = indir("https://www.gov.uk/api/content/graduate-visa")
    if cevap is None:
        return None
    sayfa = cevap.json()
    metin = duz_metin(json.dumps(sayfa.get("details", {})))
    sureler = sorted(set(re.findall(r"\b(18 months|2 years|3 years)\b", metin)))
    if not sayfa.get("public_updated_at") or not sureler:
        return None
    return {"tarih": sayfa["public_updated_at"][:10], "sureler": sureler,
            "kaynak": "https://www.gov.uk/graduate-visa"}


def izin_degisti(onceki, yeni):
    """Sayfanın tarihi ya da yazdığı süreler değişti mi?"""
    return bool(onceki and yeni) and any(onceki.get(a) != yeni.get(a) for a in ("tarih", "sureler"))


def abd_maaslarini_oku(programlar):
    """College Scorecard: programı bitiren ABD'lilerin 1 yıl sonraki ortanca maaşı."""
    istenen = {k: p["scorecard"] for k, p in programlar.items() if p.get("scorecard")}
    alan = "latest.programs.cip_4_digit"
    maaslar = {}
    for cip in sorted({s["cip"] for s in istenen.values()}):
        okullar = sorted({s["okul"] for s in istenen.values() if s["cip"] == cip})
        cevap = indir("https://api.data.gov/ed/collegescorecard/v1/schools?per_page=100"
                      f"&api_key={os.environ.get('SCORECARD_ANAHTARI', 'DEMO_KEY')}"
                      f"&id={','.join(map(str, okullar))}&{alan}.code={cip}&{alan}.credential.level=5"
                      f"&fields=id,{alan}.code,{alan}.credential.level,{alan}.earnings.1_yr.overall_median_earnings")
        if cevap is None:
            return None
        for okul in cevap.json().get("results", []):
            for bolum in okul.get(alan, []):
                maas = bolum["earnings"]["1_yr"]["overall_median_earnings"]
                if bolum["code"] == cip and bolum["credential"]["level"] == 5 and maas:
                    maaslar[okul["id"], cip] = maas
    return {k: maaslar[s["okul"], s["cip"]] for k, s in istenen.items() if (s["okul"], s["cip"]) in maaslar}


def dene(oku, *girdiler):
    """Kaynağı okur. Beklenmedik bir cevap gelirse None verir: eski değer kalır, güncelleme durmaz."""
    try:
        return oku(*girdiler)
    except (AttributeError, IndexError, KeyError, TypeError, ValueError) as hata:
        print(f"  okunamadı: {oku.__name__} ({type(hata).__name__}: {hata})")
        return None


def resmi_kaynaklar(programlar, eski, bugun):
    """Kur, çalışma izni ve maaş kaynaklarını okur. Okunamayanın eski hâli ve eski tarihi kalır."""
    gun = bugun.isoformat()
    okunan = {"kurlar": dene(kurlari_oku), "abd_kurallari": dene(abd_kurallari_oku),
              "ingiltere_izni": dene(ingiltere_izni_oku), "abd_maaslari": dene(abd_maaslarini_oku, programlar)}
    for kaynak, veri in okunan.items():
        if not veri:
            print(f"  okunamadı: {RESMI[kaynak][0]}, eski hâli duruyor")
    haberler = []

    bilinen = {b["kaynak"] for b in eski.get("abd_kurallari", [])}
    if bilinen:
        haberler += [{"tarih": gun, "ulke": "ABD", "baslik": b["baslik"], "tur": b["tur"], "kaynak": b["kaynak"]}
                     for b in okunan["abd_kurallari"] or [] if b["kaynak"] not in bilinen]
    if izin_degisti(eski.get("ingiltere_izni"), okunan["ingiltere_izni"]):
        haberler.append({"tarih": gun, "ulke": "İngiltere", "baslik": "Graduate visa", "tur": "sayfa değişti",
                         "kaynak": okunan["ingiltere_izni"]["kaynak"]})

    bos = {"abd_kurallari": [], "abd_maaslari": {}}
    bilgiler = {kaynak: veri or eski.get(kaynak, bos.get(kaynak)) for kaynak, veri in okunan.items()}
    son = eski.get("okundu", {})
    bilgiler["okundu"] = {kaynak: gun if veri else son.get(kaynak) or eski.get("guncellendi", gun)
                          for kaynak, veri in okunan.items()}
    return bilgiler, haberler


def uzun_suredir_okunamayan(bilgiler):
    """SUSKUN_GUN'den uzun süredir okunamayan resmî kaynaklar."""
    sinir = (date.fromisoformat(bilgiler["guncellendi"]) - timedelta(days=SUSKUN_GUN)).isoformat()
    return [{"ad": ad, "kaynak": sayfa, "tarih": bilgiler["okundu"][kaynak]} for kaynak, (ad, sayfa) in RESMI.items()
            if bilgiler.get("okundu", {}).get(kaynak, sinir) < sinir]


# ---------------------------------------------------------------- dosyalar

def json_oku(yol, yoksa=None):
    if not yol.exists():
        return yoksa
    try:
        return json.loads(yol.read_text(encoding="utf-8"))
    except json.JSONDecodeError as hata:
        raise Dur(f"{yol.name} {hata.lineno}. satır: yazım hatası. Virgül, tırnak ya da parantez eksik olabilir.") from None


def yaz(yol, metin):
    """Önce geçici dosyaya yazar: yarıda kesilirse eski dosya bozulmaz."""
    gecici = yol.with_suffix(yol.suffix + ".gecici")
    gecici.write_text(metin, encoding="utf-8")
    gecici.replace(yol)


def json_yaz(yol, veri):
    yaz(yol, json.dumps(veri, ensure_ascii=False, indent=1) + "\n")


def programlari_oku():
    return {d.stem: json_oku(d) for d in sorted(PROGRAMLAR.glob("*.json"))}


def denetle(bilgiler):
    """Kaynağı, yılı ya da tarihi olmayan bir sayı siteye çıkmasın."""
    for kimlik, satirlar in bilgiler["programlar"].items():
        for bilgi, satir in satirlar.items():
            for alan in ("kaynak", "yil", "bakildi", "durum"):
                if not satir.get(alan):
                    raise Dur(f"{kimlik}, {bilgi}: '{alan}' boş")
            if bilgi in BICIMLER and not re.fullmatch(BICIMLER[bilgi][0], satir["deger"]):
                raise Dur(f"{kimlik}, {bilgi}: '{satir['deger']}' beklenen biçimde değil")


def portal_yaz(veri, yol, azalabilir=False):
    """Sitenin okuduğu dosyayı yazar. Program sayısı azaldıysa durur."""
    if yol.exists() and not azalabilir:
        onceki = json.loads(yol.read_text(encoding="utf-8").removeprefix("window.PORTAL = ").rstrip(";\n"))
        if len(veri["programlar"]) < len(onceki["programlar"]):
            raise Dur(f"Program sayısı azaldı: {len(onceki['programlar'])} -> {len(veri['programlar'])}. "
                             "Bilerek sildiysen --azalabilir ile çalıştır (GitHub'da Run workflow altındaki kutu).")
    metin = json.dumps(veri, ensure_ascii=False, separators=(",", ":"))
    metin = metin.replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    yaz(yol, f"window.PORTAL = {metin};\n")


def portal_hazirla(programlar, bilgiler, degisenler):
    """Site için gereken her şeyi tek sözlükte toplar."""
    liste = []
    for kimlik, program in programlar.items():
        site = {a: d for a, d in program.items() if a not in ("oku", "scorecard")}
        site["bilgiler"] = bilgiler["programlar"].get(kimlik, {})
        if kimlik in bilgiler.get("abd_maaslari", {}) and program.get("scorecard"):
            kod = program["scorecard"]
            site["abd_maasi"] = {"deger": bilgiler["abd_maaslari"][kimlik], "alan": kod["cip"], "okul": kod["okul"]}
        liste.append(site)
    return {"guncellendi": bilgiler["guncellendi"], "kurlar": bilgiler.get("kurlar"), "programlar": liste,
            "yol": json_oku(YOL), "izin": json_oku(IZIN), "stajlar": json_oku(STAJLAR), "abd_kurallari": bilgiler.get("abd_kurallari", [])[:6],
            "degisenler": degisenler, "okunamayan": uzun_suredir_okunamayan(bilgiler),
            "okundu": bilgiler.get("okundu", {}), "kur_kaynagi": RESMI["kurlar"][1]}


def main():
    secenekler = argparse.ArgumentParser(description="Master portalını günceller.")
    secenekler.add_argument("--cevrimdisi", action="store_true", help="internete bakmadan dosyaları birleştir")
    secenekler.add_argument("--azalabilir", action="store_true", help="program sayısının azalmasına izin ver")
    secim = secenekler.parse_args()

    bugun = date.today()
    programlar = programlari_oku()
    elle = elle_oku(ELLE)
    for kimlik, bilgi in elle:
        if kimlik not in programlar:
            raise Dur(f"elle.csv: '{kimlik}' diye bir program yok ({bilgi} satırı)")
    eski = json_oku(BILGILER, yoksa={"programlar": {}})
    degisenler = json_oku(DEGISENLER, yoksa=[])

    okunan, acilmayan, haberler = {}, set(), []
    resmi = {a: eski[a] for a in (*RESMI, "okundu") if eski.get(a)}
    if not secim.cevrimdisi:
        # Elle yazılan bilgi için sayfaya bakmaya gerek yok.
        adresler = {t["sayfa"] for k, p in programlar.items() for b, t in p.get("oku", {}).items() if (k, b) not in elle}
        sayfalar = sayfalari_indir(adresler)
        acilmayan = {adres for adres, html in sayfalar.items() if html is None}
        print(f"{len(sayfalar)} sayfanın {len(sayfalar) - len(acilmayan)} tanesi açıldı.")
        if len(acilmayan) > 0.7 * len(sayfalar):
            raise Dur("Sayfaların çoğu açılmadı. Bağlantıda sorun olabilir, hiçbir şey değiştirilmedi.")
        okunan = programlari_tara(programlar, sayfalar, bugun)
        resmi, haberler = resmi_kaynaklar(programlar, eski, bugun)

    bilgiler, yeni_degisen = birlestir(programlar, eski, okunan, elle, bugun, acilmayan)
    son_bakis = eski.get("guncellendi") if secim.cevrimdisi else bugun.isoformat()
    bilgiler |= resmi | {"guncellendi": son_bakis or bugun.isoformat()}
    denetle(bilgiler)
    degisenler = (yeni_degisen + haberler + degisenler)[:300]

    portal_yaz(portal_hazirla(programlar, bilgiler, degisenler), PORTAL_JS, secim.azalabilir)
    json_yaz(BILGILER, bilgiler)
    json_yaz(DEGISENLER, degisenler)

    kontrol = [(k, b, s["neden"]) for k, satirlar in bilgiler["programlar"].items()
               for b, s in satirlar.items() if s["durum"] == "kontrol"]
    print(f"{len(programlar)} program, {len(yeni_degisen) + len(haberler)} değişiklik, {len(kontrol)} kontrol bekleyen.")
    for kimlik, bilgi, neden in kontrol:
        print(f"  kontrol: {kimlik}, {bilgi}: {neden}")
    for kimlik, satirlar in bilgiler["programlar"].items():
        for bilgi, satir in satirlar.items():
            if satir["durum"] == "tamam" and "okunamadi" in satir:
                print(f"  bu kez okunamadı, bir dahakine yeniden bakılacak: {kimlik}, {bilgi}")


def calistir():
    """main'i çalıştırır. Bilerek verilen hatayı uzun döküm yerine tek cümleyle yazar."""
    try:
        main()
    except Dur as hata:
        # GitHub "::error::" ile başlayan satırı çalışmanın özet sayfasında gösterir.
        print(f"::error::{hata}" if os.environ.get("GITHUB_ACTIONS") else f"Durdu: {hata}")
        raise SystemExit(1) from None


if __name__ == "__main__":
    calistir()
