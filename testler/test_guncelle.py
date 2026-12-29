"""guncelle.py testleri: sayfa okuma, şüpheli değer kuralları, birleştirme.

İnternete çıkmaz; bütün sayfalar burada elle yazılmış örneklerdir.
"""

import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

PORTAL = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PORTAL))

import guncelle  # noqa: E402

BUGUN = date(2026, 12, 27)


def ucret_tarifi(yakin, yon="sonra", en_az=20000, en_cok=150000, **fazla):
    return {"sayfa": "https://ornek.edu", "yakin": yakin, "yon": yon,
            "en_az": en_az, "en_cok": en_cok, "para": "USD", **fazla}


def tarih_tarifi(yakin, yon="sonra"):
    return {"sayfa": "https://ornek.edu", "yakin": yakin, "yon": yon}


class DuzMetin(unittest.TestCase):
    def test_kod_ve_bosluklar_atilir(self):
        html = "<p>Program   cost</p><script>var x = 5;</script><style>p{}</style><b>$10</b>"
        self.assertEqual(guncelle.duz_metin(html), "Program cost $10")


class ParaOku(unittest.TestCase):
    def test_maas_ucret_sayilmaz(self):
        """UCLA sayfasında maaş 117.000 $, ücret 93.214 $."""
        metin = "Average base salary $117,000 for the class. Total program fees $93,214 for 2026."
        self.assertEqual(guncelle.para_oku(metin, ucret_tarifi("Total program fees")), "93214 USD")

    def test_eyalet_disi_ucret_alinir(self):
        """Washington sayfasında iki ücret yan yana."""
        metin = "Tuition is $49,763 for Washington residents and $62,955 for non-residents."
        tarif = ucret_tarifi("for non-residents", yon="once")
        self.assertEqual(guncelle.para_oku(metin, tarif), "62955 USD")

    def test_farkli_yazimlar(self):
        ornekler = {
            "Tuition fees 29.900 €": "29900 EUR",
            "Tuition fees 29 900 €": "29900 EUR",
            "Tuition fees 29\u202f900 €": "29900 EUR",
            "Tuition fees £51,000": "51000 GBP",
            "Tuition fees $62,955.00": "62955 USD",
            "Tuition fees CHF 10'673": "10673 CHF",
            "Tuition fees €24600": "24600 EUR",
        }
        for metin, beklenen in ornekler.items():
            with self.subTest(metin=metin):
                tarif = ucret_tarifi("Tuition fees", en_az=5000) | {"para": beklenen.split()[1]}
                self.assertEqual(guncelle.para_oku(metin, tarif), beklenen)

    def test_aralik_disi_sayi_alinmaz(self):
        self.assertIsNone(guncelle.para_oku("Tuition fees $500", ucret_tarifi("Tuition fees")))
        self.assertIsNone(guncelle.para_oku("Tuition fees $900,000", ucret_tarifi("Tuition fees")))

    def test_soz_yoksa_ya_da_iki_farkli_sayi_varsa_okunmaz(self):
        self.assertIsNone(guncelle.para_oku("Costs $50,000", ucret_tarifi("Tuition fees")))
        metin = "Tuition fees $50,000 in one place. Tuition fees $60,000 in another."
        self.assertIsNone(guncelle.para_oku(metin, ucret_tarifi("Tuition fees")))

    def test_uzaktaki_sayi_alinmaz(self):
        metin = "Tuition fees are listed below. " + "word " * 80 + "$50,000"
        self.assertIsNone(guncelle.para_oku(metin, ucret_tarifi("Tuition fees")))

    def test_yillik_ucret_carpilir(self):
        metin = "Annual tuition $38,650 per year"
        tarif = ucret_tarifi("Annual tuition", carpan=2, ek=100)
        self.assertEqual(guncelle.para_oku(metin, tarif), "77400 USD")


