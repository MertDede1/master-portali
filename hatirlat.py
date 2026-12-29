"""Elle bakılacak bilgi varsa GitHub'da bir liste (issue) açar; GitHub da depo sahibine e-posta gönderir.

Haftalık iş her güncellemeden sonra çalıştırır. Aynı madde için ikinci kez e-posta gitmez,
liste boşalınca kendiliğinden kapanır. Ek paket gerekmez, GitHub'ın kendi `gh` aracını kullanır.

Her çeyreğin başında ve sonunda da bir hatırlatma gönderir (tarihler ayar/yol.json'dan).
Hepsi kapalı duran tek bir listeye yorum olarak yazılır.

    python3 hatirlat.py          listeyi eşitler, vakti gelen çeyrek hatırlatmasını gönderir
    python3 hatirlat.py --dene   e-postanın geldiğini görmek için örnek bir liste açıp kapatır
    python3 hatirlat.py --goster GitHub'a dokunmadan bugünkü listeyi yazar
"""

import json
import os
import re
import subprocess
import sys
import time
import traceback
from datetime import date, timedelta
from pathlib import Path

PORTAL_JS = Path(__file__).resolve().parent / "veri" / "portal.js"
YOL = Path(__file__).resolve().parent / "ayar" / "yol.json"
CEYREK_BASLIK = "Çeyrek hatırlatmaları"
BOT = "github-actions[bot]"         # haftalık işin GitHub'daki adı
EN_GEC = timedelta(days=20)         # vakti bundan çok geçmiş hatırlatma gönderilmez
BASLIK = "Portalda elle bakılacak bilgiler"
OMUR = timedelta(days=395)          # guncelle.py'deki gibi 13 ay
EN_UZUN = 60000                     # GitHub 65536 harften uzun listeyi kabul etmiyor

BILGI_ADI = {"ucret": "okul ücreti", "cepten": "destekle okul ücreti", "prestij": "QS sırası", "ise_girme": "işe girme oranı",
             "maas": "maaş", "son_tarih": "son başvuru tarihi", "rapor": "işe girme raporu", "sinav": "sınav şartı",
             "ingilizce": "İngilizce şartı", "destek": "burs ya da asistanlık", "sinif": "sınıf profili"}
ELLE_YAZILAN = {"ucret", "cepten", "prestij", "ise_girme", "maas", "son_tarih", "rapor"}


def portal_oku():
    yazi = PORTAL_JS.read_text(encoding="utf-8")
    return json.loads(yazi[yazi.index("{"):yazi.rindex("}") + 1])


def gun_yaz(gun):
    return date.fromisoformat(gun).strftime("%d.%m.%Y")


def maddeler(portal, depo, bugun):
    """Bakılması gerekenler: {anahtar: (başlık, satır)}. Anahtar, maddenin yeni olup olmadığını anlamaya yarar."""
    duzenle = f"https://github.com/{depo}/edit/main"
    eskimis = lambda gun: bugun - date.fromisoformat(gun) > OMUR
    liste = {}
    for p in portal["programlar"]:
        baslik, dosya = f"{p['okul']}, {p['program']}", f"ayar/programlar/{p['kimlik']}.json"
        for bilgi, s in p["bilgiler"].items():
            if s["durum"] == "tamam":
                continue
            neden = s["neden"] if s["durum"] == "kontrol" else f"en son {gun_yaz(s['bakildi'])} günü bakıldı"
            yer = "elle.csv" if bilgi in ELLE_YAZILAN else dosya
            liste[f"{p['kimlik']}/{bilgi}"] = (baslik, f"- **{BILGI_ADI.get(bilgi, bilgi)}**: {neden}. [Sayfa]({s['kaynak']}), [düzelt]({duzenle}/{yer})")
        sart = p["sartlar"]
        if eskimis(sart["bakildi"]):
            ad = "başvuru şartları ve burs tutarı" if p.get("destek") else "başvuru şartları"
            liste[f"{p['kimlik']}/sartlar"] = (baslik, f"- **{ad}**: en son {gun_yaz(sart['bakildi'])} günü bakıldı. [Sayfa]({sart['kaynak']}), [düzelt]({duzenle}/{dosya})")
    if eskimis(portal["izin"]["bakildi"]):
        liste["izin"] = ("Mezuniyet sonrası çalışma izni", f"- **ülkelerin kuralları**: en son {gun_yaz(portal['izin']['bakildi'])} günü bakıldı. [düzelt]({duzenle}/ayar/izin.json)")
    for k in portal["okunamayan"]:
        liste[f"kaynak/{k['ad']}"] = ("Resmî kaynaklar", f"- **{k['ad']}**: {gun_yaz(k['tarih'])} gününden sonra okunamadı. [Sayfa]({k['kaynak']})")
    return liste


