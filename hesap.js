/* Master portalının hesapları: puan, zorluk, giriş yolu, öneriler, cihazdaki kayıtlar.
   Sayfaya dokunmaz; yalnızca verilen bilgiden sonuç çıkarır, bu yüzden tek başına denenebilir.
   Tarayıcıda window.Hesap, testte require("../hesap.js") ile kullanılır.
   Hangi dersin hangi çeyrekte alınacağı rota.js'te.

   İçindekiler
     1. Yazım      : para, tarih ve oranı Türkçe yazar
     2. Puan       : hedef okulların 0-100 puanı
     3. Dersler    : hangi konu tamam, rotanda ya da eksik; harf notlarından ortalama
     4. Zorluk     : zor, denk, güvenli
     5. Giriş yolu : bir programa girmek için adımlar
     6. Denemeler  : ortak eksikler, "şöyle olursa", garanti sırası
     7. Öneriler   : profiline göre okullar, nedenleri, seni ilerletecek işler, önerilen dersin gerekçesi
     8. Kayıtlar   : profilin cihazda saklanması ve taşınması            */

(function (kok, kur) {
  if (typeof module === "object" && module.exports) module.exports = kur(require("./rota.js"));
  else kok.Hesap = kur(kok.Rota);
})(typeof window === "undefined" ? globalThis : window, function (R) {
  "use strict";

  // ---------------------------------------------------------------- 1. Yazım

  const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
    "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const ISARET = { USD: "$", EUR: "€", GBP: "£" };

  /** 3.64 -> "3,64" ve 96884 -> "96.884" */
  function sayiYaz(sayi) {
    const [tam, kesir] = String(sayi).split(".");
    const binlik = tam.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return kesir ? `${binlik},${kesir}` : binlik;
  }

  /** Not ortalaması: 3 -> "3,0" ve 3.64 -> "3,64" */
  const notYaz = (sayi) => sayiYaz(Number.isInteger(sayi) ? sayi.toFixed(1) : sayi);

  /** 36 -> "3 yıl", 18 -> "1,5 yıl", 5 -> "5 ay" */
  const sureYaz = (ay) => (ay >= 12 && ay % 6 === 0 ? `${sayiYaz(ay / 12)} yıl` : `${ay} ay`);

  /** "96884 USD" -> "96.884 $" (aradaki boşluk bölünmez, işaret alt satıra düşmez) */
  function paraYaz(deger) {
    const [sayi, para] = deger.split(" ");
    return `${sayiYaz(sayi)}\u00a0${ISARET[para] || para}`;
  }

  /** "2027-01-05" -> "5 Ocak 2027" */
  function tarihYaz(tarih) {
    const [yil, ay, gun] = tarih.split("-").map(Number);
    return `${gun} ${AYLAR[ay - 1]} ${yil}`;
  }

  /** "98.5 / 6 ay" -> { oran: "%98,5", sure: "6 ay içinde" } */
  function oranYaz(deger) {
    const [oran, sure] = deger.split(" / ");
    const sureler = { mezuniyette: "mezun olurken", yazmıyor: "süresini okul yazmıyor" };
    return { oran: `%${sayiYaz(oran)}`, sure: sureler[sure] || `${sure} içinde` };
  }

  /** 2 -> "2'si", 9 -> "9'u": "9 adımın 2'si tamam" gibi cümleler için. */
  function ekli(sayi) {
    const birler = ["", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"];
    const onlar = ["", "u", "si", "u", "ı", "si", "ı", "i", "i", "ı"];
    if (sayi % 10) return `${sayi}'${birler[sayi % 10]}`;
    return `${sayi}'${sayi % 100 ? onlar[(sayi % 100) / 10] : "ü"}`;
  }

  // ---------------------------------------------------------------- 2. Puan

  const AGIRLIK = { ise_girme: 30, prestij: 30, uygunluk: 25, ucret: 15 };

  const yuzdeyeSigdir = (sayi) => Math.max(0, Math.min(100, sayi));

  /** "51000 GBP" gibi bir bilginin dolar karşılığı. Kur bilinmiyorsa null. */
  function dolar(bilgi, kurlar) {
    if (!bilgi) return null;
    const [sayi, para] = bilgi.deger.split(" ");
    if (para === "USD") return Number(sayi);
    if (!kurlar || !kurlar[para] || !kurlar.USD) return null;
    return (Number(sayi) / kurlar[para]) * kurlar.USD;
  }

  /** Dört ölçünün her birini 0-100 arasına çevirir. Bilinmeyen ölçü null olur. */
  function olculer(p, kurlar) {
    const { ise_girme, prestij, ucret } = p.bilgiler;
    const tutar = dolar(ucret, kurlar);
    const ulkePuani = { ABD: p.stem === true ? 100 : 70, İngiltere: 60, İrlanda: 60, Kanada: 60, Avrupa: 30 };
    return {
      ise_girme: ise_girme ? yuzdeyeSigdir(((parseFloat(ise_girme.deger) - 70) / 30) * 100) : null,
      prestij: prestij ? yuzdeyeSigdir(101 - Number(prestij.deger)) : null,
      uygunluk: ulkePuani[p.ulke],
      ucret: tutar === null ? null : yuzdeyeSigdir(((110000 - tutar) / 90000) * 100),
    };
  }

  /** Ağırlıklı ortalama. İki ölçü eksikse ya da program sana kapalıysa puan verilmez. */
  function puan(p, agirlik, kurlar) {
    const olcu = olculer(p, kurlar);
    const eksik = Object.keys(olcu).filter((ad) => olcu[ad] === null);
    const olan = Object.keys(olcu).filter((ad) => olcu[ad] !== null);
    const toplam = olan.reduce((t, ad) => t + agirlik[ad], 0);
    if (p.engel || eksik.length >= 2 || toplam === 0) return { puan: null, eksik };
    return { puan: Math.round(olan.reduce((t, ad) => t + olcu[ad] * agirlik[ad], 0) / toplam), eksik };
  }

  // ---------------------------------------------------------------- 3. Dersler

  /** Louisiana Tech'te harflerin karşılığı. Okul + ve - işaretlerini ortalamaya katmıyor. */
  const HARFLER = { A: 4, B: 3, C: 2, D: 1, F: 0 };

  const { dersBitti } = R;

  /** Bitirdiğin derslere girdiğin harflerden ortalama: hepsi ve yalnızca matematik ile istatistik. Harf yoksa null. */
  function dersOrtalamasi(profil, yol) {
    const notlular = Object.keys(profil.notlar).filter((kod) => profil.tamam[kod]);
    const hesapla = (kodlar) => {
      const kredi = kodlar.reduce((t, kod) => t + R.krediOku(kod, profil, yol), 0);
      const toplam = kodlar.reduce((t, kod) => t + R.krediOku(kod, profil, yol) * HARFLER[profil.notlar[kod]], 0);
      return kredi ? { ortalama: Math.round((toplam / kredi) * 100) / 100, kredi } : null;
    };
    return { hepsi: hesapla(notlular), sayisal: hesapla(notlular.filter((kod) => /^(MATH|STAT|QA) /.test(kod))) };
  }

  /** Hesaplarda kullanılan not: girdiğin ortalama, yoksa hedeflediğin. İkisi de yoksa null. */
  function gecerliNot(profil) {
    if (profil.ortalama !== null) return { sayi: profil.ortalama, ad: "ortalaman" };
    return profil.hedef === null ? null : { sayi: profil.hedef, ad: "hedeflediğin ortalama" };
  }

  /** Bitirdiğin staj sayısı: Profilim'e yazdıkların ya da yol haritasında işaretlediklerin, hangisi çoksa. */
  function stajSayisi(profil) {
    return Math.max(profil.stajlar.length, ["staj-2029", "staj-2030"].filter((id) => profil.adimlar[id]).length);
  }

  /** Bir konunun (örneğin lineer cebir) dersleri ne durumda?
      tamam: bitti. rotada: bir çeyreğe koydun. secilecek: bölümün, minor'ın ya da hedefin istiyor, çeyreğini daha seçmedin.
      eksik: bunların hiçbiri. zaman, rotandaki çeyrek ya da önerilen çeyrektir. */
  function konuDurumu(konu, profil, yol) {
    const rotada = R.rotaZamanlari(profil);
    const gerekli = R.gerekenler(profil, yol);
    const dersler = yol.konular[konu].dersler.map((kod) => {
      const durum = dersBitti(profil, kod) ? "tamam" : kod in rotada ? "rotada" : kod in gerekli ? "secilecek" : "eksik";
      return { kod, ad: yol.dersler[kod].ad, durum, zaman: rotada[kod] || (durum === "secilecek" && R.oneriler(profil, yol).zaman[kod]) || null };
    });
    if (!dersler.length) return { durum: profil.adimlar[`konu:${konu}`] ? "tamam" : "eksik", dersler };
    // Konunun durumu, en geride kalan dersinin durumudur.
    return { durum: ["eksik", "secilecek", "rotada", "tamam"].find((durum) => dersler.some((d) => d.durum === durum)), dersler };
  }

  /** Eksik dersin nasıl kapanacağını söyler. */
  function eksikCaresi(eksik, profil, yol) {
    if (eksik.every((d) => yol.programlama.includes(d.kod))) return "Yol haritam'da programlama derslerini açarsan önerilere girer.";
    if (!profil.minor && eksik.every((d) => yol.dersler[d.kod].grup === "minor")) return "Yol haritam'da math minor'ı açarsan önerilere girer.";
    if (!eksik.length) return "Eklemek için danışmanına sor.";
    return `Yol haritam'da bir çeyreğin altındaki Başka ders seç listesinden ekleyebilirsin.${
      profil.minor && eksik.every((d) => yol.dersler[d.kod].minor_sayilir) ? " Math minor'ına da sayılır." : ""}`;
  }

  /** Bir adımı, konuyu ya da dersi işaretler; işaretliyse geri alır. Yeni bir profil döndürür.
      Konu işaretlenince o konunun dersleri işaretlenir, böylece bütün programlarda tamam olur.
      F alınmış bir dersi işaretlemek onu yeniden alıp geçtin demektir: F silinir. */
  function isaretle(profil, id, yol) {
    const cevir = (kutu, adlar, isaretli) => {
      const yeni = { ...kutu };
      for (const ad of adlar) {
        if (isaretli) yeni[ad] = true;
        else delete yeni[ad];
      }
      return yeni;
    };
    const konu = id.startsWith("konu:") ? yol.konular[id.slice(5)] : null;
    const kodlar = konu ? konu.dersler : yol.dersler[id] ? [id] : [];
    if (kodlar.length) {
      const isaretli = !kodlar.every((kod) => dersBitti(profil, kod));
      const kalinan = isaretli ? kodlar.filter((kod) => profil.notlar[kod] === "F") : [];
      return { ...profil, tamam: cevir(profil.tamam, kodlar, isaretli), notlar: cevir(profil.notlar, kalinan, false) };
    }
    return { ...profil, adimlar: cevir(profil.adimlar, [id], !profil.adimlar[id]) };
  }

  /** Programın zorunlu tuttuğu derslerden eksik kalan konular. */
  function eksikZorunlular(p, profil, yol) {
    return p.sartlar.dersler.filter((d) => d.zorunlu && konuDurumu(d.konu, profil, yol).durum === "eksik")
      .map((d) => yol.konular[d.konu].ad);
  }

  // ---------------------------------------------------------------- 4. Zorluk

  const TUR_ADI = { ortalama: "ortalaması", ortanca: "ortancası" };

  const enAzSinav = (sinav) => `${sinav.durum === "istege_bagli" ? "Gönderirsen sayısalda" : "Sayısalda"} en az ${sinav.en_az}`;

  /** Okulun kabul için yazdığı sınırların hangisini tutmuyorsun? Hepsini tutuyorsan null. */
  function tutmayanSart(p, profil, yol) {
    const not = gecerliNot(profil);
    const enAzNot = p.sartlar.ortalama.en_az;
    const enAzGre = p.sartlar.sinav.durum === "istege_bagli" ? null : p.sartlar.sinav.en_az;      // isteğe bağlıysa düşük puanı göndermezsin
    const eksik = eksikZorunlular(p, profil, yol);
    if (eksik.length) return `Zorunlu ders eksik: ${eksik.join(", ")}`;
    if (not && enAzNot !== null && not.sayi < enAzNot) return `En az ${notYaz(enAzNot)} ortalama istiyor, ${not.ad} ${notYaz(not.sayi)}`;
    if (profil.gre !== null && enAzGre !== null && profil.gre < enAzGre) return `GRE sayısalda en az ${enAzGre} istiyor, seninki ${profil.gre}`;
    return null;
  }

  /** Programın sana göre etiketi ve nedeni. Kabul ihtimali değildir. */
  function zorluk(p, profil, yol) {
    if (p.engel) return { etiket: "uygun değil", neden: p.engel };
    const sira = p.bilgiler.prestij ? Number(p.bilgiler.prestij.deger) : null;
    if (sira !== null && sira <= 10) return { etiket: "zor", neden: `${p.siralama || "QS"} listesinde ${sira}. sırada; ilk 10 herkes için zor` };
    const tutmayan = tutmayanSart(p, profil, yol);
    if (tutmayan) return { etiket: "zor", neden: tutmayan };

    const not = gecerliNot(profil);
    const enAz = p.sartlar.ortalama.en_az;
    const alinan = p.sinif?.ortalama ?? null;             // okulun aldığı öğrencilerin notu
    if (alinan === null && enAz === null) return { etiket: "bilgi yok", neden: "Okul, aldığı öğrencilerin not ortalamasını yazmıyor" };
    if (!not) return { etiket: "notun girilince", neden: "Not ortalamanı ya da hedefini girince görünür" };
    if (alinan === null) {
      return { etiket: "şartı tutuyorsun", neden: `En az ${notYaz(enAz)} ortalama istiyor, ${not.ad} ${notYaz(not.sayi)}. Aldığı öğrencilerin ortalamasını yazmıyor` };
    }

    const neden = `${not.ad[0].toUpperCase()}${not.ad.slice(1)} ${notYaz(not.sayi)}, alınan öğrencilerin ${TUR_ADI[p.sinif.tur]} ${notYaz(alinan)}`;
    if (alinan - not.sayi > 0.1 + 1e-9) return { etiket: "zor", neden };
    const sinifGre = p.sinif.gre ?? null;
    const sinavGecti = sinifGre === null || (profil.gre !== null && profil.gre > sinifGre);
    const kucukSinif = p.kisi !== null && p.kisi < 15;
    if ((sira === null || sira > 25) && not.sayi > alinan && sinavGecti && !kucukSinif) return { etiket: "güvenli", neden };
    if (kucukSinif) return { etiket: "denk", neden: `${neden}. Yılda en çok ${p.kisi} kişi alıyor` };
    if (!sinavGecti) return { etiket: "denk", neden: `${neden}. GRE sayısal ${TUR_ADI[p.sinif.gre_tur]} ${sinifGre}` };
    return { etiket: "denk", neden };
  }

  // ---------------------------------------------------------------- 5. Giriş yolu

  /** Bu yılki son tarihi senin başvuru yılına taşır: eylül ve sonrası 2030, öncesi 2031. */
  function seninTarihin(tarih) {
    return `${Number(tarih.slice(5, 7)) >= 9 ? 2030 : 2031}${tarih.slice(4)}`;
  }

  /** Programa girmek için yapılacaklar, zaman sırasıyla. Okulun istemediği adım hiç konmaz. */
  function girisYolu(p, profil, yol) {
    const sart = p.sartlar;
    const sirasi = (donem) => yol.donemler.findIndex((d) => d.ad === donem);
    const tarihSirasi = (tarih) => sirasi(R.simdikiDonem(yol, tarih)) + Number(tarih.slice(8)) / 100;
    const adimlar = [];
    const ekle = (id, tur, baslik, ayrinti, zaman, sira, zorunlu, durum = "yapilacak", simdi = baslik) => {
      adimlar.push({ id, tur, baslik, ayrinti, zaman, sira, zorunlu, durum: profil.adimlar[id] ? "tamam" : durum, simdi });
    };
    const yazmiyor = [];

    // Dersler ve math minor
    const minorDersleri = sart.dersler.filter((d) => yol.konular[d.konu].dersler.some((kod) => yol.dersler[kod].grup === "minor"));
    if (minorDersleri.length) {
      ekle("minor", "ders", "Math minor'ı ekle", "Calculus, lineer cebir ve olasılık dersleri minor'la geliyor.", "Güz 2027",
        sirasi("Güz 2027"), null, profil.minor ? "planinda" : "eksik");
    }
    for (const { konu, zorunlu } of sart.dersler) {
      const { durum, dersler } = konuDurumu(konu, profil, yol);
      const eksik = dersler.filter((d) => d.durum === "eksik");
      const son = dersler.filter((d) => d.zaman).sort((a, b) => sirasi(a.zaman) - sirasi(b.zaman)).pop();      // en geç alınanı
      let ayrinti = dersler.map((d) => `${d.kod} ${d.ad}`).join(", ");
      if (!dersler.length) ayrinti = "Hangi ders karşılıyor, danışmanına sor.";
      else if (durum === "eksik") {
        ayrinti = `Rotanda yok: ${eksik.map((d) => `${d.kod} ${d.ad}`).join(", ")}. ${eksikCaresi(eksik, profil, yol)}`;
      }
      let [zaman, sira] = ["Bahar 2030'dan önce", sirasi("Bahar 2030") + 0.9];
      if (durum !== "eksik" && son) [zaman, sira] = [son.zaman + (son.durum === "secilecek" ? " (öneri)" : ""), sirasi(son.zaman) + 0.1];
      else if (durum === "tamam") [zaman, sira] = ["Bitti", -1];
      ekle(`konu:${konu}`, "ders", yol.konular[konu].ad, ayrinti, zaman, sira, zorunlu, durum, dersler.find((d) => d.durum !== "tamam")?.ad);
    }

    // Not ortalaması. Hedefin yetiyorsa "planında", gerçekten girdiğin not yetiyorsa "tamam".
    const sinif = p.sinif || {};
    const { en_az } = sart.ortalama;
    if (en_az !== null || sinif.ortalama) {
      const not = gecerliNot(profil);
      const gereken = Math.max(en_az || 0, sinif.ortalama || 0);
      const alinan = sinif.ortalama && `lınan öğrencilerin ${TUR_ADI[sinif.tur]} ${notYaz(sinif.ortalama)}.`;
      const seninki = not && `${not.ad[0].toUpperCase()}${not.ad.slice(1)} ${notYaz(not.sayi)}`;
      // Okul en az not yazmıyorsa sınıfın notu yalnızca bilgidir, şart değildir.
      const baslik = en_az === null ? `Sınıfın not ${TUR_ADI[sinif.tur]}: ${notYaz(sinif.ortalama)} (şart değil)`
        : gereken > en_az ? `Not ortalaman: en az ${notYaz(en_az)}, sınıfınki ${notYaz(gereken)}` : `Not ortalaman: ${notYaz(en_az)} ve üstü`;
      ekle("ortalama", "ortalama", baslik, [
        en_az !== null && `En az ${notYaz(en_az)} istiyor.`, en_az === null && !sart.ortalama.not && "Okul en az not yazmıyor; bu sayı şart değil.",
        en_az !== null && sart.ortalama.not && `${sart.ortalama.not}.`,
        seninki ? (alinan ? `${seninki}, a${alinan}` : `${seninki}.`) : alinan && `A${alinan}`,
      ].filter(Boolean).join(" "), "Başvuruya kadar", sirasi("Güz 2030") - 0.1, en_az !== null || null,
      !not || not.sayi < gereken ? "yapilacak" : profil.ortalama === null ? "planinda" : "tamam",
      en_az === null ? `Notunu sınıfınkine yaklaştır (${notYaz(gereken)})` : baslik);
    }

    // Sınavlar
    const { sinav, ingilizce, referans } = sart;
    if (sinav.durum === null) yazmiyor.push("GRE ya da GMAT istiyor mu");
    else if (sinav.durum !== "yok") {
      const seninki = profil.gre === null ? "" : `, seninki ${profil.gre}`;
      const tur = sinav.tur || "GRE ya da GMAT";
      const yetiyor = profil.gre !== null && /GRE/.test(tur) && profil.gre >= (sinav.en_az || 0);
      ekle("sinav", "sinav", tur, [
        sinav.durum === "kosullu" && !sinav.not && "Bazı adaylar muaf tutuluyor.",
        sinav.en_az !== null && `${enAzSinav(sinav)} istiyor${sinif.gre ? "" : seninki}.`,
        sinif.gre && `Alınan öğrencilerin GRE sayısal ${TUR_ADI[sinif.gre_tur]} ${sinif.gre}${seninki}.`,
        !sinif.gre && sinif.gre_aralik && `Alınan öğrencilerin GRE sayısal puanı çoğunlukla ${sinif.gre_aralik.join("-")} arası${seninki}.`,
        sinav.not && `${sinav.not}.`,
      ].filter(Boolean).join(" "), "Yaz 2030", sirasi("Yaz 2030") + 0.1,
      sinav.durum === "zorunlu" ? true : sinav.durum === "istege_bagli" ? false : null, yetiyor ? "tamam" : "yapilacak");
      if (yetiyor) adimlar.at(-1).kendiliginden = `Profilim'deki GRE notundan (${profil.gre}) kendiliğinden tamam.`;
    }
    if (ingilizce.muaf !== true) {
      const puanlar = [ingilizce.toefl !== null && `TOEFL ${ingilizce.toefl}`, ingilizce.ielts !== null && `IELTS ${sayiYaz(ingilizce.ielts)}`];
      const yazili = puanlar.filter(Boolean).join(" ya da ");
      if (yazili) {
        const muafiyet = ingilizce.muaf === null ? " ABD'de okuyan muaf mı, okul yazmıyor: sor." : "";
        ekle("ingilizce", "ingilizce", "İngilizce sınavı", `En az ${yazili}.${muafiyet}`, "Yaz 2030", sirasi("Yaz 2030") + 0.2,
          ingilizce.muaf === null ? null : true);
      } else yazmiyor.push("ABD'de okuyan İngilizce sınavından muaf mı");
    }

    // Staj ve iş deneyimi
    if (sart.staj) {
      const biten = stajSayisi(profil);
      ekle(`deneyim:${p.kimlik}`, "deneyim", `En az ${sart.staj} staj`, `${sart.is_deneyimi}.`, "Yaz 2029 ve Yaz 2030",
        sirasi("Yaz 2030") + 0.3, false, biten >= sart.staj ? "tamam" : profil.staj >= sart.staj ? "planinda" : "eksik");
      if (biten >= sart.staj) adimlar.at(-1).kendiliginden = `Bitirdiğin staj sayısından (${biten}) kendiliğinden tamam.`;
    } else if (sart.deneyim_onerilen) {
      ekle(`deneyim:${p.kimlik}`, "deneyim", "İş deneyimi ya da staj", `${sart.is_deneyimi}.`, "Yaz 2029 ve Yaz 2030",
        sirasi("Yaz 2030") + 0.3, false);
    }

    // Belgeler
    if (referans.sayi === 0) {
      // Okul referans istemiyor: adım da "okula sor" da yok.
    } else if (referans.sayi !== null) {
      ekle(`referans:${p.kimlik}`, "referans", `${referans.sayi} referans mektubu`, referans.not ? `${referans.not}.` : "",
        "Güz 2030", sirasi("Güz 2030") + 0.4, true);
    } else yazmiyor.push(referans.not ? "kaç referans mektubu istiyor" : "referans mektubu istiyor mu");
    if (sart.yazi) ekle(`yazi:${p.kimlik}`, "yazi", "Yazı ya da video", `${sart.yazi}.`, "Güz 2030", sirasi("Güz 2030") + 0.5, true);
    if (yazmiyor.length) {
      ekle(`sor:${p.kimlik}`, "sor", "Okula sor", `Sayfasında yazmıyor: ${yazmiyor.join("; ")}.`, "Yaz 2030",
        sirasi("Yaz 2030") + 0.5, null, "sor");
    }

    // Destek başvurusu, başvuru, mülakat
    const sonTarih = p.bilgiler.son_tarih && seninTarihin(p.bilgiler.son_tarih.deger);
    const basvuruSirasi = sonTarih ? tarihSirasi(sonTarih) : sirasi("Kış 2030-31") + 0.5;
    if (p.destek?.son_tarih && p.destek.son_tarih !== p.bilgiler.son_tarih?.deger) {
      const gun = seninTarihin(p.destek.son_tarih);
      ekle(`destek:${p.kimlik}`, "destek", "Destek için son tarih", "Asistanlık ya da burs için bu tarihe kadar başvur.",
        `${tarihYaz(gun)} (tahmin)`, tarihSirasi(gun), true);
    }
    ekle(`basvuru:${p.kimlik}`, "basvuru", "Başvuru",
      sonTarih ? "Bu yılki tarihten tahmin; 2030 güzünde okulun sayfasından doğrula." : "Okul son tarihi yazmıyor.",
      sonTarih ? `${tarihYaz(sonTarih)} (tahmin)` : "Kış 2030-31", basvuruSirasi, true);
    if (sart.mulakat) {
      ekle(`mulakat:${p.kimlik}`, "mulakat", "Mülakat", `${sart.mulakat}.`, "Başvurudan sonra", basvuruSirasi + 0.5, null);
    }
    return adimlar.sort((a, b) => a.sira - b.sira);
  }

  /** "9 adımın 2'si tamam" ve sıradaki adım. */
  function ozet(p, profil, yol) {
    const adimlar = girisYolu(p, profil, yol);
    return { toplam: adimlar.length, biten: adimlar.filter((a) => a.durum === "tamam").length,
      siradaki: adimlar.find((a) => a.durum !== "tamam") || null };
  }

  // ---------------------------------------------------------------- 6. Denemeler

  /** Yıldızladığın programların henüz bitmemiş ders konuları, en çok istenenden başlayarak. */
  function ortakEksikler(programlar, profil, yol) {
    const sayac = {};
    for (const p of programlar) {
      for (const { konu, zorunlu } of p.sartlar.dersler) {
        const { durum } = konuDurumu(konu, profil, yol);
        if (durum === "tamam") continue;
        sayac[konu] = sayac[konu] || { konu, baslik: yol.konular[konu].ad, sayi: 0, zorunlu: 0, durum };
        sayac[konu].sayi += 1;
        sayac[konu].zorunlu += zorunlu ? 1 : 0;
      }
    }
    return Object.values(sayac).sort((a, b) => b.sayi - a.sayi || b.zorunlu - a.zorunlu);
  }

  /** "Şöyle olursa": iki profil arasında ne değişiyor? */
  function dene(programlar, asil, deneme, yol) {
    const acik = programlar.filter((p) => !p.engel);
    const say = (liste, profil) => liste.filter((p) => !eksikZorunlular(p, profil, yol).length).length;
    const garanti = acik.filter((p) => p.liste === "garanti");
    const degisen = acik.map((p) => ({ kimlik: p.kimlik, once: zorluk(p, asil, yol).etiket, sonra: zorluk(p, deneme, yol).etiket }))
      .filter((d) => d.once !== d.sonra);
    return { dersTamam: [say(acik, asil), say(acik, deneme)], garantiAcik: [say(garanti, asil), say(garanti, deneme)], degisen };
  }

  const KESINLIK = { yazili: 0, cogu: 1, sinirli: 2 };

  /** Önce desteğin kesinliği, sonra cebinden çıkacak para. Tutarı bilinmeyen sona kalır. */
  function garantiSirala(programlar, kurlar) {
    const cepten = (p) => dolar(p.bilgiler.cepten, kurlar) ?? Infinity;
    return [...programlar].sort((a, b) => KESINLIK[a.destek.etiket] - KESINLIK[b.destek.etiket]
      || (cepten(a) === cepten(b) ? 0 : cepten(a) - cepten(b)));
  }

  // ---------------------------------------------------------------- 7. Öneriler

  const ORNEK_HEDEF = 3.7;          // not da hedef de yokken öneriler bununla çıkar, ekranda öyle yazar

  /** Staj alanları ve hangi programlara yakın oldukları. */
  const STAJ_ALANLARI = {
    veri: { ad: "Veri analizi", yakin: ["is_analitigi", "veri_bilimi", "istatistik"] },
    finans: { ad: "Finans", yakin: ["finans"] },
    danismanlik: { ad: "Danışmanlık", yakin: ["is_analitigi", "isletme"] },
    yazilim: { ad: "Yazılım", yakin: ["veri_bilimi"] },
    arastirma: { ad: "Araştırma", yakin: ["istatistik", "ekonomi"] },
    diger: { ad: "Başka", yakin: [] },
  };

  /** Bir staj başvurusunun durumları. Hepsi yalnızca senin tarayıcında durur. */
  const STAJ_DURUMLARI = { ilgi: "başvuracağım", basvurdum: "başvurdum", mulakat: "mülakat", teklif: "teklif geldi", olmadi: "olmadı" };

  /** Takip ettiğin stajlardan, başvurusu geçen yıl bu ay açık olanlar. bugun: "2028-10-05" */
  function acikStajlar(stajlar, profil, bugun) {
    const ay = Number(bugun.slice(5, 7));
    return stajlar.filter((s) => profil.basvurular[s.kimlik] === "ilgi" && s.aylar.includes(ay));
  }

  /** Program sana neden uyuyor, neden uymuyor? Önemli olan önce. Okulun yazmadığı bir şey söylenmez. */
  function nedenler(p, profil, yol) {
    const artilar = [];
    const eksiler = [];
    const sinif = p.sinif || {};

    const yakinlar = (sinif.bolumler || []).filter((b) => b.yakin).reduce((t, b) => t + b.yuzde, 0);
    if (yakinlar >= 30) artilar.push(`Sınıfın %${ekli(yakinlar)} ekonomi ya da işletme mezunu`);
    else if (yakinlar > 0 && yakinlar < 15) eksiler.push(`Sınıfın yalnızca %${ekli(yakinlar)} ekonomi ya da işletme mezunu`);

    const dersler = p.sartlar.dersler.map((d) => ({ ...d, ad: yol.konular[d.konu].ad, durum: konuDurumu(d.konu, profil, yol).durum }));
    const eksikler = (zorunlu) => dersler.filter((d) => d.durum === "eksik" && d.zorunlu === zorunlu).map((d) => d.ad).join(", ");
    if (eksikler(true)) eksiler.push(`Zorunlu ders eksik: ${eksikler(true)}`);
    if (eksikler(false)) eksiler.push(`Önerdiği ders alacakların arasında yok: ${eksikler(false)}`);
    if (dersler.length && dersler.every((d) => d.durum !== "eksik")) {
      const hepsi = (...durumlar) => dersler.every((d) => durumlar.includes(d.durum));
      const nerede = hepsi("tamam") ? "tamam" : hepsi("tamam", "rotada") ? "rotanda" : "alacakların arasında";
      artilar.push(`İstediği ${dersler.length > 1 ? `${dersler.length} dersin hepsi` : "ders"} ${nerede}`);
    }

    const uyanStaj = profil.stajlar.find((s) => STAJ_ALANLARI[s.alan].yakin.includes(p.alan));
    if (uyanStaj) artilar.push(`${STAJ_ALANLARI[uyanStaj.alan].ad} stajın bu alana uyuyor`);
    if (p.sartlar.staj) {
      const biten = stajSayisi(profil);
      if (Math.max(biten, profil.staj) < p.sartlar.staj) eksiler.push(`${p.sartlar.staj} staj tercih ediyor, planında o kadar yok`);
      else artilar.push(`Tercih ettiği ${p.sartlar.staj} staj ${biten >= p.sartlar.staj ? "tamam" : "planında"}`);
    }

    if (profil.gre !== null && sinif.gre) {
      (profil.gre >= sinif.gre ? artilar : eksiler).push(`GRE'n ${profil.gre}, alınan öğrencilerin ${TUR_ADI[sinif.gre_tur]} ${sinif.gre}`);
    } else if (profil.gre === null && p.sartlar.sinav.durum === "yok") artilar.push("GRE ya da GMAT istemiyor");

    if (sinif.deneyim_ay >= 24) eksiler.push(`Sınıfın iş deneyimi ortalama ${sureYaz(sinif.deneyim_ay)}, sen yeni mezun olacaksın`);
    else if (sinif.deneyim_ay <= 12) artilar.push(`Sınıfın iş deneyimi ortalama ${sureYaz(sinif.deneyim_ay)}, yeni mezun alıyor`);
    else if (p.sartlar.deneyim_onerilen) eksiler.push("İş deneyimi olanları tercih ediyor, ama zorunlu değil");
    return { artilar, eksiler };
  }

  /** Kış sonunda mezun olunca ABD'deki master 5 ay içinde başlamalı. Bu kural başka ülkeye gidene uygulanmaz. */
  const yazaYetisir = (p) => p.ulke !== "ABD" || Boolean(p.baslangic);

  /** "Diğer" listesinden önerilere yalnızca yazın başlayanlar girer. */
  const yazlikDiger = (p) => p.liste === "diger" && Boolean(p.baslangic);

  /** elle.csv'de "yıllık" diye başlayan not: ücret bir yılındır, programın toplamı değil. */
  const yillikUcret = (ucret) => /(^|, )yıllık/.test(ucret?.yil || "");

  const ONERI_SAYISI = { zor: 4, denk: 4, guvenli: 4, notsuz: 4, destek: 4 };
  const ONERI_GRUBU = { zor: "zor", denk: "denk", güvenli: "guvenli", "şartı tutuyorsun": "notsuz", "bilgi yok": "notsuz" };

  /** Sıralı listenin başından seçer: okul başına bir program, aynı alandan en çok iki. Yer kalırsa alan sınırı kalkar. */
  function cesitliSec(sirali, kac) {
    const okullar = new Set();
    const tekler = sirali.filter(({ p }) => !okullar.has(p.okul) && okullar.add(p.okul));
    const say = {};
    const secilen = tekler.filter(({ p }) => (say[p.alan] = (say[p.alan] || 0) + 1) <= 2).slice(0, kac);
    const kalan = tekler.filter((o) => !secilen.includes(o)).slice(0, kac - secilen.length);
    return sirali.filter((o) => secilen.includes(o) || kalan.includes(o));
  }

  /** Profiline göre öneriler, gruplar hâlinde: zor, denk, guvenli, notsuz (okul not yazmıyor), destek.
      Şartını tutmadığın program önerilmez. Mezuniyet tarihine uymayabilen sona iner.
      Sonrası portal puanı ("Diğer" listesinde puan yok, 50 sayılır): her artı 4 puan ekler, her eksi 4 puan düşürür. */
  function oner(programlar, asil, yol, kurlar) {
    const profil = gecerliNot(asil) ? asil : { ...asil, hedef: ORNEK_HEDEF };
    const gruplar = Object.fromEntries(Object.keys(ONERI_SAYISI).map((ad) => [ad, []]));
    const ucreti = (p) => (p.bilgiler.ucret && dolar(p.bilgiler.ucret, kurlar)) ?? Infinity;
    const yazliklar = programlar.filter(yazlikDiger).sort((a, b) => (ucreti(a) < ucreti(b) ? -1 : ucreti(a) > ucreti(b) ? 1 : 0));     // artıları eşitse ucuz olan önce
    for (const p of [...garantiSirala(programlar.filter((x) => x.liste === "garanti"), kurlar), ...programlar.filter((x) => x.liste === "hedef"), ...yazliklar]) {
      if (p.engel || tutmayanSart(p, profil, yol)) continue;
      const sonuc = zorluk(p, profil, yol);
      const grup = p.liste !== "garanti" ? ONERI_GRUBU[sonuc.etiket] : sonuc.etiket === "zor" ? null : "destek";
      if (!grup) continue;
      const { artilar, eksiler } = nedenler(p, profil, yol);
      if (!yazaYetisir(p)) {
        eksiler.unshift(p.guz_baslangici ? `Başlangıcı ${p.guz_baslangici.yazi}; mart mezuniyetine uymuyor`
          : "Yaz başlangıcı bulunmadı; güzde başlıyorsa mart mezuniyetine uymuyor");
      }
      if (p.baslangic) {
        artilar.unshift(p.baslangic.ay ? `Yazın başlıyor (${p.baslangic.yazi}), mart mezuniyetine uyuyor` : "Yazın başlıyor; gününü okula sor");
      }
      gruplar[grup].push({ p, zorluk: sonuc, artilar, eksiler,
        deger: ((p.liste === "diger" ? null : puan(p, profil.agirlik, kurlar).puan) ?? 50) + 4 * (artilar.length - eksiler.length) });
    }
    for (const [ad, liste] of Object.entries(gruplar)) {
      liste.sort((a, b) => (ad === "destek" ? KESINLIK[a.p.destek.etiket] - KESINLIK[b.p.destek.etiket] : 0) || b.deger - a.deger);
      // Önce tarihi uyanlardan seçilir; boş kalan yere öbürlerinden, aynı okul iki kez gelmeden eklenir.
      const uyan = cesitliSec(liste.filter(({ p }) => yazaYetisir(p)), ONERI_SAYISI[ad]);
      const obur = liste.filter(({ p }) => !yazaYetisir(p) && !uyan.some((o) => o.p.okul === p.okul));
      gruplar[ad] = [...uyan, ...cesitliSec(obur, ONERI_SAYISI[ad] - uyan.length)];
    }
    return gruplar;
  }

  /** Seni ilerletecek işler, en çok programı etkileyen önce. degisim: düğmeyle profile işlenebilen değişiklik. */
  function ilerleten(programlar, asil, yol) {
    const profil = gecerliNot(asil) ? asil : { ...asil, hedef: ORNEK_HEDEF };
    const acik = programlar.filter((p) => !p.engel);
    const say = (kosul) => acik.filter(kosul).length;
    const dersiTam = (pr) => say((p) => !eksikZorunlular(p, pr, yol).length);
    const isler = [];
    const ekle = (id, sayi, baslik, neden, degisim = null) => { if (sayi > 0) isler.push({ id, sayi, baslik, neden, degisim }); };

    for (const [id, baslik] of [["programlama", "Programlama derslerini hedeflerine ekle"], ["minor", "Math minor'ı hedeflerine ekle"]]) {
      if (profil[id]) continue;
      const sayi = dersiTam({ ...profil, [id]: true }) - dersiTam(profil);
      ekle(id, sayi, baslik, `${sayi} programın daha zorunlu dersleri tamamlanır.`, { [id]: true });
    }

    const basamak = { zor: 0, denk: 1, "şartı tutuyorsun": 1, güvenli: 2 };
    const not = gecerliNot(profil).sayi;
    const yeniNot = Math.min(4, Math.round((not + 0.1) * 100) / 100);
    const yukselmis = { ...profil, [profil.ortalama === null ? "hedef" : "ortalama"]: yeniNot };
    const yukselen = yeniNot > not ? say((p) => basamak[zorluk(p, yukselmis, yol).etiket] > basamak[zorluk(p, profil, yol).etiket]) : 0;
    ekle("ortalama", yukselen, `Ortalamanı ${notYaz(yeniNot)} yap`, `${yukselen} programın zorluğu bir basamak iner.`);

    if (profil.gre === null && !profil.adimlar.sinav) {
      const sayi = say((p) => p.sartlar.sinav.durum === "zorunlu");
      ekle("sinav", sayi, "GRE ya da GMAT'a gir", `${sayi} program sınavsız başvuru almıyor.`);
    }
    if (Math.max(profil.staj, stajSayisi(profil)) < 2) {
      const sayi = say((p) => p.sartlar.staj || p.sartlar.deneyim_onerilen);
      ekle("staj", sayi, "İki staj planla", `${sayi} program staj ya da iş deneyimi arıyor.`, { staj: 2 });
    }
    return isler.sort((a, b) => b.sayi - a.sayi);
  }

  const DERS_GEREKCESI = { bolum: "Bölüm dersi", minor: "Math minor dersi", programlama: "Programlama hedefin için", baslangic: "Başlangıç matematiği",
    onkosul: "Seçtiğin bir dersin ön koşulu", serbest: "Serbest seçmeli" };

  /** Bir ders sana neden öneriliyor: neyin parçası, kaç program istiyor, hangi derslerin önünü açıyor. */
  function dersNedeni(kod, programlar, profil, yol) {
    const { onkosul = [], grup, not } = yol.dersler[kod];
    const gerekli = R.gerekenler(profil, yol);
    const konular = Object.keys(yol.konular).filter((konu) => yol.konular[konu].dersler.includes(kod));
    const istekler = programlar.filter((p) => !p.engel).map((p) => p.sartlar.dersler.filter((d) => konular.includes(d.konu))).filter((d) => d.length);
    const zorunlu = istekler.filter((dersler) => dersler.some((d) => d.zorunlu)).length;
    const acilan = Object.keys(gerekli).filter((k) => (yol.dersler[k].onkosul || []).some((secenekler) => secenekler.includes(kod)));
    const aleks = onkosul.flat().find((k) => k.startsWith("ALEKS ") && R.yerlestirme(profil, yol).sayilan.includes(k));
    return [
      `${gerekli[kod] === "secmeli" ? yol.secmeliler[grup].ad : DERS_GEREKCESI[gerekli[kod]]}.`,
      istekler.length > 0 && `${istekler.length} program istiyor${zorunlu ? `, ${ekli(zorunlu)} zorunlu tutuyor` : ""}.`,
      acilan.length > 0 && `${acilan.slice(0, 3).join(", ")} için ön koşul.`,
      aleks && (R.aleksGirildi(profil) ? "ALEKS sonucun bunun ön koşulunu karşılıyor." : `ALEKS'ten ${aleks.slice(6)} ve üstü almana bağlı.`),
      not && `${not}.`,
    ].filter(Boolean).join(" ");
  }

  // ---------------------------------------------------------------- 8. Kayıtlar

  // Becerilerim: yalnızca senin kaydın. Zorluk, puan ve ders hesaplarına girmez.
  const HAZIR_BECERILER = ["Excel", "Python", "SQL", "R", "Tableau", "Power BI"];
  const BECERI_SEVIYELERI = { baslangic: "başlangıç", orta: "orta", ileri: "ileri" };
  const BECERI_KANITLARI = { yok: "yok", ders: "ders", sertifika: "sertifika", proje: "proje" };
  const BECERI_SINIRI = 30;

  /** İki ad aynı mı diye bakmak için: büyük küçük harf ve I, İ, ı, i ayrımı kalkar. */
  const beceriAnahtari = (ad) => ad.normalize("NFD").replace(/\u0307/g, "").replace(/ı/g, "i").toLowerCase();

  /** Tek bir beceriyi temizler. Adı, seviyesi ya da kanıtı bozuksa null döner. */
  function beceriAyikla(ham) {
    const kisalt = (x, kac) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, kac).trim() : "");
    const uygun = (liste, x) => typeof x === "string" && Object.hasOwn(liste, x);
    const ad = kisalt(ham.ad, 40);
    if (!ad || !uygun(BECERI_SEVIYELERI, ham.seviye) || !uygun(BECERI_KANITLARI, ham.kanit)) return null;
    return { ad, seviye: ham.seviye, kanit: ham.kanit, not: kisalt(ham.not, 120) };
  }

  /** Beceri ekler (sira null) ya da sıradakini değiştirir. Yeni listeyi ya da neden olmadığını döndürür. */
  function beceriKoy(beceriler, ham, sira = null) {
    const beceri = beceriAyikla(ham);
    if (!beceri) return { hata: "Becerinin adını seç ya da yaz." };
    const anahtar = beceriAnahtari(beceri.ad);
    if (beceriler.some((b, i) => i !== sira && beceriAnahtari(b.ad) === anahtar)) return { hata: "Bu beceri zaten listende." };
    if (sira === null && beceriler.length >= BECERI_SINIRI) return { hata: `En çok ${BECERI_SINIRI} beceri ekleyebilirsin.` };
    return { beceriler: sira === null ? [...beceriler, beceri] : beceriler.map((b, i) => (i === sira ? beceri : b)) };
  }

  // Çeyrek kapatma: kapattığın anın sayıları saklanır, sonra yeniden hesaplanmaz.
  // okullar: { kimlik: "d1 dersIzi veriIzi" }. İlk harf zorluk, rakam 1 ise zorunlu ders eksiği yok.
  const ZORLUK_KODU = { zor: "z", denk: "d", güvenli: "g", "şartı tutuyorsun": "s", "bilgi yok": "b", "notun girilince": "n" };
  const OKUL_HALI = /^[zdgsbn][01] [0-9a-z]{1,8} [0-9a-z]{1,8}$/;
  const OKUL_SINIRI = 300;

  /** Uzun bir bilgiyi kısa bir ize çevirir: bilgi aynıysa iz de aynıdır. */
  function iz(bilgi) {
    let sayi = 2166136261;
    for (const harf of JSON.stringify(bilgi)) sayi = Math.imul(sayi ^ harf.codePointAt(0), 16777619) >>> 0;
    return sayi.toString(36);
  }

  /** Bir programın o anki hâli. İzler yalnızca okulun verisinden çıkar; senin profilin izi değiştirmez. */
  function okulHali(p, profil, yol) {
    const dersler = p.sartlar.dersler.filter((d) => d.zorunlu).map((d) => [d.konu, yol.konular[d.konu].dersler])
      .sort((a, b) => a[0].localeCompare(b[0]));
    const { ortalama, sinav } = p.sartlar;
    // zorluk() hangi okul bilgilerine bakıyorsa burada da onlar durmalı.
    const veri = [p.bilgiler.prestij?.deger ?? null, ortalama.en_az, sinav.durum, sinav.en_az, p.sinif?.ortalama ?? null,
      p.sinif?.gre ?? null, p.kisi, dersler];
    const eksiksiz = eksikZorunlular(p, profil, yol).length ? 0 : 1;
    return `${ZORLUK_KODU[zorluk(p, profil, yol).etiket]}${eksiksiz} ${iz(dersler)} ${iz(veri)}`;
  }

  /** Bir çeyreği kapatırken saklanan kayıt. Sana kapalı programlar sayılmaz. */
  function kapanisKaydi(programlar, profil, yol, gun) {
    const okullar = Object.fromEntries(programlar.filter((p) => !p.engel).map((p) => [p.kimlik, okulHali(p, profil, yol)]));
    const say = (kod) => Object.values(okullar).filter((hal) => hal[0] === kod).length;
    const kredi = R.toplamKredi(profil, yol);
    // ALEKS kredisi hedefine bağlı olduğu için biten krediye katılmaz.
    return { gun, ortalama: profil.ortalama, biten: kredi.biten - kredi.aleks, staj: stajSayisi(profil), beceri: profil.beceriler.length,
      denk: say("d"), guvenli: say("g"), okullar };
  }

  /** Neyle karşılaştırılacak: daha önceki bir çeyreğin kaydı, yoksa bu çeyreğin eski kaydı. İkisi de yoksa null. */
  function oncekiKapanis(kapananlar, ad, yol) {
    const adlar = yol.donemler.map((d) => d.ad);
    const once = adlar.slice(0, adlar.indexOf(ad)).reverse().find((a) => Object.hasOwn(kapananlar, a));
    if (once) return { ad: once, kayit: kapananlar[once] };
    return Object.hasOwn(kapananlar, ad) ? { ad, kayit: kapananlar[ad] } : null;
  }

  /** Bundan sonra kapatılmış ilk çeyrek; yoksa null. Varsa bu çeyrek artık kapatılamaz: bugünün toplamı geçmişe yazılmasın. */
  function sonrakiKapanis(kapananlar, ad, yol) {
    const adlar = yol.donemler.map((d) => d.ad);
    return adlar.slice(adlar.indexOf(ad) + 1).find((a) => Object.hasOwn(kapananlar, a)) || null;
  }

  /** Yeni kaydı ekler. Okul listesi yalnızca son iki kapanışta durur: karşılaştırmaya o yeter, taşıma metni uzamaz. */
  function kapanisEkle(kapananlar, ad, kayit, yol) {
    const onceki = oncekiKapanis(kapananlar, ad, yol)?.ad;
    const eskiler = Object.entries(kapananlar).map(([a, k]) => [a, a === onceki ? k : { ...k, okullar: {} }]);
    return { ...Object.fromEntries(eskiler), [ad]: kayit };
  }

  /** İki kapanış arasındaki fark. Okulun verisi de değiştiyse nedeni ayrılamaz, fark "veri" listesine gider.
      İki kayıtta birden olmayan program karşılaştırılmaz. */
  function kapanisFarki(once, simdi) {
    const degisen = [];
    const tamamlanan = [];
    const veri = [];
    const zorlukAdi = (kod) => Object.keys(ZORLUK_KODU).find((ad) => ZORLUK_KODU[ad] === kod);
    for (const [kimlik, hal] of Object.entries(simdi.okullar)) {
      if (!Object.hasOwn(once.okullar, kimlik)) continue;
      const [eski, eskiDers, eskiVeri] = once.okullar[kimlik].split(" ");
      const [yeni, yeniDers, yeniVeri] = hal.split(" ");
      const fark = { kimlik, once: zorlukAdi(eski[0]), sonra: zorlukAdi(yeni[0]) };
      const zorlukDegisti = eski[0] !== yeni[0];
      const dersDegisti = eski[1] !== yeni[1];
      if (zorlukDegisti && eskiVeri === yeniVeri) degisen.push(fark);
      if (dersDegisti && yeni[1] === "1" && eskiDers === yeniDers) tamamlanan.push(kimlik);
      const zorlukVeriden = zorlukDegisti && eskiVeri !== yeniVeri;
      const dersVeriden = dersDegisti && eskiDers !== yeniDers;
      if (zorlukVeriden || dersVeriden) veri.push({ ...fark, zorlukVeriden, dersVeriden, eksik: yeni[1] === "0" });
    }
    const ikili = (alan) => (once[alan] === simdi[alan] ? null : [once[alan], simdi[alan]]);
    const ortalama = ikili("ortalama");
    const biten = ikili("biten");
    const staj = ikili("staj");
    const beceri = ikili("beceri");
    return { ortalama, biten, staj, beceri, degisen, tamamlanan, veri,
      ayni: !ortalama && !biten && !staj && !beceri && !degisen.length && !tamamlanan.length };
  }

  /** Kayıttaki kapananları ayıklar: bilinmeyen çeyrek ve bozuk satır atılır. */
  function kapananlarAyikla(ham, yol) {
    const nesne = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
    const tam = (x, enCok) => Number.isInteger(x) && x >= 0 && x <= enCok;
    const sonuc = {};
    for (const { ad } of yol.donemler.filter((d) => d.ders)) {
      if (!Object.hasOwn(nesne(ham), ad)) continue;
      const k = nesne(ham[ad]);
      const gunUygun = typeof k.gun === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k.gun) && !Number.isNaN(Date.parse(k.gun));
      const notUygun = k.ortalama === null || (typeof k.ortalama === "number" && k.ortalama >= 0 && k.ortalama <= 4);
      if (!gunUygun || !notUygun || !tam(k.biten, 600) || !tam(k.staj, 12) || !tam(k.beceri, BECERI_SINIRI)
        || !tam(k.denk, OKUL_SINIRI) || !tam(k.guvenli, OKUL_SINIRI)) continue;
      const okullar = Object.fromEntries(Object.entries(nesne(k.okullar))
        .filter(([kimlik, hal]) => kimlik.length < 80 && kimlik !== "__proto__" && typeof hal === "string" && OKUL_HALI.test(hal))
        .slice(0, OKUL_SINIRI));
      sonuc[ad] = { gun: k.gun, ortalama: k.ortalama, biten: k.biten, staj: k.staj, beceri: k.beceri, denk: k.denk, guvenli: k.guvenli, okullar };
    }
    return sonuc;
  }

  function bosProfil() {
    return { ortalama: null, hedef: null, gre: null, aleks: "76", minor: true, programlama: true, staj: 2, rota: {}, dersAdi: {}, ekKredi: {},
      tamam: {}, notlar: {}, stajlar: [], basvurular: {}, beceriler: [], kapananlar: {}, sonYedek: null, adimlar: {}, yildiz: [], agirlik: { ...AGIRLIK } };
  }

  /** Dışarıdan gelen kaydın yalnızca beklenen alanlarını alır, bozuk olanı boş bırakır. */
  function profilAyikla(ham, yol) {
    const profil = bosProfil();
    const nesne = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
    const aralik = (x, enAz, enCok) => typeof x === "number" && x >= enAz && x <= enCok;
    const isaretliler = (x, uygun) => Object.fromEntries(Object.entries(nesne(x))
      .filter(([ad, deger]) => deger === true && ad.length < 80 && ad !== "__proto__" && uygun(ad)));

    if (aralik(ham.ortalama, 0, 4)) profil.ortalama = ham.ortalama;
    if (aralik(ham.hedef, 2, 4)) profil.hedef = ham.hedef;
    if (aralik(ham.gre, 130, 170)) profil.gre = Math.round(ham.gre);
    Object.assign(profil, R.rotaAyikla(ham, yol));
    if (typeof ham.minor === "boolean") profil.minor = ham.minor;
    // Eski kayıtlarda (aleks alanı yok) programlama hep kapalı geliyordu, yani onu sen kapatmadın.
    if (typeof ham.programlama === "boolean" && (ham.programlama || "aleks" in ham)) profil.programlama = ham.programlama;
    if (aralik(ham.staj, 0, 2)) profil.staj = Math.round(ham.staj);
    profil.tamam = isaretliler(ham.tamam, (kod) => Object.hasOwn(yol.dersler, kod));
    profil.adimlar = isaretliler(ham.adimlar, () => true);
    profil.notlar = Object.fromEntries(Object.entries(nesne(ham.notlar))
      .filter(([kod, harf]) => Object.hasOwn(yol.dersler, kod) && typeof harf === "string" && Object.hasOwn(HARFLER, harf)));
    if (Array.isArray(ham.stajlar)) {
      profil.stajlar = ham.stajlar.map(nesne)
        .filter((s) => typeof s.alan === "string" && Object.hasOwn(STAJ_ALANLARI, s.alan) && aralik(s.ay, 1, 24)).slice(0, 12)
        .map((s) => ({ alan: s.alan, ay: Math.round(s.ay), ad: typeof s.ad === "string" ? s.ad.slice(0, 60) : "" }));
    }
    profil.basvurular = Object.fromEntries(Object.entries(nesne(ham.basvurular))
      .filter(([k, durum]) => /^[a-z0-9-]{1,60}$/.test(k) && typeof durum === "string" && Object.hasOwn(STAJ_DURUMLARI, durum)).slice(0, 80));
    if (Array.isArray(ham.beceriler)) {
      // Bozuk, tekrar eden ya da sınırı aşan satır atılır.
      for (const satir of ham.beceriler) profil.beceriler = beceriKoy(profil.beceriler, nesne(satir)).beceriler || profil.beceriler;
    }
    profil.kapananlar = kapananlarAyikla(ham.kapananlar, yol);
    profil.sonYedek = sonYedekAyikla(ham.sonYedek);
    if (Array.isArray(ham.yildiz)) profil.yildiz = [...new Set(ham.yildiz.filter((k) => typeof k === "string" && k.length < 80))];
    for (const ad of Object.keys(AGIRLIK)) {
      if (aralik(nesne(ham.agirlik)[ad], 0, 100)) profil.agirlik[ad] = Math.round(ham.agirlik[ad]);
    }
    return profil;
  }

  /** Tarayıcıda saklanan metni profile çevirir. Bozuksa boş profil döner, hata vermez. */
  function kayitOku(metin, yol) {
    try {
      const ham = JSON.parse(metin);
      return ham && typeof ham === "object" && !Array.isArray(ham) ? profilAyikla(ham, yol) : bosProfil();
    } catch {
      return bosProfil();
    }
  }

  /** Saklanan bir metin var ama profile çevrilemiyor mu? Hiç kayıt yoksa false. */
  function kayitBozuk(metin, yol) {
    if (!metin) return false;
    try {
      const ham = JSON.parse(metin);
      if (!ham || typeof ham !== "object" || Array.isArray(ham)) return true;
      profilAyikla(ham, yol);
      return false;
    } catch {
      return true;
    }
  }

  /** Kaydı öbür cihaza yapıştırılacak metne çevirir. */
  function tasiYaz(profil) {
    const baytlar = new TextEncoder().encode(JSON.stringify(profil));
    return `MP1:${btoa(Array.from(baytlar, (bayt) => String.fromCharCode(bayt)).join(""))}`;
  }

  /** Yapıştırılan metni profile çevirir. Metin bozuksa hata verir; eldeki kayda dokunulmaz. */
  function tasiOku(metin, yol) {
    const temiz = String(metin).replace(/\s+/g, "");
    try {
      if (!temiz.startsWith("MP1:")) throw new Error();
      const baytlar = Uint8Array.from(atob(temiz.slice(4)), (harf) => harf.charCodeAt(0));
      const ham = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(baytlar));
      if (!ham || typeof ham !== "object" || Array.isArray(ham)) throw new Error();
      return profilAyikla(ham, yol);
    } catch {
      throw new Error("Bu metin okunamadı. Öbür cihazdaki metnin tamamını kopyaladığından emin ol.");
    }
  }

  // Yedek: taşıma metninin dosya hâli. İkinci bir biçim yok.
  const YEDEK_SINIRI = 1024 * 1024;       // bayt; gerçek bir yedek bunun çok altında kalır

  /** Dosya adında yalnızca portalın adı ve tarih var. */
  const yedekAdi = (gun) => `master-portali-yedek-${gun}.txt`;

  /** Kapanan her çeyreğin kısa izi. Okul listesi sonradan boşaltıldığı için ize katılmaz. */
  const kapanisIzleri = (kapananlar) => Object.entries(kapananlar)
    .map(([ad, k]) => iz([ad, k.gun, k.ortalama, k.biten, k.staj, k.beceri, k.denk, k.guvenli]));

  /** Yedek alınırken profilin alacağı hâl. Dosyaya da bu yazılır, geri yükleyince aynısı gelir. */
  function yedekKaydi(profil, gun) {
    return { ...profil, sonYedek: { gun, kapanislar: kapanisIzleri(profil.kapananlar) } };
  }

  /** Son yedekte olmayan bir kapanış var mı? Kapatmayı geri almak yeni yedek istemez. */
  function yedekEski(profil) {
    const yedekte = profil.sonYedek?.kapanislar || [];
    return kapanisIzleri(profil.kapananlar).some((i) => !yedekte.includes(i));
  }

  /** Tarihi bozuk olan kayıt atılır. */
  function sonYedekAyikla(ham) {
    if (!ham || typeof ham.gun !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(ham.gun) || Number.isNaN(Date.parse(ham.gun))) return null;
    const izler = Array.isArray(ham.kapanislar) ? ham.kapanislar : [];
    return { gun: ham.gun, kapanislar: izler.filter((i) => typeof i === "string" && /^[0-9a-z]{1,8}$/.test(i)).slice(0, 40) };
  }

  /** Dosyanın içini profile çevirir. Olmazsa nedenini söyleyen hata verir. */
  function yedekOku(metin, yol) {
    const temiz = String(metin).replace(/\s+/g, "");
    if (!temiz) throw new Error("Dosya boş.");
    if (!temiz.startsWith("MP1:")) throw new Error("Bu dosya portalın yedeği değil.");
    try {
      return tasiOku(temiz, yol);
    } catch {
      throw new Error("Yedek dosyası bozuk ya da yarım kalmış.");
    }
  }

  /** Geri yüklemeden önce gösterilen sayılar. F alınan ders bitmiş sayılmaz. */
  function yedekOzeti(profil) {
    return { ceyrek: Object.keys(profil.kapananlar).length, ders: Object.keys(profil.tamam).filter((kod) => dersBitti(profil, kod)).length,
      gun: profil.sonYedek?.gun || null };
  }

  /** İlk kapanıştan son kapanışa kadar bütün ders çeyrekleri. Kapatılmayanın kaydı null. */
  function gelisimSatirlari(kapananlar, yol) {
    const adlar = yol.donemler.filter((d) => d.ders).map((d) => d.ad);
    const kapali = adlar.flatMap((ad, sira) => (Object.hasOwn(kapananlar, ad) ? [sira] : []));
    if (!kapali.length) return [];
    return adlar.slice(kapali[0], kapali.at(-1) + 1).map((ad) => ({ ad, kayit: Object.hasOwn(kapananlar, ad) ? kapananlar[ad] : null }));
  }

  // ---------------------------------------------------------------- 9. Bugün

  /** Takvimde neredesin ve şimdi en çok üç iş ne? Sayfaya dokunmaz.
      Sıra: 1) bitmiş, kapatılmamış son çeyrek  2) yedek  3) süren çeyreğin dersleri
      4) dönemin yapılacakları (yol.json sırasıyla)  5) sıradaki çeyreğin rotası  6) seni ilerletenler. */
  function bugunDurumu(programlar, profil, yol, bugun) {
    const gunluYol = yol.bugun === bugun ? yol : { ...yol, bugun };
    const ceyrekler = R.donemler(profil, gunluYol);
    const sira = ceyrekler.findIndex((d) => d.ad === R.simdikiDonem(gunluYol, bugun));      // takvim başlamadıysa -1
    const simdiki = ceyrekler[sira] || null;
    const son = ceyrekler.at(-1);
    // Son ders günü yazmayan çeyrek, sonraki dönem başlayınca ya da mezuniyeti işaretleyince bitmiş sayılır.
    const bitti = (d, i) => (d.son_ders ? bugun > d.son_ders : i < sira || (i === sira && Boolean(profil.adimlar.mezuniyet)));
    const kapali = (d) => Object.hasOwn(profil.kapananlar, d.ad);
    const takvimBitti = son.baslar <= bugun;
    const mezun = takvimBitti || Boolean(profil.adimlar.mezuniyet);
    const durum = takvimBitti ? "takvim-bitti" : mezun ? "mezun" : !simdiki?.ders ? "okuldan-once"
      : bitti(simdiki, sira) ? "ara" : "ceyrek";
    const sonraki = ceyrekler.slice(sira + 1).find((d) => d.ders) || null;

    const isler = [];
    const ekle = (anahtar, baslik, neden, adres) => isler.push({ anahtar, baslik, neden, adres });
    const kisalar = (dersler) => dersler.map((d) => d.kisa).join(", ");

    // 1. Yalnızca sonuncusu: kapanışa bugünün sayıları yazılır, çok eski çeyreğe yazılırsa Gelişimim yanıltır.
    const acikKalanlar = ceyrekler.filter((d, i) => d.ders && bitti(d, i) && !kapali(d)
      && !sonrakiKapanis(profil.kapananlar, d.ad, yol) && !(d.istege_bagli && !d.dersler.length));
    const acikKalan = acikKalanlar.at(-1);
    if (acikKalan) {
      ekle(`kapat:${acikKalan.ad}`, `${acikKalan.ad} çeyreğini kapat`, acikKalanlar.length > 1
        ? `Bu çeyrek bitti. Kapatmadığın daha eski çeyrek de var (${acikKalanlar.slice(0, -1).map((d) => d.ad).join(", ")}); kapatmak istersen önce onu kapat, sonra kapatılamaz.`
        : "Bu çeyrek bitti. Notlarını gir, neyin değiştiğini gör.", `#ceyrek/${encodeURIComponent(acikKalan.ad)}`);
    }

    // 2. Yedek
    if (yedekEski(profil)) ekle("yedek", "Yeni bir yedek indir", profil.sonYedek ? "Son yedekten sonra çeyrek kapattın." : "Kapattığın çeyrek var ama hiç yedeğin yok.", "#profilim/yedek");

    // 3. Süren çeyreğin dersleri
    if (durum === "ceyrek" && simdiki.basladi && !kapali(simdiki)) {
      const kalan = simdiki.dersler.filter((d) => !d.bitti);
      if (kalan.length) {
        ekle("dersler", `${simdiki.ad} derslerine bak`, `Rotanda bu çeyrek için bitmemiş ${kalan.length} ders var: ${kisalar(kalan)}.`, "#yol");
      } else if (!simdiki.dersler.length && !simdiki.istege_bagli) {
        ekle("dersler", "Bu çeyrekte aldığın dersleri rotana ekle", `${simdiki.ad} başladı ama rotanda bu çeyrek için ders yok.`, "#yol");
      }
    }

    // 4. Dönemin yapılacakları. Profilinden bittiği belli olanlar çıkmaz.
    const staj = stajSayisi(profil);
    const yapildi = { "sinav-calis": profil.gre !== null, sinav: profil.gre !== null,
      "staj-basvuru-2029": staj >= 1, "staj-2029": staj >= 1, "staj-basvuru-2030": staj >= 2, "staj-2030": staj >= 2 };
    const donem = ceyrekler[Math.max(sira, 0)];
    if (!takvimBitti) {
      // Günü geçen iş ve "Seçenek:" diye yazılan iş (not şartı olan) çıkmaz. Günü iki haftadan yakın olan öne geçer.
      const yakin = (x) => Boolean(x.gun) && new Date(x.gun) - new Date(bugun) <= 14 * 86400000;
      const kalan = donem.isler.filter((x) => !x.bitti && !yapildi[x.id] && !x.en_az_ortalama && !(x.gun && x.gun < bugun));
      for (const is of [...kalan.filter(yakin), ...kalan.filter((x) => !yakin(x))]) {
        ekle(`is:${is.id}`, is.ad, is.ayrinti || `Yol haritanda ${donem.ad} yapılacakları arasında duruyor.`, "#yol");
      }
    }

    // 5. Planlanacak çeyrek: ilk dersi geçmediyse bu çeyrek, yoksa sıradaki.
    if (!mezun) {
      const hedef = durum === "ceyrek" && !simdiki.basladi && !simdiki.istege_bagli ? simdiki
        : ceyrekler.slice(sira + 1).find((d) => d.ders && !d.istege_bagli);
      if (hedef && !kapali(hedef) && hedef.oneriler.length && hedef.kredi < yol.kurallar.tam_zamanli) {
        ekle(`rota:${hedef.ad}`, `${hedef.ad} için rotana bak`, `Rotana bak, şunlar öneriliyor: ${kisalar(hedef.oneriler)}.`, "#yol");
      }
    }

    // 6. Seni ilerletenler, yalnızca derslerin başvuruya yetiştiği döneme kadar.
    // GRE takvimdeki yapılacaklardan gelir. Not da hedef de yoksa örnek ortalamadan iş çıkarılmaz.
    if (!mezun && sira <= ceyrekler.findIndex((d) => d.ad === yol.kurallar.basvurudan_once)) {
      for (const x of ilerleten(programlar, profil, yol)) {
        if (x.id === "sinav" || (x.id === "ortalama" && !gecerliNot(profil))) continue;
        ekle(`ilerlet:${x.id}`, x.baslik, x.neden, x.id === "ortalama" ? "#profilim" : "#yol");
      }
    }

    return { durum, simdiki, sonraki, son, isler: isler.slice(0, 3) };
  }

  return { sayiYaz, notYaz, sureYaz, paraYaz, tarihYaz, oranYaz, ekli, AGIRLIK, HARFLER, STAJ_ALANLARI, STAJ_DURUMLARI, acikStajlar, ORNEK_HEDEF, TUR_ADI, dolar, olculer, puan,
    konuDurumu, dersOrtalamasi, gecerliNot, stajSayisi, eksikZorunlular, isaretle, enAzSinav, zorluk, seninTarihin, girisYolu, ozet,
    ortakEksikler, dene, garantiSirala, nedenler, oner, yillikUcret, ilerleten, dersNedeni, bosProfil, kayitOku, kayitBozuk, tasiYaz, tasiOku,
    HAZIR_BECERILER, BECERI_SEVIYELERI, BECERI_KANITLARI, BECERI_SINIRI, beceriAnahtari, beceriKoy,
    kapanisKaydi, oncekiKapanis, sonrakiKapanis, kapanisEkle, kapanisFarki,
    YEDEK_SINIRI, yedekAdi, yedekKaydi, yedekEski, yedekOku, yedekOzeti, gelisimSatirlari, bugunDurumu };
});