class TarihOku(unittest.TestCase):
    def test_iki_yazim_ayni_tarih(self):
        for yazi in ("January 5, 2027", "5 January 2027", "Jan. 5, 2027", "5th January 2027", "January 5th, 2027"):
            with self.subTest(yazi=yazi):
                metin = f"Final deadline: {yazi} at noon"
                self.assertEqual(guncelle.tarih_oku(metin, tarih_tarifi("Final deadline"), BUGUN), "2027-01-05")

    def test_yil_yazmiyorsa_en_yakin_gelecek(self):
        tarif = tarih_tarifi("Priority deadline")
        self.assertEqual(guncelle.tarih_oku("Priority deadline January 15", tarif, BUGUN), "2027-01-15")
        # Yeni geçmiş tarih hâlâ bu yılınki sayılır, üç ay sonra gelecek yıla atlar.
        self.assertEqual(guncelle.tarih_oku("Priority deadline January 15", tarif, date(2027, 2, 1)), "2027-01-15")
        self.assertEqual(guncelle.tarih_oku("Priority deadline January 15", tarif, date(2027, 6, 1)), "2028-01-15")

    def test_olmayan_ya_da_cok_uzak_tarih_alinmaz(self):
        tarif = tarih_tarifi("Deadline")
        self.assertIsNone(guncelle.tarih_oku("Deadline February 30, 2027", tarif, BUGUN))
        self.assertIsNone(guncelle.tarih_oku("Deadline January 5, 2019", tarif, BUGUN))
        self.assertIsNone(guncelle.tarih_oku("Deadline soon", tarif, BUGUN))


class CumleVar(unittest.TestCase):
    def test_bosluk_buyukluk_ve_tirnak_onemsiz(self):
        tarif = {"sayfa": "https://ornek.edu", "cumle": "students don't pay tuition"}
        self.assertTrue(guncelle.cumle_var("All Students  don’t pay\ntuition here", tarif))
        self.assertFalse(guncelle.cumle_var("Students pay tuition", tarif))


class KabulEt(unittest.TestCase):
    def test_buyuk_ucret_degisimi_kabul_edilmez(self):
        self.assertEqual(guncelle.kabul_et("ucret", "60000 USD", "61000 USD"), ("61000 USD", "tamam"))
        self.assertEqual(guncelle.kabul_et("ucret", "60000 USD", "75000 USD"), ("60000 USD", "kontrol"))
        self.assertEqual(guncelle.kabul_et("ucret", "60000 USD", "40000 USD"), ("60000 USD", "kontrol"))

    def test_para_birimi_degisirse_kabul_edilmez(self):
        self.assertEqual(guncelle.kabul_et("ucret", "60000 USD", "60000 EUR"), ("60000 USD", "kontrol"))

    def test_son_tarih_geriye_gitmez(self):
        self.assertEqual(guncelle.kabul_et("son_tarih", "2027-01-05", "2028-01-05"), ("2028-01-05", "tamam"))
        self.assertEqual(guncelle.kabul_et("son_tarih", "2027-01-05", "2026-12-01"), ("2027-01-05", "kontrol"))

    def test_okunamayan_deger_eskisini_silmez(self):
        self.assertEqual(guncelle.kabul_et("ucret", "60000 USD", None), ("60000 USD", "kontrol"))

    def test_ilk_deger_alinir(self):
        self.assertEqual(guncelle.kabul_et("ucret", None, "60000 USD"), ("60000 USD", "tamam"))


class ElleOku(unittest.TestCase):
    def yaz(self, icerik):
        dosya = Path(tempfile.mkdtemp()) / "elle.csv"
        dosya.write_text(icerik, encoding="utf-8")
        return dosya

    def test_dogru_satir(self):
        dosya = self.yaz("program,bilgi,değer,yıl,kaynak\nmit,ucret,96884 USD,2026-27,https://mit.edu\n")
        self.assertEqual(guncelle.elle_oku(dosya),
                         {("mit", "ucret"): {"deger": "96884 USD", "yil": "2026-27", "kaynak": "https://mit.edu"}})

    def test_excel_ile_kaydedilen_dosya(self):
        """Excel dosyanın başına görünmez bir işaret koyar, bazen noktalı virgül kullanır."""
        dosya = self.yaz("\ufeffprogram;bilgi;değer;yıl;kaynak\nmit;prestij;1;2027;https://qs.com\n")
        self.assertIn(("mit", "prestij"), guncelle.elle_oku(dosya))

    def test_bozuk_satir_numarasiyla_soylenir(self):
        bozuklar = {
            "eksik sütun": "mit,ucret,96884 USD,2026",
            "bilinmeyen bilgi": "mit,ücret,96884 USD,2026,https://mit.edu",
            "biçimi yanlış ücret": "mit,ucret,96.884 $,2026,https://mit.edu",
            "biçimi yanlış tarih": "mit,son_tarih,5 Ocak 2027,2027,https://mit.edu",
            "biçimi yanlış oran": "mit,ise_girme,yüzde 98,2026,https://mit.edu",
            "kaynak yok": "mit,ucret,96884 USD,2026,",
        }
        for ad, satir in bozuklar.items():
            with self.subTest(ad=ad):
                dosya = self.yaz(f"program,bilgi,değer,yıl,kaynak\nmit,prestij,1,2027,https://qs.com\n{satir}\n")
                with self.assertRaisesRegex(ValueError, "3. satır"):
                    guncelle.elle_oku(dosya)

    def test_ayni_bilgi_iki_kez_yazilamaz(self):
        satir = "mit,prestij,1,2027,https://qs.com\n"
        with self.assertRaisesRegex(ValueError, "iki kez"):
            guncelle.elle_oku(self.yaz("program,bilgi,değer,yıl,kaynak\n" + satir + satir))


