"""Ders listesini denetler: katalogdaki bölüm ve minor kuralları tutuyor mu, ön koşullar yerinde mi?

Rotayı kullanıcı kurar, öneriyi rota.js dağıtır; onun testleri rota.test.js'te.
Çalıştırmak için portal klasöründe:
    python -m unittest testler.test_yol
"""

import json
import re
import unittest
from pathlib import Path

PORTAL = Path(__file__).resolve().parent.parent

# Bölümün adıyla istediği dersler (katalog 2026-27, Business Economics). FYE 1001'i üniversite istiyor.
BOLUM = {
    "ENGL 1013", "ENGL 1023", "COMM 1013", "MATH 1253", "BISC 1013", "BUSN 1103", "CIS 1253", "ECON 2013", "ECON 2023",
    "ACCT 2013", "ACCT 2023", "BLAW 2553", "QA 2333", "ENGL 3053", "BUSN 3201", "CIS 3103", "CIS 3483", "ECON 3123",
    "FINC 3183", "MGMT 3103", "MGMT 3333", "MKTG 3003", "BUSN 4953", "ECON 3503", "ECON 4083", "ECON 4373", "FYE 1001",
}
# Bölümün seçmeli bıraktığı dersler ve sayıları.
SECMELILER = {"ECON": 2, "MUHFIN": 1, "ULUS": 1, "ISL": 2, "HUM": 2, "FEN": 2, "SANAT": 1}
OBUR_GRUPLAR = {"baslangic", "minor", "serbest", "matematik", "ek"}
ALEKS = {"ALEKS 46", "ALEKS 61", "ALEKS 76"}