def satirlar(liste, sinir=40000):
    """Maddeleri okul başlıkları altında toplar, en çok `sinir` harfe sığdırır."""
    gruplar = {}
    for baslik, satir in liste.values():
        gruplar.setdefault(baslik, []).append(satir)
    yazi, sigmayan = "", 0
    for baslik, grup in gruplar.items():
        parca = f"### {baslik}\n" + "\n".join(grup) + "\n\n"
        if sigmayan or len(yazi) + len(parca) > sinir:
            sigmayan += len(grup)
        else:
            yazi += parca
    return yazi + (f"Buraya sığmayan {sigmayan} madde daha var. Bunlar bitince yerlerine onlar gelir.\n" if sigmayan else "")


def govde(liste, depo):
    sahibi, ad = depo.split("/")
    anahtarlar = json.dumps(sorted(liste), ensure_ascii=False)      # görünmez; her madde burada kalmalı ki sonra yeni sanılmasın
    gorunen = satirlar(liste, EN_UZUN - 2000 - len(anahtarlar))     # program arttıkça gizli liste uzar, görünen kısalır
    return (f"@{sahibi}, portalda elle bakılacak {len(liste)} bilgi var. Portal o zamana kadar eski değerleri gösterir.\n\n"
            "Sayfaya bak, doğrusunu **düzelt** linkinden yaz. Şartlarda, sınıf profilinde ve çalışma izninde `bakildi` tarihini de değiştir. "
            "Değer aynı kaldıysa yeni yılını yazman yeter. İstersen bu listeyi Claude'a ver.\n\n"
            "Düzelttiğin madde buradan kendiliğinden silinir, liste bitince kapanır.\n\n"
            f"{gorunen}\nSite: https://{sahibi.lower()}.github.io/{ad}/\n\n<!-- maddeler: {anahtarlar} -->")


def eski_anahtarlar(yazi):
    bulunan = re.search(r"<!-- maddeler: (\[.*\]) -->", yazi)
    return set(json.loads(bulunan[1])) if bulunan else set()


def gh(*komut, yazi=None):
    """gh aracını çalıştırır; uzun yazıyı komut satırından değil girişten verir."""
    ek = ["--body-file", "-"] if yazi is not None else []
    return subprocess.run(["gh", *komut, *ek], input=yazi, text=True, stdout=subprocess.PIPE, check=True).stdout.strip()


def acik_liste(depo, baslik=BASLIK):
    """Haftalık işin açtığı liste. Depo herkese açık: başkasının aynı adla açtığına dokunulmaz."""
    cevap = gh("api", f"repos/{depo}/issues?state=open&per_page=100&creator=github-actions%5Bbot%5D")
    return next((i for i in json.loads(cevap) if i["title"] == baslik), None)


def esitle(liste, depo):
    acik = acik_liste(depo)
    if not liste:
        if acik:
            gh("issue", "close", str(acik["number"]), "--repo", depo, "--comment", "Hepsi tamam, bakılacak bilgi kalmadı.")
        print("Elle bakılacak bilgi yok.")
        return
    yazi = govde(liste, depo)
    if not acik:
        print("Liste açıldı:", gh("issue", "create", "--repo", depo, "--title", BASLIK, yazi=yazi))
        return
    no, onceki = str(acik["number"]), eski_anahtarlar(acik["body"])
    if acik["body"].replace("\r\n", "\n").strip() != yazi.strip():
        gh("issue", "edit", no, "--repo", depo, yazi=yazi)
    yeni = {a: m for a, m in liste.items() if a not in onceki}
    if yeni:                                # düzenleme e-posta göndermez, yorum gönderir
        gh("issue", "comment", no, "--repo", depo, yazi=f"@{depo.split('/')[0]}, listeye {len(yeni)} madde eklendi.\n\n{satirlar(yeni)}")
    print(f"Listede {len(liste)} madde var, {len(yeni)} tanesi yeni.")


def dene(depo):
    """Gerçek listenin geçtiği bütün adımları örnek bir listeyle dener."""
    baslik = "Deneme: portal hatırlatması"
    yazi = (f"@{depo.split('/')[0]}, bu bir denemedir, yapman gereken bir şey yok. Portalda bir bilgi eskiyince "
            "böyle bir e-posta alacaksın; içinde okulun adı ve bakılacak sayfanın linki olacak.")
    adres = gh("issue", "create", "--repo", depo, "--title", baslik, yazi=yazi)
    no = adres.rsplit("/", 1)[-1]
    bulundu = False
    try:
        for _ in range(5):                  # yeni liste sorguda birkaç saniye sonra görünebilir
            time.sleep(2)
            if acik_liste(depo, baslik):
                bulundu = True
                break
        gh("issue", "edit", no, "--repo", depo, yazi=yazi + "\n\nDüzenleme de çalıştı.")
    finally:
        gh("issue", "close", no, "--repo", depo, "--comment", "Deneme bitti.")
    if not bulundu:
        raise SystemExit("::error::Deneme listesi açıldı ama sorguda bulunamadı.")
    print("Deneme listesi açıldı, bulundu, düzenlendi ve kapatıldı:", adres)


def takvim_oku():
    return json.loads(YOL.read_text(encoding="utf-8"))["donemler"]