def ornek_program(kimlik="mit", **fazla):
    return {"kimlik": kimlik, "okul": "MIT", "liste": "hedef",
            "oku": {"ucret": ucret_tarifi("Tuition fees")}, **fazla}


class Birlestir(unittest.TestCase):
    def eski(self, deger="60000 USD", bakildi="2026-12-20"):
        return {"programlar": {"mit": {"ucret": {
            "deger": deger, "yil": "2026-27", "kaynak": "https://ornek.edu", "bakildi": bakildi, "durum": "tamam"}}}}

    def test_okunan_deger_yazilir_ve_degisiklik_kaydedilir(self):
        yeni, degisen = guncelle.birlestir({"mit": ornek_program()}, self.eski(), {("mit", "ucret"): "61000 USD"}, {}, BUGUN)
        satir = yeni["programlar"]["mit"]["ucret"]
        self.assertEqual((satir["deger"], satir["durum"], satir["bakildi"]), ("61000 USD", "tamam", "2026-12-27"))
        self.assertEqual([(d["program"], d["eski"], d["yeni"]) for d in degisen], [("mit", "60000 USD", "61000 USD")])

    def test_tarifteki_not_satira_yazilir(self):
        tarif = ucret_tarifi("Tuition fees") | {"not": "eyalet dışı"}
        yeni, _ = guncelle.birlestir({"mit": ornek_program(oku={"ucret": tarif})}, self.eski(),
                                     {("mit", "ucret"): "61000 USD"}, {}, BUGUN)
        self.assertEqual(yeni["programlar"]["mit"]["ucret"]["not"], "eyalet dışı")
        # Not tarifte yoksa eskisi de kalmaz.
        yeni, _ = guncelle.birlestir({"mit": ornek_program()}, yeni, {("mit", "ucret"): "61000 USD"}, {}, BUGUN)
        self.assertNotIn("not", yeni["programlar"]["mit"]["ucret"])

    def test_ilk_okunamayista_beklenir_ikincisinde_uyarilir(self):
        """Okulun sitesi arada bir başka sayfa veriyor. Tek seferlik aksama "kontrol et" yazdırmasın."""
        def oku(eski, okunan, gun):
            yeni, degisen = guncelle.birlestir({"mit": ornek_program()}, eski, {("mit", "ucret"): okunan}, {}, gun)
            self.assertEqual(degisen, [])
            return yeni, yeni["programlar"]["mit"]["ucret"]

        ilk, satir = oku(self.eski(), None, BUGUN)
        self.assertEqual((satir["deger"], satir["durum"], satir["bakildi"], satir["okunamadi"]), ("60000 USD", "tamam", "2026-12-20", "2026-12-27"))
        self.assertNotIn("neden", satir)
        ikinci, satir = oku(ilk, None, date(2027, 1, 4))
        self.assertEqual((satir["deger"], satir["durum"], satir["bakildi"], satir["neden"]), ("60000 USD", "kontrol", "2026-12-20", "Sayfada bulunamadı"))
        _, satir = oku(ikinci, None, date(2027, 1, 11))
        self.assertEqual(satir["durum"], "kontrol")
        # Yeniden okununca uyarı da bekleme de silinir; sonraki aksama yine ilk sayılır.
        for onceki in (ilk, ikinci):
            duzelen, satir = oku(onceki, "60000 USD", date(2027, 1, 11))
            self.assertEqual((satir["durum"], satir["bakildi"]), ("tamam", "2027-01-11"))
            self.assertFalse({"neden", "okunamadi"} & set(satir))
            self.assertEqual(oku(duzelen, None, date(2027, 1, 18))[1]["durum"], "tamam")

    def test_supheli_deger_beklemeden_uyarilir(self):
        yeni, _ = guncelle.birlestir({"mit": ornek_program()}, self.eski(), {("mit", "ucret"): "90000 USD"}, {}, BUGUN)
        satir = yeni["programlar"]["mit"]["ucret"]
        self.assertEqual((satir["deger"], satir["durum"], satir["neden"]), ("60000 USD", "kontrol", "Sayfada 90000 USD yazıyor, eskisinden çok farklı"))

    def test_elle_girilen_deger_kazanir(self):
        elle = {("mit", "ucret"): {"deger": "70000 USD", "yil": "2027-28", "kaynak": "https://mit.edu"}}
        yeni, _ = guncelle.birlestir({"mit": ornek_program()}, self.eski(), {("mit", "ucret"): "61000 USD"}, elle, BUGUN)
        satir = yeni["programlar"]["mit"]["ucret"]
        self.assertEqual((satir["deger"], satir["elle"], satir["bakildi"]), ("70000 USD", True, "2026-12-27"))

    def test_elle_girilenin_ilk_goruldugu_gun_korunur(self):
        elle = {("mit", "ucret"): {"deger": "70000 USD", "yil": "2027-28", "kaynak": "https://mit.edu"}}
        ilk, _ = guncelle.birlestir({"mit": ornek_program()}, self.eski(), {}, elle, date(2026, 12, 27))
        sonra, _ = guncelle.birlestir({"mit": ornek_program()}, ilk, {}, elle, date(2027, 3, 1))
        self.assertEqual(sonra["programlar"]["mit"]["ucret"]["bakildi"], "2026-12-27")
        eskimis, _ = guncelle.birlestir({"mit": ornek_program()}, sonra, {}, elle, date(2028, 3, 1))
        self.assertEqual(eskimis["programlar"]["mit"]["ucret"]["durum"], "eski")

    def test_elle_satiri_silinince_otomatik_okuma_geri_gelir(self):
        elle = {("mit", "ucret"): {"deger": "70000 USD", "yil": "2027-28", "kaynak": "https://mit.edu"}}
        ilk, _ = guncelle.birlestir({"mit": ornek_program()}, self.eski(), {}, elle, BUGUN)
        sonra, _ = guncelle.birlestir({"mit": ornek_program()}, ilk, {("mit", "ucret"): "71000 USD"}, {}, BUGUN)
        satir = sonra["programlar"]["mit"]["ucret"]
        self.assertEqual((satir["deger"], satir.get("elle", False)), ("71000 USD", False))

    def test_sayfadan_kalkan_cumle_haber_verilir(self):
        program = ornek_program(oku={"destek": {"sayfa": "https://ornek.edu", "cumle": "all students are funded"}})
        eski = {"programlar": {"mit": {}}}
        yeni, _ = guncelle.birlestir({"mit": program}, eski, {("mit", "destek"): False}, {}, BUGUN)
        self.assertEqual(yeni["programlar"]["mit"]["destek"]["durum"], "kontrol")
        yeni, _ = guncelle.birlestir({"mit": program}, yeni, {("mit", "destek"): True}, {}, BUGUN)
        self.assertEqual(yeni["programlar"]["mit"]["destek"]["durum"], "tamam")

    def test_otomatik_bakilamayan_sinif_profili_eskiyince_soylenir(self):
        sinif = {"kaynaklar": ["https://ornek.edu/profil.pdf"], "bakildi": "2026-12-27", "yil": "2026 girişi", "ortalama": 3.8}
        program = ornek_program(oku={}, sinif=sinif)
        yeni, degisen = guncelle.birlestir({"mit": program}, {"programlar": {}}, {}, {}, BUGUN)
        self.assertEqual(yeni["programlar"]["mit"]["sinif"], {
            "kaynak": "https://ornek.edu/profil.pdf", "yil": "2026 girişi", "bakildi": "2026-12-27", "durum": "tamam"})
        self.assertEqual(degisen, [])
        sonra, _ = guncelle.birlestir({"mit": program}, yeni, {}, {}, date(2028, 2, 1))
        self.assertEqual(sonra["programlar"]["mit"]["sinif"]["durum"], "eski")
        tazelenen = ornek_program(oku={}, sinif=sinif | {"bakildi": "2028-01-31", "yil": "2027 girişi"})
        sonra, _ = guncelle.birlestir({"mit": tazelenen}, sonra, {}, {}, date(2028, 2, 1))
        self.assertEqual((sonra["programlar"]["mit"]["sinif"]["durum"], sonra["programlar"]["mit"]["sinif"]["yil"]), ("tamam", "2027 girişi"))

    def test_sinif_profili_degisen_okul_kontrol_ister(self):
        sinif = {"kaynaklar": ["https://ornek.edu/profil"], "bakildi": "2026-12-27", "yil": "2026 girişi", "ortalama": 3.8}
        program = ornek_program(oku={"sinif": {"sayfa": "https://ornek.edu/profil", "cumle": "3.8 average GPA"}}, sinif=sinif)
        yeni, _ = guncelle.birlestir({"mit": program}, {"programlar": {}}, {("mit", "sinif"): True}, {}, BUGUN)
        self.assertEqual(yeni["programlar"]["mit"]["sinif"]["durum"], "tamam")
        yeni, _ = guncelle.birlestir({"mit": program}, yeni, {("mit", "sinif"): False}, {}, date(2027, 9, 6))
        self.assertEqual(yeni["programlar"]["mit"]["sinif"]["durum"], "tamam")
        yeni, _ = guncelle.birlestir({"mit": program}, yeni, {("mit", "sinif"): False}, {}, date(2027, 9, 13))
        self.assertEqual((yeni["programlar"]["mit"]["sinif"]["durum"], yeni["programlar"]["mit"]["sinif"]["bakildi"]), ("kontrol", "2026-12-27"))


