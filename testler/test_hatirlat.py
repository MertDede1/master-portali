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


if __name__ == "__main__":
    unittest.main()
