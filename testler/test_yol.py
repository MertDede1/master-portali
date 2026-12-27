"""Yol haritasını denetler: ders sırası kataloğa uyuyor mu, krediler tutuyor mu?

Çalıştırmak için portal klasöründe:
    python -m unittest testler.test_yol
"""

import functools
import json
import unittest
from pathlib import Path

PORTAL = Path(__file__).resolve().parent.parent

# Bölümün bütün planlarda istediği dersler (katalog 2026-27, Business Economics).
BOLUM = {
    "ENGL 1013", "ENGL 1023", "COMM 1013", "HUM1", "HUM2", "MATH 1253", "BISC 1013", "BUSN 1103", "CIS 1253",
    "FEN1", "FEN2", "ECON 2013", "ECON 2023", "ACCT 2013", "ACCT 2023", "BLAW 2553", "QA 2333", "SANAT",
    "ENGL 3053", "BUSN 3201", "CIS 3103", "CIS 3483", "ECON 3123", "FINC 3183", "MGMT 3103", "MGMT 3333",
    "MKTG 3003", "ISL1", "ISL2", "BUSN 4953", "ECON 3503", "ECON 4083", "ECON 4373", "ECON1", "ECON2",
    "MUHFIN", "ULUS",
}


def her_plan(denetim):
    """Denetimi altı planda ayrı ayrı çalıştırır. Kalan olursa hangi plan olduğu yazar."""
    @functools.wraps(denetim)
    def hepsi(self):
        for baslangic, planlar in self.yol["planlar"].items():
            for tur in ("minorlu", "minorsuz"):
                with self.subTest(baslangic=baslangic, tur=tur):
                    denetim(self, baslangic, tur, planlar[tur])
    return hepsi