class PortalYaz(unittest.TestCase):
    def test_sayfaya_kod_sizmaz(self):
        dosya = Path(tempfile.mkdtemp()) / "portal.js"
        guncelle.portal_yaz({"programlar": [{"okul": "</script><script>alert(1)"}]}, dosya)
        metin = dosya.read_text(encoding="utf-8")
        self.assertNotIn("</script", metin)
        self.assertTrue(metin.startswith("window.PORTAL = "))
        self.assertEqual(json.loads(metin.removeprefix("window.PORTAL = ").rstrip(";\n")),
                         {"programlar": [{"okul": "</script><script>alert(1)"}]})

    def test_program_azalirsa_yazilmaz(self):
        dosya = Path(tempfile.mkdtemp()) / "portal.js"
        guncelle.portal_yaz({"programlar": [{}, {}, {}]}, dosya)
        with self.assertRaisesRegex(ValueError, "azaldı"):
            guncelle.portal_yaz({"programlar": [{}, {}]}, dosya)
        self.assertEqual(len(json.loads(dosya.read_text(encoding="utf-8").removeprefix("window.PORTAL = ").rstrip(";\n"))["programlar"]), 3)
        guncelle.portal_yaz({"programlar": [{}, {}]}, dosya, azalabilir=True)


class Durma(unittest.TestCase):
    """Bilerek verilen hata uzun döküm değil, ne yapılacağını söyleyen tek cümle yazar."""

    def dur(self, github):
        cikti = io.StringIO()
        ortam = {"GITHUB_ACTIONS": "true"} if github else {}
        with mock.patch.object(guncelle, "main", side_effect=guncelle.Dur("elle.csv 3. satır: yanlış")), \
                mock.patch.dict(os.environ, ortam), contextlib.redirect_stdout(cikti):
            if not github:
                os.environ.pop("GITHUB_ACTIONS", None)
            with self.assertRaises(SystemExit) as cikis:
                guncelle.calistir()
        self.assertEqual(cikis.exception.code, 1)
        return cikti.getvalue()

    def test_tek_cumle(self):
        self.assertEqual(self.dur(github=False), "Durdu: elle.csv 3. satır: yanlış\n")
        self.assertEqual(self.dur(github=True), "::error::elle.csv 3. satır: yanlış\n")

    def test_bozuk_program_dosyasi_adini_soyler(self):
        dosya = Path(tempfile.mkdtemp()) / "ornek-okul.json"
        dosya.write_text('{\n "kimlik": "ornek-okul"\n "okul": "Örnek"\n}', encoding="utf-8")
        with self.assertRaisesRegex(guncelle.Dur, r"ornek-okul\.json 3\. satır"):
            guncelle.json_oku(dosya)


