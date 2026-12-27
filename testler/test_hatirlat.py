"""hatirlat.py testleri: neyin listeye girdiği ve e-postanın ne zaman gittiği. GitHub'a bağlanmaz."""

import json
import re
import sys
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

PORTAL = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PORTAL))

import hatirlat  # noqa: E402

BUGUN = date(2028, 2, 7)
DEPO = "biri/master-portali"


def portal(durum="tamam", bakildi="2028-02-01", okunamayan=(), izin="2028-02-01", **ek):
    satir = {"deger": "24", "yil": "2027", "kaynak": "https://ornek.edu/sira", "bakildi": "2026-12-27", "durum": durum}
    if durum == "kontrol":
        satir["neden"] = "Sayfa açılmadı"
    program = {"kimlik": "mit-mban", "okul": "MIT", "program": "Business Analytics", "bilgiler": {"prestij": satir},
               "sartlar": {"kaynak": "https://ornek.edu/basvuru", "bakildi": bakildi}, **ek}
    return {"programlar": [program], "okunamayan": list(okunamayan), "izin": {"bakildi": izin}}


class Maddeler(unittest.TestCase):
    def bul(self, *girdi, **ek):
        return hatirlat.maddeler(portal(*girdi, **ek), DEPO, BUGUN)

    def test_her_sey_tamamsa_liste_bos(self):
        self.assertEqual(self.bul(), {})

    def test_eskiyen_ve_kontrol_isteyen_bilgi_listeye_girer(self):
        eski = self.bul("eski")["mit-mban/prestij"][1]
        for parca in ("QS sırası", "27.12.2026", "https://ornek.edu/sira", f"https://github.com/{DEPO}/edit/main/elle.csv"):
            self.assertIn(parca, eski)
        self.assertIn("Sayfa açılmadı", self.bul("kontrol")["mit-mban/prestij"][1])

    def test_sartlarin_burs_tutarinin_ve_izin_kurallarinin_yasina_bakilir(self):
        self.assertEqual(self.bul(bakildi="2027-01-10"), {})             # 13 ay dolmadı
        sart = self.bul(bakildi="2027-01-01")["mit-mban/sartlar"][1]
        self.assertIn("başvuru şartları", sart)
        self.assertNotIn("burs", sart)
        self.assertIn("ayar/programlar/mit-mban.json", sart)
        self.assertIn("burs", self.bul(bakildi="2027-01-01", destek={"kaynak": "https://ornek.edu/burs"})["mit-mban/sartlar"][1])
        self.assertEqual(list(self.bul(izin="2027-01-01")), ["izin"])

    def test_okunamayan_resmi_kaynak_listeye_girer(self):
        self.assertEqual(list(self.bul(okunamayan=[{"ad": "Döviz kurları", "kaynak": "https://ecb.eu", "tarih": "2027-12-01"}])), ["kaynak/Döviz kurları"])

    def test_gercek_verinin_hepsi_eskiyince_liste_githuba_sigar(self):
        veri = hatirlat.portal_oku()
        self.assertGreater(len(hatirlat.maddeler(veri, DEPO, date(2040, 1, 1))), len(veri["programlar"]))
        for program in veri["programlar"]:
            for satir in program["bilgiler"].values():
                satir["durum"] = "eski"
        hepsi = hatirlat.maddeler(veri, DEPO, date(2040, 1, 1))
        yazi = hatirlat.govde(hepsi, DEPO)
        self.assertLess(len(yazi), 65536)                                # GitHub'ın sınırı
        self.assertEqual(hatirlat.eski_anahtarlar(yazi), set(hepsi))      # sığmayan madde yeni sanılmasın


class EPosta(unittest.TestCase):
    """E-posta liste açılınca ve listeye yeni madde yorumla eklenince gider."""

    def calistir(self, maddeler, acik=None):
        with mock.patch.object(hatirlat, "acik_liste", return_value=acik), mock.patch.object(hatirlat, "gh") as gh, mock.patch("builtins.print"):
            hatirlat.esitle(maddeler, DEPO)
        return [c.args[1] for c in gh.call_args_list], gh.call_args_list

    A, B = {"a/prestij": ("MIT", "- a")}, {"b/ucret": ("Duke", "- b")}

    def liste(self, maddeler):
        return {"number": 7, "body": hatirlat.govde(maddeler, DEPO)}

    def test_bos_listede_hicbir_sey_yapilmaz(self):
        self.assertEqual(self.calistir({})[0], [])

    def test_ilk_madde_liste_acar_ve_sahibine_haber_verir(self):
        adimlar, cagrilar = self.calistir(self.A)
        self.assertEqual(adimlar, ["create"])
        self.assertIn("@biri", cagrilar[0].kwargs["yazi"])

    def test_ayni_liste_ikinci_kez_eposta_gondermez(self):
        self.assertEqual(self.calistir(self.A, self.liste(self.A))[0], [])

    def test_yeni_madde_yorumla_bildirilir(self):
        adimlar, cagrilar = self.calistir(self.A | self.B, self.liste(self.A))
        self.assertEqual(adimlar, ["edit", "comment"])
        self.assertIn("- b", cagrilar[1].kwargs["yazi"])
        self.assertNotIn("- a", cagrilar[1].kwargs["yazi"])

    def test_duzelen_madde_sessizce_silinir_hepsi_duzelince_kapanir(self):
        self.assertEqual(self.calistir(self.A, self.liste(self.A | self.B))[0], ["edit"])
        self.assertEqual(self.calistir({}, self.liste(self.A))[0], ["close"])