class YolHaritasi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.yol = json.loads((PORTAL / "ayar" / "yol.json").read_text(encoding="utf-8"))
        cls.dersler = cls.yol["dersler"]
        cls.ders_donemleri = [d["ad"] for d in cls.yol["donemler"] if d["ders"]]

    def kredi(self, kodlar):
        return sum(self.dersler[k]["kredi"] for k in kodlar)

    def test_alti_plan_var(self):
        self.assertEqual(set(self.yol["planlar"]), {"1023", "1013", "1233"})
        for planlar in self.yol["planlar"].values():
            self.assertLessEqual({"minorlu", "minorsuz"}, set(planlar))

    def test_donemler_dogru_sirada(self):
        self.assertEqual(self.ders_donemleri[0], "Bahar 2027")
        self.assertEqual(self.ders_donemleri[-1], "Bahar 2031")
        self.assertEqual(len(self.ders_donemleri), 13)

    @her_plan
    def test_planlar_donem_sirasinda(self, baslangic, tur, plan):
        self.assertEqual(list(plan), self.ders_donemleri)

    @her_plan
    def test_her_ders_bir_kez(self, baslangic, tur, plan):
        hepsi = [k for kodlar in plan.values() for k in kodlar]
        self.assertEqual(len(hepsi), len(set(hepsi)))
        self.assertLessEqual(set(hepsi), set(self.dersler))

    @her_plan
    def test_on_kosul_daha_once(self, baslangic, tur, plan):
        """Her dersin ön koşulu önceki bir dönemde. İç liste: içinden biri yeter."""
        biten = set(self.yol["planlar"][baslangic]["sayilan"])
        alinan = 0
        for donem, kodlar in plan.items():
            for kod in kodlar:
                ders = self.dersler[kod]
                for secenek in ders.get("onkosul", []):
                    self.assertTrue(biten & set(secenek), f"{donem}: {kod} için {secenek} yok")
                self.assertGreaterEqual(alinan, ders.get("en_az_kredi", 0), f"{donem}: {kod}")
            biten |= set(kodlar)
            alinan += self.kredi(kodlar)

    @her_plan
    def test_donem_yuku(self, baslangic, tur, plan):
        """Tam zamanlı sayılmak için en az 8, ağır gelmesin diye en çok 14 kredi."""
        for donem, kodlar in plan.items():
            self.assertTrue(8 <= self.kredi(kodlar) <= 14, f"{donem}: {self.kredi(kodlar)} kredi")

    @her_plan
    def test_bolum_dersleri_tam(self, baslangic, tur, plan):
        hepsi = {k for kodlar in plan.values() for k in kodlar}
        self.assertLessEqual(BOLUM, hepsi)
        self.assertGreaterEqual(self.kredi(hepsi), 120)

    @her_plan
    def test_minor_kurali(self, baslangic, tur, plan):
        """24 kredi; 2413 ve 2423 zorunlu, 9 kredisi 3000 üstü, istatistik en çok 6."""
        sayilan = [k for kodlar in plan.values() for k in kodlar if self.dersler[k].get("minor")]
        if tur == "minorsuz":
            self.assertEqual(sayilan, [])
            return
        self.assertEqual(self.kredi(sayilan), 24)
        self.assertLessEqual({"MATH 2413", "MATH 2423"}, set(sayilan))
        ust = [k for k in sayilan if int(k.split()[1]) > 3000]
        self.assertGreaterEqual(self.kredi(ust), 9)
        self.assertLessEqual(self.kredi([k for k in sayilan if k.startswith("STAT")]), 6)
        self.assertNotIn("STAT 4023", sayilan)

    @her_plan
    def test_bir_donemde_iki_agir_matematik_yok(self, baslangic, tur, plan):
        """Calculus zinciri sürerken aynı döneme ikinci bir minor dersi konmaz."""
        for donem, kodlar in plan.items():
            agir = [k for k in kodlar if self.dersler[k].get("minor") and k < "MATH 2999"]
            self.assertLessEqual(len(agir), 1, donem)

    @her_plan
    def test_basvurudan_once_temel_dersler(self, baslangic, tur, plan):
        """Programların en çok istediği dersler 2030 yazından önce bitmiş olmalı."""
        once = {k for d, kodlar in plan.items() if d not in ("Güz 2030", "Kış 2030-31", "Bahar 2031") for k in kodlar}
        istenen = {"QA 2333", "ISL1", "ISL2", "ECON 3503"}
        if tur == "minorlu":
            istenen |= {"MATH 2413", "MATH 2423", "MATH 2433", "MATH 2443", "MATH 3083", "STAT 4053"}
        self.assertLessEqual(istenen, once)

    def test_konularin_dersleri_tanimli(self):
        for konu in self.yol["konular"].values():
            self.assertTrue(konu["ad"])
            for kod in konu["dersler"]:
                self.assertIn(kod, self.dersler)

    def test_programlama_secmelileri(self):
        """Programlama açıkken işletme seçmelilerinin yerine CIS 3153 ve 3233 gelir."""
        self.assertEqual(self.yol["programlama"], {"ISL1": "CIS 3153", "ISL2": "CIS 3233"})

    @her_plan
    def test_programlama_giris_dersinden_sonra(self, baslangic, tur, plan):
        sira = [k for kodlar in plan.values() for k in kodlar]
        self.assertLess(sira.index("CIS 1253"), sira.index("ISL1"))
        donem = {k: i for i, kodlar in enumerate(plan.values()) for k in kodlar}
        self.assertLess(donem["CIS 1253"], donem["ISL1"])
        self.assertLess(donem["ISL1"], donem["ISL2"])

    def test_isler(self):
        adlar = [d["ad"] for d in self.yol["donemler"]]
        kimlikler = [i["id"] for i in self.yol["isler"]]
        self.assertEqual(len(kimlikler), len(set(kimlikler)))
        for i in self.yol["isler"]:
            with self.subTest(i=i["id"]):
                self.assertIn(i["donem"], adlar)
                self.assertTrue(i["ad"])
                if i.get("kaynak"):
                    self.assertTrue(i["kaynak"].startswith("https://"))


if __name__ == "__main__":
    unittest.main()