class PortalHazirla(unittest.TestCase):
    def test_site_yalnizca_gerekeni_alir(self):
        program = ornek_program(scorecard={"okul": 1, "cip": "5213"})
        bilgiler = {"guncellendi": "2026-12-27", "programlar": {"mit": {}}, "abd_maaslari": {"mit": 210825}}
        site = guncelle.portal_hazirla({"mit": program}, bilgiler, [])["programlar"][0]
        self.assertEqual(site["abd_maasi"], {"deger": 210825, "alan": "5213", "okul": 1})
        self.assertNotIn("oku", site)
        self.assertNotIn("scorecard", site)

    def test_uzun_suredir_okunamayan_kaynak_siteye_yazilir(self):
        okundu = {"kurlar": "2026-12-27", "abd_kurallari": "2026-11-12", "ingiltere_izni": "2026-11-11", "abd_maaslari": "2026-12-20"}
        site = guncelle.portal_hazirla({}, {"guncellendi": "2026-12-27", "programlar": {}, "okundu": okundu}, [])
        self.assertEqual(site["okunamayan"], [{"ad": "İngiltere mezun vizesi", "kaynak": "https://www.gov.uk/graduate-visa", "tarih": "2026-11-11"}])
        self.assertEqual(guncelle.portal_hazirla({}, {"guncellendi": "2026-12-27", "programlar": {}}, [])["okunamayan"], [])