class ListeyiBul(unittest.TestCase):
    def ara(self, *kayitlar):
        with mock.patch.object(hatirlat, "gh", return_value=json.dumps(kayitlar)) as gh:
            return hatirlat.acik_liste(DEPO), gh.call_args.args

    def test_acik_liste_dogrudan_sorguyla_bulunur(self):
        """'gh issue list --app' listeyi bulamıyordu; her hafta yeni liste açılırdı."""
        liste = {"number": 7, "title": hatirlat.BASLIK, "body": "x"}
        bulunan, komut = self.ara({"number": 9, "title": "başka", "body": None}, liste)
        self.assertEqual(bulunan, liste)
        self.assertEqual(komut[0], "api")
        self.assertIn("state=open", komut[1])
        self.assertIn("creator=github-actions%5Bbot%5D", komut[1])      # başkasının açtığına dokunulmaz

    def test_liste_yoksa_none(self):
        self.assertIsNone(self.ara()[0])

    def test_deneme_listeyi_bulamazsa_durur(self):
        with (mock.patch.object(hatirlat, "acik_liste", return_value=None), mock.patch.object(hatirlat.time, "sleep"),
              mock.patch.object(hatirlat, "gh", return_value="https://github.com/biri/master-portali/issues/3") as gh):
            with self.assertRaises(SystemExit):
                hatirlat.dene(DEPO)
        self.assertEqual(gh.call_args.args[1], "close")                  # açık deneme listesi bırakmaz


class HaftalikIs(unittest.TestCase):
    def test_hatirlatma_yayini_durduramaz(self):
        yazi = (PORTAL / ".github" / "workflows" / "haftalik.yml").read_text(encoding="utf-8")
        isler = dict(re.findall(r"^  (\w+):\n    name: .*?\n((?:    .*\n|\n)*)", yazi[yazi.index("\njobs:"):], re.M))
        self.assertIn("python3 hatirlat.py", isler["hatirlat"])
        self.assertIn("issues: write", isler["hatirlat"])
        self.assertIn("needs: guncelle\n", isler["yayimla"])


# ------------------------------------------------------------ çeyrek hatırlatması

from datetime import timedelta  # noqa: E402
from urllib.parse import parse_qs, urlsplit  # noqa: E402


class SahteGitHub:
    """gh yerine geçer: listeleri ve yorumları bellekte tutar."""

    def __init__(self):
        self.listeler, self.yorumlar, self.epostalar, self.komutlar = [], {}, [], []

    def ac(self, baslik, yazi, kim=hatirlat.BOT, durum="open"):
        no = len(self.listeler) + 1
        self.listeler.append({"number": no, "title": baslik, "body": yazi, "state": durum, "user": {"login": kim}})
        self.yorumlar[no] = []
        return no

    def __call__(self, *komut, yazi=None):
        if komut[0] == "api":
            adres = urlsplit(komut[1])
            soru = parse_qs(adres.query)
            if adres.path.endswith("/comments"):
                kayitlar = self.yorumlar[int(adres.path.split("/")[-2])]
            else:
                kayitlar = [i for i in self.listeler if soru["state"][0] in ("all", i["state"])
                            and i["user"]["login"] == soru["creator"][0]]
            boy, sayfa = int(soru["per_page"][0]), int(soru["page"][0])
            return json.dumps(kayitlar[(sayfa - 1) * boy:sayfa * boy])
        self.komutlar.append(komut[1])
        if komut[1] == "create":
            no = self.ac(komut[komut.index("--title") + 1], yazi)
            self.epostalar.append(yazi)
            return f"https://github.com/{DEPO}/issues/{no}"
        no = int(komut[2])
        if komut[1] == "comment":
            self.yorumlar[no].append({"body": yazi, "user": {"login": hatirlat.BOT}})
            self.epostalar.append(yazi)
        elif komut[1] == "close":
            assert "--comment" not in komut, "kapanış yorumu ikinci bir e-posta yollar"
            self.listeler[no - 1]["state"] = "closed"
        else:
            raise AssertionError(komut)
        return ""