class DersListesi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.yol = json.loads((PORTAL / "ayar" / "yol.json").read_text(encoding="utf-8"))
        cls.dersler = cls.yol["dersler"]

    def gruptakiler(self, grup):
        return [kod for kod, ders in self.dersler.items() if ders["grup"] == grup]

    def kredi(self, kodlar):
        return sum(self.dersler[k]["kredi"] for k in kodlar)

    # ---------------------------------------------------------------- dönemler

    def test_ceyrekler_sirali_ve_eksiksiz(self):
        adlar = [d["ad"] for d in self.yol["donemler"]]
        self.assertEqual(adlar[:4], ["Okuldan önce", "Bahar 2027", "Yaz 2027", "Güz 2027"])
        self.assertEqual(adlar[-2:], ["Bahar 2031", "Yaz 2031"])
        self.assertEqual(len(adlar), len(set(adlar)))
        baslangiclar = [d["baslar"] for d in self.yol["donemler"]]
        self.assertEqual(baslangiclar, sorted(baslangiclar))
        self.assertEqual([d["ad"] for d in self.yol["donemler"] if not d["ders"]], ["Okuldan önce", "Yaz 2031"])

    def test_yaz_2027_zorunlu_obur_yazlar_istege_bagli(self):
        self.assertEqual([d["ad"] for d in self.yol["donemler"] if d.get("istege_bagli")], ["Yaz 2028", "Yaz 2029", "Yaz 2030", "Bahar 2031"])

    def test_ders_gunleri_ceyregin_icinde(self):
        ceyrekler = [d for d in self.yol["donemler"] if "ilk_ders" in d]
        self.assertEqual(len(ceyrekler), 14)          # okul takvimi 2030 yazına kadar yayımlanmış
        for d, sonraki in zip(ceyrekler, ceyrekler[1:] + [None]):
            with self.subTest(d["ad"]):
                self.assertTrue(d["baslar"] < d["ilk_ders"] < d["son_ders"])
                if sonraki:
                    self.assertLess(d["son_ders"], sonraki["baslar"])

    # ---------------------------------------------------------------- bölüm ve minor kuralları

    def test_her_dersin_grubu_belli(self):
        for kod, ders in self.dersler.items():
            with self.subTest(kod):
                self.assertIn(ders["grup"], {"bolum"} | set(SECMELILER) | OBUR_GRUPLAR)
                self.assertTrue(ders["ad"])
                self.assertIn(ders["kredi"], (1, 2, 3))

    def test_bolum_kurali(self):
        """Adıyla istenen dersler, seçmeliler, 3 kredi başlangıç matematiği ve 8 serbest kredi: 120. FYE bunun üstüne geliyor."""
        self.assertEqual(set(self.gruptakiler("bolum")), BOLUM)
        self.assertEqual({ad: s["kac"] for ad, s in self.yol["secmeliler"].items()}, SECMELILER)
        toplam = self.kredi(BOLUM - {"FYE 1001"}) + 3 * sum(SECMELILER.values()) + self.dersler["MATH 1023"]["kredi"] + 8
        self.assertEqual(toplam, self.yol["kurallar"]["mezuniyet_kredisi"])
        self.assertEqual(self.kredi(self.gruptakiler("serbest")), 8)

    def test_her_secmelinin_yeri_var(self):
        """Listede olmayan bir seçmeliyi de yazabilmen için her türde yeteri kadar boş yer olmalı."""
        for tur, kac in SECMELILER.items():
            with self.subTest(tur):
                bos = [k for k in self.gruptakiler(tur) if self.dersler[k].get("secmeli")]
                self.assertGreaterEqual(len(bos), kac)
        turler = list(self.yol["secmeliler"])        # fazladan alınan işletme dersi ISL'ye sayılır, o yüzden ISL onlardan sonra
        self.assertTrue(all(turler.index(t) < turler.index("ISL") for t, s in self.yol["secmeliler"].items() if s.get("isletme")))

    def test_minor_kurali(self):
        """24 kredi; 2413 ve 2423 zorunlu, 9 kredisi 3000 üstü, istatistik en çok 6."""
        onerilen = self.gruptakiler("minor")
        self.assertEqual(self.kredi(onerilen), self.yol["kurallar"]["minor_kredisi"])
        self.assertEqual(onerilen[:2], ["MATH 2413", "MATH 2423"])
        self.assertGreaterEqual(self.kredi([k for k in onerilen if int(k.split()[1]) > 3000]), self.yol["kurallar"]["minor_ust_duzey"])
        self.assertLessEqual(self.kredi([k for k in onerilen if k.startswith("STAT")]), 6)
        for kod, ders in self.dersler.items():
            if ders.get("minor_sayilir"):
                self.assertGreater(int(kod.split()[1]), 2423, kod)

    def test_ust_duzey_dersler_60_kredi_istiyor(self):
        for kod, ders in self.dersler.items():
            if not ders.get("secmeli") and kod.split()[1].startswith("4"):
                self.assertEqual(ders.get("en_az_kredi"), 60, kod)

    # ---------------------------------------------------------------- ön koşullar

    def test_on_kosullar_tanimli_ve_daha_yukarida(self):
        """Liste öneri sırası olduğu için her dersin ön koşulu ondan önce gelmeli."""
        sira = {kod: i for i, kod in enumerate(self.dersler)}
        for kod, ders in self.dersler.items():
            for secenekler in ders.get("onkosul", []) + ders.get("birlikte", []):
                with self.subTest(kod, secenekler=secenekler):
                    self.assertTrue(all(k in self.dersler or k in ALEKS for k in secenekler))
                    self.assertTrue(any(k in ALEKS or sira[k] < sira[kod] for k in secenekler))

    def test_aleks_basamaklari(self):
        basamaklar = {b["id"]: b for b in self.yol["yerlestirme"]}
        self.assertEqual(list(basamaklar), ["76", "61", "46", "0"])
        self.assertEqual({k: b["kredi"] for k, b in basamaklar.items()}, {"76": 3, "61": 3, "46": 0, "0": 0})
        for b in basamaklar.values():
            self.assertTrue(set(b["sayilan"]) <= ALEKS | {"MATH 1013"})
        self.assertIn("ALEKS 76", self.dersler["MATH 2413"]["onkosul"][0])
        self.assertNotIn("ALEKS 76", basamaklar["61"]["sayilan"])

    # ---------------------------------------------------------------- konular ve yapılacaklar

    def test_konularin_dersleri_tanimli(self):
        for konu in self.yol["konular"].values():
            self.assertTrue(konu["ad"])
            for kod in konu["dersler"]:
                self.assertIn(kod, self.dersler)

    def test_programlama_dersleri_isletme_secmelisi_sayiliyor(self):
        self.assertEqual(self.yol["programlama"], ["CIS 3153", "CIS 3233"])
        self.assertEqual({self.dersler[kod]["grup"] for kod in self.yol["programlama"]}, {"ISL"})

    def test_isler(self):
        adlar = [d["ad"] for d in self.yol["donemler"]]
        isler = {i["id"]: i for i in self.yol["isler"]}
        self.assertEqual(len(isler), len(self.yol["isler"]))
        for i in self.yol["isler"]:
            with self.subTest(i=i["id"]):
                self.assertIn(i["donem"], adlar)
                self.assertTrue(i["ad"])
                if i.get("kaynak"):
                    self.assertTrue(i["kaynak"].startswith("https://"))
        self.assertTrue(isler["danisman-gunu"]["ad"].startswith("8 Mart 2027"))
        self.assertEqual(isler["aleks-okul"]["donem"], "Bahar 2027")
        aylar = {"Mart": 3, "Haziran": 6}
        for i in self.yol["isler"]:             # "gun" alanı adın başındaki tarihle aynı olmalı
            bulunan = re.match(r"(\d+) (\w+) (\d{4}):", i["ad"])
            yazan = f"{bulunan[3]}-{aylar[bulunan[2]]:02}-{int(bulunan[1]):02}" if bulunan else None
            self.assertEqual(i.get("gun"), yazan, i["id"])


if __name__ == "__main__":
    unittest.main()