class Robots(unittest.TestCase):
    KURAL = "User-agent: *\nDisallow: /gizli/\n\nUser-agent: GPTBot\nDisallow: /\n"

    def test_kurala_uyulur(self):
        self.assertTrue(guncelle.robots_izni(self.KURAL, "https://ornek.edu/program"))
        self.assertFalse(guncelle.robots_izni(self.KURAL, "https://ornek.edu/gizli/ucret"))
        self.assertFalse(guncelle.robots_izni("User-agent: *\nDisallow: /", "https://ornek.edu/program"))
        self.assertTrue(guncelle.robots_izni("", "https://ornek.edu/program"))


class SiteyiIndir(unittest.TestCase):
    SAYFA, ROBOTS = "https://ornek.edu/ucret", "https://ornek.edu/robots.txt"
    KOPTU = guncelle.requests.ConnectTimeout()

    def dene(self, is_, cevaplar):
        """requests.get yerine sırayla hazır cevapları verir. (sonuç, yazılanlar) döndürür."""
        siradaki = {adres: iter(liste) for adres, liste in cevaplar.items()}

        def get(adres, **_):
            cevap = next(siradaki[adres])
            if isinstance(cevap, Exception):
                raise cevap
            return mock.Mock(status_code=cevap[0], text=cevap[1], content=cevap[1].encode(), headers={"Content-Type": "text/html"})

        with (mock.patch.object(guncelle.requests, "get", get), mock.patch.object(guncelle.time, "sleep"),
              contextlib.redirect_stdout(io.StringIO()) as yazi):
            return is_(), yazi.getvalue()

    def test_tek_seferlik_kopma_sayfayi_kaybettirmez(self):
        cevaplar = {self.ROBOTS: [self.KOPTU, (200, "")], self.SAYFA: [(503, ""), (200, "<p>60000</p>")]}
        sayfalar, yazi = self.dene(lambda: guncelle.siteyi_indir([self.SAYFA]), cevaplar)
        self.assertEqual((sayfalar, yazi), ({self.SAYFA: b"<p>60000</p>"}, ""))

    def test_acilmayan_sayfanin_nedeni_bir_kez_yazilir(self):
        yok = [(404, "")]
        for neden, cevaplar in {
            "ConnectTimeout": {self.ROBOTS: [self.KOPTU, self.KOPTU]},
            "robots.txt izin vermiyor": {self.ROBOTS: [(200, "User-agent: *\nDisallow: /")]},
            "cevap 403": {self.ROBOTS: yok, self.SAYFA: [(403, "")]},
            "cevap 429": {self.ROBOTS: yok, self.SAYFA: [(429, ""), (429, "")]},
            "sayfa değil, dosya": {self.ROBOTS: yok, self.SAYFA: [(200, "%PDF-1.7")]},
        }.items():
            with self.subTest(neden=neden):
                sayfalar, yazi = self.dene(lambda: guncelle.siteyi_indir([self.SAYFA]), cevaplar)
                self.assertEqual(sayfalar, {self.SAYFA: None})
                self.assertEqual(yazi.count("\n"), 1, yazi)
                self.assertIn(neden, yazi)

    def test_anahtar_kayda_yazilmaz(self):
        adres = "https://ornek.gov/okullar?api_key=GIZLI"
        sonuc, yazi = self.dene(lambda: guncelle.indir(adres), {adres: [(429, ""), (429, "")]})
        self.assertIsNone(sonuc)
        self.assertIn("cevap 429", yazi)
        self.assertNotIn("GIZLI", yazi)

    def test_baska_sayfa_gelirse_basligi_yazilir(self):
        program = {"mit": ornek_program()}
        sayfa = program["mit"]["oku"]["ucret"]["sayfa"]
        with contextlib.redirect_stdout(io.StringIO()) as yazi:
            guncelle.programlari_tara(program, {sayfa: b"<title>Just a\n moment ##[x]</title><p>Checking</p>"}, BUGUN)
        self.assertEqual(yazi.getvalue(), f"  aranan yazı yok: {sayfa} (başlığı: Just a moment x)\n")