def anahtar(yazi):
    return re.search(r"<!-- ceyrek: (.*?) -->", yazi)[1]


def calistir_gunler(github, donemler, gunler):
    with mock.patch.object(hatirlat, "gh", github), mock.patch("builtins.print"):
        for gun in gunler:
            hatirlat.ceyrek_hatirlat(donemler, DEPO, gun)


def pazartesiler(adim=1):
    gun = date(2027, 1, 4)
    while gun < date(2032, 1, 1):
        yield gun
        gun += timedelta(weeks=adim)


DENEME_TAKVIMI = [
    {"ad": "Bahar 2027", "baslar": "2027-03-09", "ders": True, "ilk_ders": "2027-03-10", "son_ders": "2027-05-21"},
]


class CeyrekDortYil(unittest.TestCase):
    """Gerçek ayar/yol.json ile."""

    @classmethod
    def setUpClass(cls):
        cls.donemler = hatirlat.takvim_oku()
        cls.beklenen = sorted(f"{d['ad']}/{tur}" for d in cls.donemler if d["ders"] for tur in ("baslangic", "bitis"))
        cls.github = SahteGitHub()
        calistir_gunler(cls.github, cls.donemler, pazartesiler())

    def test_her_hatirlatma_tam_bir_kez_cikar(self):
        self.assertEqual(sorted(map(anahtar, self.github.epostalar)), self.beklenen)

    def test_tek_liste_vardir_kapali_durur_bir_kez_kapatilir(self):
        self.assertEqual([i["state"] for i in self.github.listeler], ["closed"])
        self.assertEqual(self.github.komutlar.count("close"), 1)

    def test_bir_hafta_atlanarak_calissa_da_hicbiri_kaybolmaz(self):
        github = SahteGitHub()
        calistir_gunler(github, self.donemler, pazartesiler(adim=2))
        self.assertEqual(sorted(map(anahtar, github.epostalar)), self.beklenen)

    def test_tarihler_takvimle_ayni(self):
        takvim = {d["ad"]: d for d in self.donemler}
        for yazi in self.github.epostalar:
            ad, tur = anahtar(yazi).split("/")
            d = takvim[ad]
            if tur == "baslangic":
                yaklasik = "" if "ilk_ders" in d else "yaklaşık "
                satir = f"Başlangıç: {yaklasik}{hatirlat.gun_yaz(d.get('ilk_ders', d['baslar']))}"
            elif "son_ders" in d:
                satir = f"Bitiş: {hatirlat.gun_yaz(d['son_ders'])}"
            else:
                satir = "Bitiş tarihi resmî takvimde henüz yok."
            self.assertIn(f"\n\n{satir}\n\n", yazi)
            self.assertEqual("ders aldıysan" in yazi, bool(d.get("istege_bagli")), ad)

    def test_metinde_kisisel_bilgi_yok(self):
        """Metnin tamamı kalıba uymalı: ad, tarih, site linki dışında bir şey eklenirse test kırılır."""
        ad = "(?:" + "|".join(re.escape(d["ad"]) for d in self.donemler if d["ders"]) + ")"
        tarih = r"\d\d\.\d\d\.\d{4}"
        kalip = (rf"@biri, {ad}: çeyrek (?:başlıyor, (?:ders aldıysan )?rotana bak|bitti, (?:ders aldıysan )?notlarını gir ve çeyreği kapat)\.\n\n"
                 rf"(?:Başlangıç: (?:yaklaşık )?{tarih}|Bitiş: {tarih}|Bitiş tarihi resmî takvimde henüz yok\.)\n\n"
                 rf"Site: https://biri\.github\.io/master-portali/\n\n<!-- ceyrek: {ad}/(?:baslangic|bitis) -->")
        for yazi in self.github.epostalar:
            self.assertRegex(yazi, rf"\A{kalip}\Z")


