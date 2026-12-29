"""Elle hazırlanan dosyaları denetler: program dosyaları, elle.csv ve logolar.

Çalıştırmak için portal klasöründe:
    python -m unittest discover -s testler
"""

import functools
import json
import re
import sys
import unittest
from pathlib import Path

PORTAL = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PORTAL))

import guncelle  # noqa: E402

ALANLAR = {"is_analitigi", "finans", "veri_bilimi", "istatistik", "ekonomi", "isletme"}
ULKELER = {"ABD", "İngiltere", "İrlanda", "Kanada", "Avrupa"}
TARIH = re.compile(r"\d{4}-\d{2}-\d{2}")
SINIF = {"kaynaklar", "bakildi", "yil", "basvuru", "kabul", "kisi", "ortalama", "tur", "aralik", "gre", "gre_tur",
         "gre_aralik", "deneyim_ay", "bolumler", "not"}


def programlari_oku():
    dosyalar = sorted((PORTAL / "ayar" / "programlar").glob("*.json"))
    return {d.stem: json.loads(d.read_text(encoding="utf-8")) for d in dosyalar}


def her_program(denetim):
    """Denetimi her programda ayrı ayrı çalıştırır. Kalan olursa hangi program olduğu yazar."""
    @functools.wraps(denetim)
    def hepsi(self):
        for kimlik, program in self.programlar.items():
            with self.subTest(program=kimlik):
                denetim(self, kimlik, program)
    return hepsi