class SayfaMi(unittest.TestCase):
    def test_pdf_ve_resim_yazi_sanilmaz(self):
        self.assertTrue(guncelle.sayfa_mi("text/html; charset=UTF-8", b"<!doctype html>"))
        self.assertTrue(guncelle.sayfa_mi("", b"<html>"))
        self.assertFalse(guncelle.sayfa_mi("application/pdf", b"%PDF-1.7"))
        self.assertFalse(guncelle.sayfa_mi("text/html", b"%PDF-1.7"))
        self.assertFalse(guncelle.sayfa_mi("image/png", b"\x89PNG"))


class IngiltereIzni(unittest.TestCase):
    def test_sure_degisince_haber_verilir(self):
        eski = {"tarih": "2024-10-31", "sureler": ["18 months", "2 years"], "kaynak": "https://www.gov.uk/graduate-visa"}
        self.assertFalse(guncelle.izin_degisti(eski, dict(eski)))
        self.assertTrue(guncelle.izin_degisti(eski, eski | {"sureler": ["18 months"]}))
        self.assertTrue(guncelle.izin_degisti(eski, eski | {"tarih": "2027-02-01"}))
        self.assertFalse(guncelle.izin_degisti(None, eski))   # ilk okuma haber değildir
        self.assertFalse(guncelle.izin_degisti(eski, None))   # sayfa açılmadı


class Kurlar(unittest.TestCase):
    def test_ecb_dosyasi(self):
        satir = "<Cube currency='{}' rate='{}'/>".format
        paralar = satir("USD", "1.0695") + satir("JPY", "163.2") + satir("GBP", "0.83718") + satir("CHF", "0.94") + satir("CAD", "1.53")
        paralar += satir("SEK", "10.9") + satir("NOK", "11.8")
        self.assertEqual(guncelle.kur_coz(f"<Cube><Cube time='2026-12-24'>{paralar}</Cube></Cube>"),
                         {"tarih": "2026-12-24", "EUR": 1.0, "USD": 1.0695, "GBP": 0.83718, "CHF": 0.94, "CAD": 1.53, "SEK": 10.9, "NOK": 11.8})
        self.assertIsNone(guncelle.kur_coz("<html>bakım</html>"))
        # Bir para birimi eksikse o ücretler dolara çevrilemez: eski kur kalsın.
        self.assertIsNone(guncelle.kur_coz(f"<Cube><Cube time='2026-12-24'>{satir('USD', '1.0695')}</Cube></Cube>"))