class CeyrekZamani(unittest.TestCase):
    def gonderilen(self, *gunler, donemler=DENEME_TAKVIMI, github=None):
        github = github or SahteGitHub()
        calistir_gunler(github, donemler, gunler)
        return [anahtar(y) for y in github.epostalar]

    def test_vaktinden_once_gitmez(self):
        self.assertEqual(self.gonderilen(date(2027, 3, 7)), [])
        self.assertEqual(self.gonderilen(date(2027, 3, 8)), ["Bahar 2027/baslangic"])
        self.assertEqual(self.gonderilen(date(2027, 5, 21)), [])             # son ders günü
        self.assertEqual(self.gonderilen(date(2027, 5, 22)), ["Bahar 2027/bitis"])

    def test_gecikince_kaybolmaz_cok_eskiyse_gitmez(self):
        self.assertEqual(self.gonderilen(date(2027, 3, 15)), ["Bahar 2027/baslangic"])     # bir hafta geç
        self.assertEqual(self.gonderilen(date(2027, 3, 28)), ["Bahar 2027/baslangic"])     # 20 gün geç
        self.assertEqual(self.gonderilen(date(2027, 3, 29)), [])                           # 21 gün geç

    def test_ayni_hatirlatma_iki_kez_gitmez(self):
        gunler = [date(2027, 3, 8) + timedelta(days=i) for i in range(21)]
        self.assertEqual(self.gonderilen(*gunler, gunler[0]), ["Bahar 2027/baslangic"])

    def test_baskasinin_listesine_ve_yorumuna_guvenilmez(self):
        isaret = "<!-- ceyrek: Bahar 2027/baslangic -->"
        github = SahteGitHub()
        github.ac(hatirlat.CEYREK_BASLIK, isaret, kim="yabanci")
        self.assertEqual(self.gonderilen(date(2027, 3, 8), github=github), ["Bahar 2027/baslangic"])
        github = SahteGitHub()
        no = github.ac(hatirlat.CEYREK_BASLIK, "", durum="closed")
        github.yorumlar[no].append({"body": isaret, "user": {"login": "yabanci"}})
        self.assertEqual(self.gonderilen(date(2027, 3, 8), github=github), ["Bahar 2027/baslangic"])

    def test_yuzden_fazla_kayitta_da_liste_ve_yorum_bulunur(self):
        github = SahteGitHub()
        for _ in range(100):
            github.ac("başka", "", durum="closed")
        no = github.ac(hatirlat.CEYREK_BASLIK, "", durum="closed")
        github.yorumlar[no] = [{"body": "x", "user": {"login": "yabanci"}}] * 100
        github.yorumlar[no].append({"body": "<!-- ceyrek: Bahar 2027/baslangic -->", "user": {"login": hatirlat.BOT}})
        self.assertEqual(self.gonderilen(date(2027, 3, 8), github=github), [])
        self.assertEqual(github.komutlar, [])

    def test_acik_kalan_liste_eposta_atmadan_kapatilir(self):
        github = SahteGitHub()
        github.ac(hatirlat.CEYREK_BASLIK, "<!-- ceyrek: Bahar 2027/baslangic -->")
        self.assertEqual(self.gonderilen(date(2027, 3, 8), github=github), [])
        self.assertEqual(github.komutlar, ["close"])

    def test_tarihi_olmayan_ceyrek(self):
        takvim = [{"ad": "Güz 2030", "baslar": "2030-09-01", "ders": True},
                  {"ad": "Kış 2030-31", "baslar": "2030-12-01", "ders": False}]
        github = SahteGitHub()
        self.assertEqual(self.gonderilen(date(2030, 9, 2), donemler=takvim, github=github), ["Güz 2030/baslangic"])
        self.assertIn("Başlangıç: yaklaşık 01.09.2030", github.epostalar[0])
        self.assertEqual(self.gonderilen(date(2030, 11, 25), donemler=takvim), [])
        github = SahteGitHub()
        self.assertEqual(self.gonderilen(date(2030, 12, 2), donemler=takvim, github=github), ["Güz 2030/bitis"])
        self.assertIn("Bitiş tarihi resmî takvimde henüz yok.", github.epostalar[0])
        self.assertNotRegex(github.epostalar[0], r"\d\d\.\d\d\.\d{4}")      # uydurma bitiş günü yazılmaz

    def test_ders_olmayan_donem_icin_gitmez(self):
        takvim = [{"ad": "Okuldan önce", "baslar": "2026-12-01", "ders": False}]
        self.assertEqual(self.gonderilen(date(2026, 12, 7), donemler=takvim), [])


class IkiIs(unittest.TestCase):
    def calistir(self, hatali):
        with (mock.patch.object(hatirlat, "portal_oku"), mock.patch.object(hatirlat, "maddeler"),
              mock.patch.object(hatirlat, "takvim_oku"), mock.patch.object(hatirlat, "esitle") as esitle,
              mock.patch.object(hatirlat, "ceyrek_hatirlat") as ceyrek, mock.patch.object(hatirlat.traceback, "print_exc")):
            {"esitle": esitle, "ceyrek": ceyrek}[hatali].side_effect = RuntimeError("bozuk")
            with self.assertRaises(SystemExit) as cikis:
                hatirlat.haftalik(DEPO, BUGUN)
        esitle.assert_called_once()
        ceyrek.assert_called_once()
        self.assertIn("::error::", str(cikis.exception.code))

    def test_liste_isi_bozulsa_da_ceyrek_calisir(self):
        self.calistir("esitle")

    def test_ceyrek_isi_bozulsa_da_liste_calisir(self):
        self.calistir("ceyrek")


if __name__ == "__main__":
    unittest.main()