class ProgramDosyalari(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.programlar = programlari_oku()
        cls.yol = json.loads((PORTAL / "ayar" / "yol.json").read_text(encoding="utf-8"))
        cls.elle = guncelle.elle_oku(PORTAL / "elle.csv")
        cls.izin = json.loads((PORTAL / "ayar" / "izin.json").read_text(encoding="utf-8"))
        cls.bilgiler = json.loads((PORTAL / "veri" / "bilgiler.json").read_text(encoding="utf-8"))

    def deger(self, kimlik, bilgi):
        """Bir bilginin elle girilen, yoksa otomatik okunan değeri."""
        satir = self.elle.get((kimlik, bilgi)) or self.bilgiler["programlar"].get(kimlik, {}).get(bilgi)
        return satir["deger"] if satir else None

    def test_uc_liste_de_dolu(self):
        self.assertEqual({p["liste"] for p in self.programlar.values()}, {"hedef", "garanti", "diger"})

    @her_program
    def test_kimlik_dosya_adiyla_ayni(self, kimlik, program):
        self.assertEqual(program["kimlik"], kimlik)

    @her_program
    def test_temel_bilgiler(self, kimlik, program):
        self.assertTrue(program["okul"])
        self.assertTrue(program["program"])
        self.assertIn(program["alan"], ALANLAR)
        self.assertIn(program["ulke"], ULKELER)
        self.assertIn(program["stem"], (True, False, None))
        self.assertTrue(program["sayfa"].startswith("https://"))

    @her_program
    def test_guz_baslangici_kaynakli(self, kimlik, program):
        guz = program.get("guz_baslangici")
        if guz is None:
            return
        self.assertNotIn("baslangic", program)          # yazın da başlıyorsa yalnızca "baslangic" yazılır
        self.assertEqual(set(guz), {"yazi", "not", "kaynak", "bakildi"})
        self.assertTrue(guz["yazi"])
        self.assertTrue(guz["kaynak"].startswith("https://"))
        self.assertRegex(guz["bakildi"], TARIH)

    @her_program
    def test_yaz_baslangici_kaynakli(self, kimlik, program):
        """Yazın bölümüne yalnızca başlangıcını okulun yazdığı programlar girer."""
        if "baslangic" not in program:
            return
        baslangic = program["baslangic"]
        self.assertEqual(set(baslangic), {"ay", "yazi", "not", "kaynak", "bakildi"})
        self.assertIn(baslangic["ay"], (5, 6, 7, None))
        self.assertTrue(baslangic["yazi"])
        self.assertTrue(baslangic["kaynak"].startswith("https://"))
        self.assertRegex(baslangic["bakildi"], TARIH)

    @her_program
    def test_sartlarin_kaynagi_ve_tarihi_var(self, kimlik, program):
        self.assertTrue(program["sartlar"]["kaynak"].startswith("https://"))
        self.assertRegex(program["sartlar"]["bakildi"], TARIH)

    @her_program
    def test_ders_konulari_yol_haritasinda_var(self, kimlik, program):
        for ders in program["sartlar"]["dersler"]:
            self.assertIn(ders["konu"], self.yol["konular"])
            self.assertIsInstance(ders["zorunlu"], bool)

    @her_program
    def test_deneyim_bilgisi_tutarli(self, kimlik, program):
        """Staj sayısı ya da deneyim önerisi varsa okulun ne dediği de yazmalı."""
        sartlar = program["sartlar"]
        self.assertIn(sartlar["staj"], (None, 1, 2))
        self.assertIsInstance(sartlar["deneyim_onerilen"], bool)
        if sartlar["staj"] or sartlar["deneyim_onerilen"]:
            self.assertTrue(sartlar["is_deneyimi"])

    @her_program
    def test_not_ve_sinav_sinirlari(self, kimlik, program):
        """en_az yalnızca okulun kabul için istediği sınırdır; sınıfın ortalaması "sinif" altında durur."""
        ortalama, sinav = program["sartlar"]["ortalama"], program["sartlar"]["sinav"]
        self.assertEqual(set(ortalama), {"en_az", "not", "kaynak"})
        self.assertEqual(set(sinav), {"durum", "tur", "en_az", "not"})
        if ortalama["en_az"] is not None:
            self.assertTrue(2.5 <= ortalama["en_az"] <= 4)
        if ortalama["kaynak"]:
            self.assertTrue(ortalama["kaynak"].startswith("https://"))
        if sinav["en_az"] is not None:
            self.assertTrue(130 <= sinav["en_az"] <= 170)
        self.assertIn(sinav["durum"], {"zorunlu", "istege_bagli", "kosullu", "yok", None})

    @her_program
    def test_sinif_bilgisi_kaynakli(self, kimlik, program):
        """Kimler alınıyor: her sınıf bilgisinin kaynağı, yılı ve bakıldığı gün var."""
        if "sinif" not in program:
            return
        sinif = program["sinif"]
        self.assertLessEqual(set(sinif), SINIF)
        self.assertTrue(sinif["kaynaklar"])
        for kaynak in sinif["kaynaklar"]:
            self.assertTrue(kaynak.startswith("https://"))
        self.assertRegex(sinif["bakildi"], TARIH)
        self.assertTrue(sinif["yil"])
        self.assertTrue(set(sinif) - {"kaynaklar", "bakildi", "yil"}, "hiç bilgi yok")

    @her_program
    def test_sinif_sayilari_akla_yatkin(self, kimlik, program):
        sinif = program.get("sinif", {})
        for sayi, tur, aralik, (alt, ust) in (("ortalama", "tur", "aralik", (2.5, 4)), ("gre", "gre_tur", "gre_aralik", (130, 170))):
            self.assertEqual(sayi in sinif, tur in sinif)
            if sayi in sinif:
                self.assertTrue(alt <= sinif[sayi] <= ust)
                self.assertIn(sinif[tur], {"ortalama", "ortanca"})
            if aralik in sinif:
                en_dusuk, en_yuksek = sinif[aralik]
                self.assertTrue(alt <= en_dusuk <= sinif.get(sayi, en_yuksek) <= en_yuksek <= ust)
        sirali = [sinif[a] for a in ("basvuru", "kabul", "kisi") if a in sinif]
        self.assertEqual(sirali, sorted(sirali, reverse=True), "başvuru, kabul, sınıf sırasıyla azalır")
        if "deneyim_ay" in sinif:
            self.assertTrue(0 <= sinif["deneyim_ay"] <= 72)

    @her_program
    def test_sinifin_bolumleri(self, kimlik, program):
        """Okulun verdiği yüzdeler, çoktan aza. "yakin": grubun tamamı ekonomi ya da işletme alanından."""
        yakin_alan = re.compile(r"ekonomi|işletme|yönetim|finans|muhasebe|pazarlama|ticaret|iş analitiği", re.I)
        bolumler = program.get("sinif", {}).get("bolumler", [])
        yuzdeler = [x["yuzde"] for x in bolumler]
        self.assertEqual(yuzdeler, sorted(yuzdeler, reverse=True))
        self.assertLessEqual(sum(yuzdeler), 102)          # yuvarlama yüzünden 100'ü biraz aşabiliyor
        self.assertEqual(len({x["ad"] for x in bolumler}), len(bolumler))
        for bolum in bolumler:
            self.assertLessEqual(set(bolum), {"ad", "yuzde", "yakin"})
            hepsi_yakin = all(yakin_alan.search(ad) for ad in re.split(r", | ve ", bolum["ad"]))
            self.assertEqual(bolum.get("yakin", False), hepsi_yakin, bolum["ad"])

    @her_program
    def test_okuma_tarifleri_kisa(self, kimlik, program):
        """Okul metni kopyalanmaz: tarifteki söz en çok 8 sözcük."""
        for tarif in program.get("oku", {}).values():
            self.assertTrue(tarif["sayfa"].startswith("https://"))
            soz = tarif.get("yakin") or tarif.get("cumle") or ""
            self.assertLessEqual(len(soz.split()), 8)
            self.assertFalse(tarif["sayfa"].lower().endswith(".pdf"), "PDF otomatik okunamıyor")

    @her_program
    def test_garanti_programlarda_destek_dolu(self, kimlik, program):
        if program["liste"] != "garanti":
            self.assertNotIn("destek", program)
            return
        destek = program["destek"]
        self.assertIn(destek["etiket"], {"yazili", "cogu", "sinirli"})
        self.assertIn(destek["uluslararasi"], {"acik", "sor"})
        self.assertTrue(destek["kapsam"])
        self.assertTrue(destek["kaynak"].startswith("https://"))

    @her_program
    def test_hedef_programlarin_sirasi_var(self, kimlik, program):
        """Hepsi listeye ilk 50'deyken girdi. Sonradan çıkan, gerçek sırasıyla listede kalır; site durmaz."""
        if program["liste"] == "hedef":
            self.assertTrue(1 <= int(self.deger(kimlik, "prestij")) <= 200)
            self.assertTrue(program["siralama"])

    @her_program
    def test_calisma_izni_kurali_var(self, kimlik, program):
        self.assertTrue(program["izin"])
        self.assertLessEqual(set(program["izin"]), set(self.izin["ulkeler"]))

    def test_calisma_izinleri_kaynakli(self):
        for ad, ulke in self.izin["ulkeler"].items():
            with self.subTest(ulke=ad):
                self.assertTrue(ulke["ozet"])
                self.assertTrue(ulke["kaynak"].startswith("https://"))
                for teklif in ulke.get("teklifler", []):
                    self.assertTrue(teklif["kaynak"].startswith("https://"))

    def test_stajlar_tam_ve_kaynakli(self):
        stajlar = json.loads((PORTAL / "ayar" / "stajlar.json").read_text(encoding="utf-8"))
        kimlikler = [s["kimlik"] for s in stajlar["liste"]]
        self.assertEqual(len(kimlikler), len(set(kimlikler)))
        self.assertTrue(stajlar["cpt"]["kurallar"])
        self.assertTrue(stajlar["cpt"]["kaynaklar"])
        for staj in stajlar["liste"]:
            with self.subTest(staj=staj["kimlik"]):
                self.assertRegex(staj["kimlik"], r"^[a-z0-9-]{1,60}$")
                self.assertIn(staj["alan"], ("veri", "finans", "danismanlik", "yazilim", "arastirma", "diger"))
                self.assertIn(staj["uluslararasi"], ("acik", "sor"))
                self.assertTrue(staj["siniflar"])
                self.assertLessEqual(set(staj["siniflar"]), {1, 2, 3, 4})
                self.assertLessEqual(set(staj["aylar"]), set(range(1, 13)))
                for alan in ("kurum", "ad", "kimler", "yer", "basvuru", "uluslararasi_not"):
                    self.assertTrue(staj[alan], alan)
        for staj in stajlar["liste"] + stajlar["kapali"]:
            self.assertTrue(staj["kaynak"].startswith("https://"))
            self.assertRegex(staj["bakildi"], r"^\d{4}-\d{2}-\d{2}$")

    def test_ulke_karsilastirmasi_tam_ve_kaynakli(self):
        olcutler = set(self.izin["karsilastirma"]["olcutler"])
        for ad, ulke in self.izin["ulkeler"].items():
            if "kalma" not in ulke:            # yalnızca mezuniyet izni yazılmış, karşılaştırması yapılmamış
                continue
            with self.subTest(ulke=ad):
                kalma = ulke["kalma"]
                self.assertEqual(set(kalma["kolaylik"]), olcutler)
                self.assertLessEqual(set(kalma["kolaylik"].values()), {True, False, None})
                self.assertGreater(kalma["oecd"], 0)
                for alan in ("vize", "oturum", "vatandaslik"):
                    self.assertTrue(kalma[alan], alan)
                for alan in ("vize", "oturum", "vatandaslik", "mezun_maasi", "turkiye"):
                    if kalma[alan]:
                        self.assertTrue(kalma[alan]["yazi"])
                        self.assertTrue(kalma[alan]["kaynak"].startswith("https://"))
                if kalma["mezun_ay"] < 18:
                    self.assertFalse(kalma["kolaylik"]["calisma"])

    @her_program
    def test_logo_dosyasi_var(self, kimlik, program):
        self.assertTrue(program["logo"], "her programın logosu olmalı")
        self.assertTrue((PORTAL / "logolar" / program["logo"]).is_file(), program["logo"])


class ElleTablosu(unittest.TestCase):
    def test_her_satir_bir_programa_ait(self):
        programlar = programlari_oku()
        for (program, bilgi), satir in guncelle.elle_oku(PORTAL / "elle.csv").items():
            with self.subTest(program=program, bilgi=bilgi):
                self.assertIn(program, programlar)
                self.assertTrue(satir["kaynak"].startswith("https://"))
                self.assertTrue(satir["yil"])


class Yayin(unittest.TestCase):
    def test_sayfanin_istedigi_her_dosya_yayina_gidiyor(self):
        """Yeni bir dosya haftalık işe eklenmezse site yayında boş açılır."""
        sayfa = (PORTAL / "index.html").read_text(encoding="utf-8")
        telefon = json.loads((PORTAL / "manifest.webmanifest").read_text(encoding="utf-8"))
        gereken = {"index.html", "manifest.webmanifest", "logolar"} | {s["src"] for s in telefon["icons"]}
        gereken |= set(re.findall(r'(?:src|href)="([^"#:]+)"', sayfa))
        haftalik = (PORTAL / ".github" / "workflows" / "haftalik.yml").read_text(encoding="utf-8")
        kopyalanan = {ad for satir in re.findall(r"^\s+cp (.+)$", haftalik, re.M) for ad in satir.split()}
        self.assertGreater(len(gereken), 8)
        for dosya in sorted(gereken):
            with self.subTest(dosya=dosya):
                self.assertTrue((PORTAL / dosya).exists())
                self.assertTrue({dosya, dosya.split("/")[0]} & kopyalanan)


class Gizlilik(unittest.TestCase):
    """Siteye giden klasörde kişiye ya da bilgisayara ait bir şey olmamalı."""

    def test_eposta_ve_bilgisayar_yolu_yok(self):
        yasak = re.compile(r"/Users/|[\w.+-]+@(?:gmail|icloud|hotmail|outlook|yahoo)\.", re.I)
        for dosya in PORTAL.rglob("*"):
            if dosya.suffix in {".py", ".js", ".json", ".csv", ".html", ".css", ".yml", ".md", ".txt"}:
                if dosya == Path(__file__).resolve() or "__pycache__" in dosya.parts:
                    continue
                with self.subTest(dosya=dosya.name):
                    self.assertIsNone(yasak.search(dosya.read_text(encoding="utf-8")))


if __name__ == "__main__":
    unittest.main()