class ResmiKaynaklar(unittest.TestCase):
    ESKI = {"kurlar": {"tarih": "2026-12-24", "EUR": 1.0, "USD": 1.07}, "abd_kurallari": [{"kaynak": "https://ornek.gov/1"}],
            "ingiltere_izni": {"tarih": "2024-10-31", "sureler": ["2 years"], "kaynak": "https://www.gov.uk/graduate-visa"},
            "abd_maaslari": {"mit": 210825}, "okundu": dict.fromkeys(guncelle.RESMI, "2026-12-20")}

    def test_beklenmedik_cevap_eskisini_silmez_ve_durdurmaz(self):
        programlar = {"mit": ornek_program(scorecard={"okul": 1, "cip": "5213"})}
        for veri in ({}, [], None, "bakım", 5, {"results": None}, {"results": [{}]}, {"results": [5]}, {"details": 3}):
            cevap = mock.Mock(text="<html>bakım</html>", json=lambda veri=veri: veri)
            with self.subTest(veri=veri), mock.patch.object(guncelle, "indir", return_value=cevap), mock.patch("builtins.print"):
                bilgiler, haberler = guncelle.resmi_kaynaklar(programlar, self.ESKI, BUGUN)
                self.assertEqual((bilgiler, haberler), (self.ESKI, []))

    def test_json_olmayan_cevap_eskisini_silmez(self):
        cevap = mock.Mock(text="", json=mock.Mock(side_effect=ValueError("JSON değil")))
        with mock.patch.object(guncelle, "indir", return_value=cevap), mock.patch("builtins.print"):
            self.assertEqual(guncelle.resmi_kaynaklar({"mit": ornek_program(scorecard={"okul": 1, "cip": "5213"})}, self.ESKI, BUGUN), (self.ESKI, []))

    def test_her_kaynagin_son_okundugu_gun_saklanir(self):
        yeni_kur = {"tarih": "2026-12-25", "EUR": 1.0, "USD": 1.08}
        with (mock.patch.object(guncelle, "kurlari_oku", return_value=yeni_kur), mock.patch.object(guncelle, "indir", return_value=None),
              contextlib.redirect_stdout(io.StringIO()) as yazi):
            bilgiler, _ = guncelle.resmi_kaynaklar({"mit": ornek_program(scorecard={"okul": 1, "cip": "5213"})}, self.ESKI, BUGUN)
        self.assertEqual(bilgiler["kurlar"], yeni_kur)
        self.assertEqual(bilgiler["okundu"], {"kurlar": "2026-12-27", "abd_kurallari": "2026-12-20",
                                              "ingiltere_izni": "2026-12-20", "abd_maaslari": "2026-12-20"})
        # Okunamayanlar çalışma kaydına da yazılır, okunan yazılmaz.
        self.assertIn("okunamadı: ABD'de mezun maaşları", yazi.getvalue())
        self.assertNotIn("okunamadı: Döviz kurları", yazi.getvalue())

    def test_tarihi_bilinmeyen_kaynak_son_guncellemeden_sayilir(self):
        eski = {a: d for a, d in self.ESKI.items() if a != "okundu"} | {"guncellendi": "2026-12-13"}
        with mock.patch.object(guncelle, "indir", return_value=None), mock.patch("builtins.print"):
            bilgiler, _ = guncelle.resmi_kaynaklar({}, eski, BUGUN)
        self.assertEqual(bilgiler["okundu"], dict.fromkeys(guncelle.RESMI, "2026-12-13"))


class YeniRapor(unittest.TestCase):
    def test_yeni_mezuniyet_yili_bulunur(self):
        tarif = {"sayfa": "https://ornek.edu", "yil": 2025}
        self.assertEqual(guncelle.rapor_yili("Class of 2025 report. MSBA Class of 2026 Employment Report", tarif), 2026)
        self.assertIsNone(guncelle.rapor_yili("Class of 2025 employment report, Class of 2024", tarif))
        # Yeni öğrencinin profilini anlatan yıl, iş raporu değildir.
        self.assertIsNone(guncelle.rapor_yili("Class of 2027 profile: average GPA 3.6", tarif))


class OkunduGunu(unittest.TestCase):
    def test_siteye_okundugu_gun_ve_kur_kaynagi_gider(self):
        bilgiler = {"guncellendi": "2026-12-27", "programlar": {}, "okundu": {"abd_maaslari": "2026-12-20"}}
        site = guncelle.portal_hazirla({}, bilgiler, [])
        self.assertEqual(site["okundu"]["abd_maaslari"], "2026-12-20")
        self.assertEqual(site["kur_kaynagi"], guncelle.RESMI["kurlar"][1])


class CeptenDegisimi(unittest.TestCase):
    def test_cok_degisen_cepten_eskisini_korur(self):
        self.assertEqual(guncelle.kabul_et("cepten", "20000 USD", "21000 USD"), ("21000 USD", "tamam"))
        self.assertEqual(guncelle.kabul_et("cepten", "20000 USD", "40000 USD"), ("20000 USD", "kontrol"))
        self.assertEqual(guncelle.kabul_et("cepten", "20000 USD", "5000 USD"), ("20000 USD", "kontrol"))
        self.assertEqual(guncelle.kabul_et("cepten", "20000 USD", "20000 EUR"), ("20000 USD", "kontrol"))

    def test_sifirdan_degisim_bolme_hatasi_vermez(self):
        self.assertEqual(guncelle.kabul_et("cepten", "0 USD", "5000 USD"), ("0 USD", "kontrol"))
        self.assertEqual(guncelle.kabul_et("cepten", "0 USD", "0 USD"), ("0 USD", "tamam"))


if __name__ == "__main__":
    unittest.main()
