"""Elle bakılacak bilgi varsa GitHub'da bir liste (issue) açar; GitHub da depo sahibine e-posta gönderir.

Haftalık iş her güncellemeden sonra çalıştırır. Aynı madde için ikinci kez e-posta gitmez,
liste boşalınca kendiliğinden kapanır. Ek paket gerekmez, GitHub'ın kendi `gh` aracını kullanır.

    python3 hatirlat.py          listeyi eşitler
    python3 hatirlat.py --dene   e-postanın geldiğini görmek için örnek bir liste açıp kapatır
    python3 hatirlat.py --goster GitHub'a dokunmadan bugünkü listeyi yazar
"""

import json
import os
import re
import subprocess
import sys
import time
from datetime import date, timedelta
from pathlib import Path

PORTAL_JS = Path(__file__).resolve().parent / "veri" / "portal.js"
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


def satirlar(liste):
    """Maddeleri okul başlıkları altında toplar, GitHub'ın sınırına sığdırır."""
    gruplar = {}
    for baslik, satir in liste.values():
        gruplar.setdefault(baslik, []).append(satir)
    yazi, sigmayan = "", 0
    for baslik, grup in gruplar.items():
        parca = f"### {baslik}\n" + "\n".join(grup) + "\n\n"
        if sigmayan or len(yazi) + len(parca) > EN_UZUN - 20000:
            sigmayan += len(grup)
        else:
            yazi += parca
    return yazi + (f"Buraya sığmayan {sigmayan} madde daha var. Bunlar bitince yerlerine onlar gelir.\n" if sigmayan else "")


def govde(liste, depo):
    sahibi, ad = depo.split("/")
    return (f"@{sahibi}, portalda elle bakılacak {len(liste)} bilgi var. Portal o zamana kadar eski değerleri gösterir.\n\n"
            "Sayfaya bak, doğrusunu **düzelt** linkinden yaz. Şartlarda, sınıf profilinde ve çalışma izninde `bakildi` tarihini de değiştir. "
            "Değer aynı kaldıysa yeni yılını yazman yeter. İstersen bu listeyi Claude'a ver.\n\n"
            "Düzelttiğin madde buradan kendiliğinden silinir, liste bitince kapanır.\n\n"
            f"{satirlar(liste)}\nSite: https://{sahibi.lower()}.github.io/{ad}/\n\n<!-- maddeler: {json.dumps(sorted(liste), ensure_ascii=False)} -->")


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


if __name__ == "__main__":
    depo = os.environ.get("GITHUB_REPOSITORY", "MertDede1/master-portali")
    if "--dene" in sys.argv:
        dene(depo)
    else:
        bugunku = maddeler(portal_oku(), depo, date.today())
        print(satirlar(bugunku) or "Elle bakılacak bilgi yok.") if "--goster" in sys.argv else esitle(bugunku, depo)