def hatirlatmalar(donemler):
    """Bütün çeyrek hatırlatmaları: (anahtar, gönderilebileceği ilk gün, metin)."""
    gun = date.fromisoformat
    en_uzun_ceyrek = max((gun(d["son_ders"]) - gun(d["baslar"]) for d in donemler if "son_ders" in d), default=timedelta(weeks=13))
    for sira, d in enumerate(donemler):
        if not d["ders"]:
            continue
        ad, kosul = d["ad"], "ders aldıysan " if d.get("istege_bagli") else ""
        ilk = d.get("ilk_ders", d["baslar"])
        yaklasik = "" if "ilk_ders" in d else "yaklaşık "
        # Başlangıç hatırlatması, ilk dersin haftasının pazartesisinden itibaren gider.
        yield (f"{ad}/baslangic", gun(ilk) - timedelta(days=gun(ilk).weekday()),
               f"{ad}: çeyrek başlıyor, {kosul}rotana bak.\n\nBaşlangıç: {yaklasik}{gun_yaz(ilk)}")
        if "son_ders" in d:
            vakit, bitis = gun(d["son_ders"]) + timedelta(days=1), f"Bitiş: {gun_yaz(d['son_ders'])}"
        else:
            # Bu gün metne yazılmaz, yalnızca ne zaman gönderileceğini belirler:
            # takvimdeki en uzun çeyrek kadar sonrası, ama sonraki dönemin başlangıcından geç değil.
            vakit, bitis = gun(d["baslar"]) + en_uzun_ceyrek + timedelta(days=1), "Bitiş tarihi resmî takvimde henüz yok."
            if sira + 1 < len(donemler):
                vakit = min(vakit, gun(donemler[sira + 1]["baslar"]))
        yield f"{ad}/bitis", vakit, f"{ad}: çeyrek bitti, {kosul}notlarını gir ve çeyreği kapat.\n\n{bitis}"


def tum_kayitlar(adres):
    """GitHub bir seferde en çok 100 kayıt verir; bütün sayfaları toplar."""
    ayrac = "&" if "?" in adres else "?"
    kayitlar, sayfa = [], 1
    while True:
        parca = json.loads(gh("api", f"{adres}{ayrac}per_page=100&page={sayfa}"))
        kayitlar += parca
        if len(parca) < 100:
            return kayitlar
        sayfa += 1


def ceyrek_hatirlat(donemler, depo, bugun):
    vakti = sorted((h for h in hatirlatmalar(donemler) if h[1] <= bugun <= h[1] + EN_GEC), key=lambda h: h[1])
    if not vakti:
        print("Zamanı gelen çeyrek hatırlatması yok.")
        return
    # Kapalı listeye de bakılır. Depo herkese açık: yalnızca haftalık işin açtığı liste ve yazdığı yorum sayılır.
    listeler = tum_kayitlar(f"repos/{depo}/issues?state=all&creator=github-actions%5Bbot%5D")
    liste = next((i for i in listeler if i["title"] == CEYREK_BASLIK), None)
    no, acik, yazilar = None, False, []
    if liste:
        no, acik = str(liste["number"]), liste["state"] == "open"
        yorumlar = tum_kayitlar(f"repos/{depo}/issues/{no}/comments")
        yazilar = [liste["body"] or ""] + [y["body"] for y in yorumlar if y["user"]["login"] == BOT]
    gonderilen = {a for y in yazilar for a in re.findall(r"<!-- ceyrek: (.*?) -->", y)}
    sahibi, depo_adi = depo.split("/")
    for anahtar, _, metin in vakti:
        if anahtar in gonderilen:
            continue
        yazi = f"@{sahibi}, {metin}\n\nSite: https://{sahibi.lower()}.github.io/{depo_adi}/\n\n<!-- ceyrek: {anahtar} -->"
        if no is None:
            no = gh("issue", "create", "--repo", depo, "--title", CEYREK_BASLIK, yazi=yazi).rsplit("/", 1)[-1]
            acik = True
        else:
            gh("issue", "comment", no, "--repo", depo, yazi=yazi)
        print("Çeyrek hatırlatması gönderildi:", anahtar)
    if acik:                                # yorumsuz kapatılır: kapanış yorumu ayrı bir e-posta olurdu
        gh("issue", "close", no, "--repo", depo)


def haftalik(depo, bugun):
    """İki işi de yapar. Biri hata verirse öbürü yine çalışır, program sonunda hatayla çıkar."""
    isler = {"elle bakılacaklar": lambda: esitle(maddeler(portal_oku(), depo, bugun), depo),
             "çeyrek hatırlatması": lambda: ceyrek_hatirlat(takvim_oku(), depo, bugun)}
    hatali = []
    for ad, yap in isler.items():
        try:
            yap()
        except Exception:
            traceback.print_exc()
            hatali.append(ad)
    if hatali:
        raise SystemExit(f"::error::Yapılamayan iş: {', '.join(hatali)}.")


if __name__ == "__main__":
    depo = os.environ.get("GITHUB_REPOSITORY", "MertDede1/master-portali")
    if "--dene" in sys.argv:
        dene(depo)
    elif "--goster" in sys.argv:
        print(satirlar(maddeler(portal_oku(), depo, date.today())) or "Elle bakılacak bilgi yok.")
    else:
        haftalik(depo, date.today())
