/* Master portalının ekranları. Her ekran bir işlevdir: uygulamayı (u) alır, sayfaya konacak parçayı döndürür.

     u.portal    veri/portal.js'ten gelen her şey (programlar, yol haritası, kurlar)
     u.profil    cihazda duran kayıtların (ortalama, işaretler, yıldızlar)
     u.gorunum   süzgeç ve sıralama gibi geçici seçimler
     u.degistir({ minor: true })   kaydı değiştirir ve ekranı yeniden çizer

   Okullardan gelen yazı sayfaya yalnızca yazı olarak girer, hiçbir zaman kod olarak çalışmaz.
   data-anahtar: ekran yeniden çizilince klavye odağının dönebilmesi için her düğmenin değişmeyen adı.
   data-yedek: o düğme artık yoksa odağın gideceği yer.

   İçindekiler
     1. Parçalar        : yazı, link, logo, yıldız, etiket
     2. Okullar         : hedef ve garanti listeleri, süzgeç, ağırlıklar
     3. İstediklerim, karşılaştırma
     4. Okul ayrıntısı  : destek, sayılar, kimler alınıyor, giriş yolu, şartlar, çalışma izni
     5. Profilim        : not, stajlar ve staj takibi, dersler, sana öneriler, kayıtlarımı taşı
     6. Yol haritam     : hedeflerim, çeyrek çeyrek rotam, almam gerekenler, çeyreği kapat
     7. Şöyle olursa
     8. Değişenler                                                                                       */
window.Ekranlar = (function () {
  "use strict";
  const H = window.Hesap;
  const R = window.Rota;

  // ---------------------------------------------------------------- 1. Parçalar

  /** Sayfa parçası üretir: e("p", { class: "s" }, "yazı", başkaParça). "on" ile başlayan özellik olaydır. */
  function e(ad, ozellikler, ...icindekiler) {
    const oge = document.createElement(ad);
    for (const [ozellik, deger] of Object.entries(ozellikler || {})) {
      if (deger === false || deger === null || deger === undefined) continue;
      if (ozellik.startsWith("on")) oge.addEventListener(ozellik.slice(2), deger);
      else oge.setAttribute(ozellik, deger === true ? "" : deger);
    }
    oge.append(...icindekiler.flat(3).filter((x) => x !== false && x !== null && x !== undefined && x !== ""));
    return oge;
  }

  const gizli = (yazi) => e("span", { class: "gizli" }, yazi);          // yalnızca ekran okuyucuya
  const hap = (yazi, renk) => e("i", { class: `hap ${renk}` }, yazi);
  const buyukHarfle = (yazi) => yazi.charAt(0).toLocaleUpperCase("tr") + yazi.slice(1);
  const dugme = (yazi, tikla, ozellikler) => e("button", { type: "button", class: "dugme", onclick: tikla, ...ozellikler }, yazi);

  /** Açılıp kapanan bölüm. Ekran yeniden çizilince açık olan açık kalır. */
  function acilir(u, anahtar, ozet, ...icerik) {
    const { acik } = u.gorunum;
    return e("details", { open: acik.has(anahtar), ontoggle: (olay) => acik[olay.target.open ? "add" : "delete"](anahtar) },
      e("summary", { "data-anahtar": `acilir:${anahtar}` }, ozet), icerik);
  }

  /** Değişikliği kaydeder, altta geri alma düğmesiyle haber verir. */
  function geriAlinabilir(u, yeni, yazi) {
    const once = u.profil;
    u.degistir(yeni);
    u.bildir(yazi, () => u.degistir(once));
  }

  /** Başka siteye link. Yalnızca https adresleri link olur. */
  function dis(adres, yazi) {
    if (!/^https:\/\//.test(adres || "")) return yazi;
    return e("a", { href: adres, target: "_blank", rel: "noopener noreferrer" }, yazi, gizli(" (yeni sekmede açılır)"));
  }

  const siteAdi = (adres) => new URL(adres).hostname.replace(/^www\d?\./, "");
  const kaynakLinki = (adres) => dis(adres, siteAdi(adres));

  function simge(yol, boy) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [ad, deger] of Object.entries({ viewBox: "0 0 24 24", width: boy, height: boy, "aria-hidden": "true" })) {
      svg.setAttribute(ad, deger);
    }
    const cizgi = document.createElementNS(svg.namespaceURI, "path");
    cizgi.setAttribute("d", yol);
    svg.append(cizgi);
    return svg;
  }

  const YILDIZ = "M12 3.4l2.65 5.4 5.95.85-4.3 4.2 1 5.9L12 16.95 6.7 19.75l1-5.9-4.3-4.2 5.95-.85z";
  const GERI = "M15 5l-7 7 7 7";

  /** Bugün'den gelindiyse geri bağlantısı Bugün'e döner. u.gorunum.donus uygulama.js'te tutulur. */
  function geriBaglantisi(u, yer, adres, ad, anahtar) {
    const bugune = u.gorunum.donus?.[yer];
    return e("a", { class: "geri", href: bugune ? "#bugun" : adres, "data-anahtar": anahtar }, simge(GERI, 20), bugune ? "Bugün" : ad);
  }

  /** Okulun logosu. Logo yoksa ya da açılmazsa baş harfleri görünür. */
  function logo(p, buyuk) {
    const kutu = e("span", { class: buyuk ? "logo buyuk" : "logo", "aria-hidden": "true" });
    const harfler = () => kutu.replaceChildren(p.okul.split(" ").map((s) => s[0]).filter((h) => /\p{Lu}/u.test(h)).slice(0, 2).join(""));
    if (p.logo) kutu.append(e("img", { src: `logolar/${p.logo}`, alt: "", loading: "lazy", onerror: harfler }));
    else harfler();
    return kutu;
  }

  function yildiz(u, p) {
    const secili = u.profil.yildiz.includes(p.kimlik);
    return e("button", { type: "button", class: "yildiz", "aria-pressed": String(secili), "data-anahtar": `yildiz:${p.kimlik}`,
      "aria-label": `${p.okul}, ${p.program}: istediklerimde`, title: secili ? "İstediklerimden çıkar" : "İstediklerime ekle",
      onclick: () => u.yildizla(p) }, simge(YILDIZ, 24));
  }

  const ZORLUK_RENGI = { zor: "sari", denk: "mavi", güvenli: "yesil", "uygun değil": "sari" };
  const zorlukHapi = (zorluk) => hap(zorluk.etiket, ZORLUK_RENGI[zorluk.etiket] || "gri");
  const zorluguBelli = (zorluk) => zorluk.etiket in ZORLUK_RENGI;      // "bilgi yok" gibi etiketler telefonda yer tutmasın

  /** Bütün ağırlıklar 0 ise hiçbir programa puan verilemez; "yok" yerine bunu söyleriz. */
  const agirliksiz = (u) => Object.values(u.profil.agirlik).every((a) => a === 0);
  const puanYok = (u, yoksa) => (agirliksiz(u) ? "ağırlıklar 0" : yoksa);

  /** Bir programın listede gereken hesapları. */
  function hazirla(u, p) {
    return { p, puan: H.puan(p, u.profil.agirlik, u.portal.kurlar), zorluk: H.zorluk(p, u.profil, u.portal.yol) };
  }

  /** Listelerde bütün ücretler dolarla: "62.955 $" ya da çevrildiyse "≈ 65.200 $". */
  function dolarla(bilgi, kurlar) {
    if (!bilgi) return "bilinmiyor";
    if (H.yillikUcret(bilgi)) return `${dolarla({ deger: bilgi.deger }, kurlar)} (yıllık)`;
    const tutar = H.dolar(bilgi, kurlar);
    if (tutar === 0) return H.paraYaz("0 USD");
    if (tutar === null || bilgi.deger.endsWith("USD")) return H.paraYaz(bilgi.deger);
    return `≈\u00a0${H.paraYaz(`${Math.round(tutar / 100) * 100} USD`)}`;
  }

  const gecti = (u, tarih) => tarih < u.bugun;
  const sonTarihYaz = (u, bilgi) => (bilgi ? H.tarihYaz(bilgi.deger) + (gecti(u, bilgi.deger) ? " (geçti)" : "") : "yok");

  // Listelerde senin başvuru yılına taşınmış tarih yazar. Okulun yazdığı tarih değil, tahmindir.
  const seninSonTarih = (bilgi) => H.tarihYaz(H.seninTarihin(bilgi.deger));

  /** Kontrol bekleyen ya da eskimiş olabilecek değerin yanındaki küçük işaret. */
  const ISARET_YAZISI = { kontrol: "kontrol bekliyor", eski: "eski olabilir" };
  const isaret = (bilgi) => ISARET_YAZISI[bilgi?.durum] && e("span", { class: "isaret sari", title: `Bu değer ${ISARET_YAZISI[bilgi.durum]}` },
    e("span", { "aria-hidden": "true" }, "!"), gizli(` (${ISARET_YAZISI[bilgi.durum]})`));

  /** Tarihin hangi başvuru turu ya da burs için olduğu: "2027 girişi, 2. tur" -> "2. tur". Yazmıyorsa boş. */
  const turu = (bilgi) => bilgi.yil?.match(/girişi[,;] (?!son tarih$)(.+)$/)?.[1] || "";
  const tahminYaz = (bilgi) => `${seninSonTarih(bilgi)} (${["tahmin", turu(bilgi)].filter(Boolean).join(", ")})`;

  const sonTarihHucresi = ({ p }) => {
    const tarih = p.bilgiler.son_tarih;
    return tarih ? [seninSonTarih(tarih), isaret(tarih), e("small", null, ["tahmin", turu(tarih)].filter(Boolean).join(", "))] : e("span", { class: "s" }, "bilinmiyor");
  };

  /** QS sırasının hangi listeden olduğu: "QS iş analitiği" -> "iş analitiği". Veride yoksa boş. */
  const qsListesi = (p) => p.siralama?.replace(/^QS /, "") || "";
  const qsAlani = (p) => (qsListesi(p) ? ` (${qsListesi(p)})` : "");

  /** Dolara çevrilen ücretlerin hangi günün kuruyla çevrildiği. Kur yoksa bir şey yazmaz. */
  function kurNotu(u) {
    const { kurlar, kur_kaynagi } = u.portal;
    return kurlar?.tarih && e("p", { class: "aciklama" }, `≈ işaretli ücretler ${H.tarihYaz(kurlar.tarih)} tarihli kurla dolara çevrildi.`,
      kur_kaynagi && [" Kur kaynağı: ", kaynakLinki(kur_kaynagi), "."]);
  }

  // Bilginin yaşı. Python tarafında da sınır aynı: 13 ay.
  const ESKI_GUN = 395;
  const sartlarEski = (u, p) => (new Date(u.bugun) - new Date(p.sartlar.bakildi)) / 86400000 > ESKI_GUN;

  const eskiHapi = (u, p) => sartlarEski(u, p) && e("p", null, hap("şartlar eski, yeniden bak", "sari"));

  /** Program sayfasının başında: neye yeniden bakmak gerekiyor, ne eksik. Her şey tamsa bir şey yazmaz. */
  function kontrolNotu(u, p) {
    const { ucret, son_tarih } = p.bilgiler;
    const eski = [
      sartlarEski(u, p) && "başvuru şartlarına 13 aydan uzun süre önce bakıldı",
      Object.values(p.bilgiler).some((b) => b.durum !== "tamam") && "bazı sayılar eski ya da kontrol bekliyor",
      son_tarih && gecti(u, son_tarih.deger) && "yazan son başvuru günü geçti, yenisine bak",
      p.destek?.son_tarih && gecti(u, p.destek.son_tarih) && "yazan destek günü geçti, yenisine bak",
    ].filter(Boolean);
    const eksik = [!ucret && "ücret", !son_tarih && "son başvuru günü"].filter(Boolean);
    return [
      eski.length > 0 && e("p", { class: "uyari" }, e("b", null, "Yeniden kontrol et: "), `${eski.join("; ")}.`),
      eksik.length > 0 && e("p", { class: "aciklama" }, `Eksik bilgi: ${eksik.join(" ve ")}. Başvurmadan önce okula sor.`),
    ];
  }

  // ---------------------------------------------------------------- 2. Okullar

  const BOLUMLER = { hedef: "Hedef", garanti: "Garanti", diger: "Diğer", yaz: "Yazın", ulkeler: "Ülkeler", istediklerim: "İstediklerim" };
  const ALANLAR = { is_analitigi: "İş analitiği", veri_bilimi: "Veri bilimi", finans: "Finans", istatistik: "İstatistik",
    ekonomi: "Ekonomi", isletme: "İşletme (MBA)" };
  const DESTEK = { yazili: ["yazılı garanti", "yesil"], cogu: ["çoğu alıyor", "mavi"], sinirli: ["sınırlı sayıda", "gri"] };
  const AGIRLIKLAR = { ise_girme: ["İşe girme oranı"], prestij: ["Prestij"], ucret: ["Ücret", "Ucuz olan daha çok puan alır."],
    uygunluk: ["Ülke ve çalışma izni", "Sabit puan: ABD'de STEM program 100; ABD'de STEM olmayan ya da STEM olduğu yazmayan 70; İngiltere, İrlanda ve Kanada 60; diğer Avrupa ülkeleri 30."] };

  // Listenin sıralanabildiği bilgiler. azalan: büyük olan üstte.
  const SIRALAMA = {
    puan: { ad: "Puan", azalan: true, deger: (s) => s.puan.puan },
    ucret: { ad: "Ücret", deger: (s, u) => H.dolar(s.p.bilgiler.ucret, u.portal.kurlar) },
    prestij: { ad: "Prestij", deger: (s) => (s.p.bilgiler.prestij ? Number(s.p.bilgiler.prestij.deger) : null) },
    ise_girme: { ad: "İşe girme", azalan: true, deger: (s) => (s.p.bilgiler.ise_girme ? parseFloat(s.p.bilgiler.ise_girme.deger) : null) },
    son_tarih: { ad: "Son tarih", deger: (s) => (s.p.bilgiler.son_tarih ? H.seninTarihin(s.p.bilgiler.son_tarih.deger) : null) },
    okul: { ad: "Okul", deger: (s) => s.p.okul },
    baslangic: { ad: "Başlangıç", deger: (s) => s.p.baslangic?.ay ?? null },      // yalnızca "Yazın" bölümünde
  };

  function sirala(satirlar, secim, u) {
    const { deger, azalan } = SIRALAMA[secim.sira];
    const yon = Boolean(azalan) === secim.ters ? 1 : -1;
    const ada = (a, b) => a.p.okul.localeCompare(b.p.okul, "tr");
    return [...satirlar].sort((a, b) => {
      const [x, y] = [deger(a, u), deger(b, u)];
      if (x === null || y === null) return (x === null) - (y === null) || ada(a, b);     // bilgisi olmayan hep sonda
      return yon * (typeof x === "string" ? x.localeCompare(y, "tr") : x - y) || ada(a, b);
    });
  }

  /** Aramada büyük harf, nokta ve şapka fark etmesin: "Zürih" ile "zurih" aynı. */
  const sade = (yazi) => yazi.replace(/[İIı]/g, "i").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const ulkeUyar = (p, ulke) => !ulke || p.ulke === ulke || (ulke === "Avrupa" && p.ulke === "İrlanda");

  /** "Yazın" ayrı bir liste değil: üç listeden, yazın başladığını okulun yazdığı programlar. */
  const bolumde = (p, bolum) => (bolum === "yaz" ? Boolean(p.baslangic) : p.liste === bolum);

  /** Yazın bölümünün üstünde: F-1 ile mezuniyetten master'a geçiş süresi. */
  function f1Kutusu({ f1_gecis: f1 }) {
    return e("section", { class: "panel f1" }, e("h2", null, "Master'a ne zaman başlamalısın?"), e("p", null, f1.ozet),
      e("details", null, e("summary", null, "Ne yapman gerekiyor?"), e("ul", { class: "notlar" }, f1.maddeler.map((m) => e("li", null, m))),
        e("p", { class: "aciklama" }, f1.not, " Kaynak: ", dis(f1.kaynak, "F-1 yönetmeliği"), ", ", dis(f1.iptal, "iptal duyurusu"), `. Son kontrol: ${H.tarihYaz(f1.bakildi)}.`)));
  }

  function okullar(u, bolum) {
    const sayilar = { hedef: 0, garanti: 0, diger: 0, yaz: u.programlar.filter((p) => p.baslangic).length,
      ulkeler: Object.keys(u.portal.izin.ulkeler).length, istediklerim: u.yildizlilar().length };
    for (const p of u.programlar) sayilar[p.liste] += 1;
    const liste = e("div");
    const doldur = () => liste.replaceChildren(...(bolum === "istediklerim" ? istediklerim(u) : programListesi(u, bolum)));
    if (bolum !== "ulkeler") doldur();
    return e("div", null,
      e("div", { class: "baslik" }, e("h1", null, "Okullar"),
        bolum === "hedef" && dugme("Ağırlıklar", () => { u.gorunum.agirlikAcik = !u.gorunum.agirlikAcik; u.ciz(); },
          { "aria-expanded": String(u.gorunum.agirlikAcik), "data-anahtar": "agirliklar" })),
      e("nav", { class: "bolumler", "aria-label": "Listeler" }, Object.entries(BOLUMLER).map(([anahtar, ad]) => e("a",
        { href: `#okullar/${anahtar}`, "aria-current": anahtar === bolum && "page" }, ad, " ", e("span", null, sayilar[anahtar])))),
      bolum === "hedef" && u.gorunum.agirlikAcik && agirlikPaneli(u, doldur),
      bolum === "hedef" && agirliksiz(u) && e("p", { class: "uyari" }, "Bütün ağırlıklar 0 olduğu için puan hesaplanmıyor. Puan görmek için Ağırlıklar'dan en az birini artır."),
      bolum === "garanti" && e("p", { class: "aciklama" }, "Garanti olan destek, kabul değil. Önce desteği kesin olan, sonra cebinden az çıkan."),
      bolum === "diger" && e("p", { class: "aciklama" }, "Öbür programlar. QS sırası bulunmadığı ya da henüz bakılmadığı için puan hesaplanmıyor. Önerilere yalnızca yazın başlayanlar giriyor."),
      bolum === "yaz" && f1Kutusu(u.portal.izin),
      bolum === "yaz" && e("p", { class: "aciklama" }, "Haziran ya da temmuzda, kampüste başlayan programlar. Öbür listelerdekiler de burada görünür. Başlangıcını okul yazmıyorsa program burada yok."),
      bolum === "hedef" && !H.gecerliNot(u.profil) && e("p", { class: "aciklama" }, "Hangisinin sana zor, hangisinin denk olduğunu görmek için ",
        e("a", { href: "#profilim" }, "Profilim"), " ekranına notunu ya da hedefini gir."),
      bolum === "ulkeler" ? ulkeler(u) : [bolum !== "istediklerim" && suzgec(u, bolum, doldur), liste]);
  }

  // Ülkeler bölümünün sıralamaları. Her biri bir ülke için büyük olanın üstte durduğu sayıları verir; ilki eşitse sonrakine bakılır.
  const kacTane = (kalma, deger) => Object.values(kalma.kolaylik).filter((k) => k === deger).length;
  const ULKE_SIRASI = {
    kolaylik: ["Kalması kolay", (k) => [kacTane(k, true), k.oecd]],
    maas: ["Maaşı yüksek", (k) => [k.oecd]],
    izin: ["İzni uzun", (k) => [k.mezun_ay, kacTane(k, true)]],
  };

  function ulkeleriSirala(izin, sira) {
    const olc = ULKE_SIRASI[sira][1];
    return Object.entries(izin.ulkeler).filter(([, ulke]) => ulke.kalma).sort(([, a], [, b]) => {
      const [x, y] = [olc(a.kalma), olc(b.kalma)];
      const fark = x.findIndex((sayi, i) => sayi !== y[i]);
      return fark < 0 ? 0 : y[fark] - x[fark];
    });
  }

  /** Mezun olduktan sonra kalmak: iş izni, maaş, kalıcı oturum. Puan yok; tutan ölçütler sayılır. */
  function ulkeler(u) {
    const { izin } = u.portal;
    const { olcutler, maas, is_bulma, bakildi } = izin.karsilastirma;
    const sira = u.gorunum.ulkeSirasi || "kolaylik";
    const sayi = Object.keys(olcutler).length;
    const yalnizIzin = Object.entries(izin.ulkeler).filter(([, ulke]) => !ulke.kalma);
    return e("div", { class: "ulkeler" },
      e("section", { class: "panel f1" }, e("h2", null, "Mezun olunca hangi ülkede kalmak daha kolay?"),
        e("p", null, `Aşağıdaki ${sayi} ölçütten kaçı tutuyorsa ülke o kadar üstte. Sayı eşitse ortalama maaşı yüksek olan önce gelir.`),
        e("ul", { class: "notlar" }, Object.values(olcutler).map((yazi) => e("li", null, yazi))),
        e("p", { class: "aciklama" }, `Bugünkü kurallar, ${H.tarihYaz(bakildi)} günü bakıldı. Sen mezun olana kadar değişebilir; başvurudan önce yeniden bak.`)),
      e("div", { class: "cipler", role: "group", "aria-label": "Sıralama" }, Object.entries(ULKE_SIRASI).map(([anahtar, [ad]]) => e("button", {
        type: "button", "aria-pressed": String(sira === anahtar), "data-anahtar": `ulkeler:sira:${anahtar}`,
        onclick: () => { u.gorunum.ulkeSirasi = anahtar; u.ciz(); } }, ad))),
      e("div", { class: "ulke-listesi" }, ulkeleriSirala(izin, sira).map(([ad, ulke]) => ulkeKarti(u, ad, ulke, olcutler))),
      yalnizIzin.length > 0 && e("section", { class: "panel" }, e("h2", null, "Yalnızca mezuniyet iznine bakılan ülkeler"),
        e("p", { class: "aciklama" }, "Maaş, oturum ve vatandaşlık kurallarına henüz bakılmadı; bu yüzden üstteki sıralamada yoklar."),
        e("ul", { class: "notlar" }, yalnizIzin.map(([ad, ulke]) => e("li", null, e("b", null, ad), `: ${ulke.ozet} `, e("small", null, "Kaynak: ", kaynakLinki(ulke.kaynak)))))),
      e("p", { class: "aciklama" }, `Ortalama maaş: ülkedeki bütün çalışanların yıllık brüt ortalaması, fiyat farkları düşülüp dolara çevrilmiş (${maas.yil}, `, dis(maas.kaynak, "OECD"),
        "). Ülkeleri aynı ölçüyle karşılaştırır; yeni mezun maaşı değildir. Mezun maaşları ülkeden ülkeye farklı ölçüldüğü için birbiriyle karşılaştırılmaz."),
      e("p", { class: "aciklama" }, `İş bulma: 20-34 yaş üniversite mezunlarından, mezuniyetten 1-3 yıl sonra çalışanların oranı (${is_bulma.yil}, `, dis(is_bulma.kaynak, "Eurostat"),
        "). Yabancı öğrenciye özel değildir; ABD, Kanada ve İngiltere için yok."));
  }

  const OLCUT_ISARETI = { true: ["✓", "var", "tutar"], false: ["–", "yok", "tutmaz"], null: ["?", "şarta bağlı ya da belirsiz", "belirsiz"] };

  function ulkeKarti(u, ad, { ozet, kaynak, kalma, teklifler = [] }, olcutler) {
    const program = u.programlar.filter((p) => p.izin.includes(ad)).length;
    const tutan = kacTane(kalma, true);
    const satir = (baslik, bilgi) => bilgi && e("div", { class: "satir" }, e("b", null, baslik), e("p", null, bilgi.yazi),
      e("small", null, "Kaynak: ", kaynakLinki(bilgi.kaynak), bilgi.teyit && ". Sayfanın kendisini açamadık, arama sonucunda gördük; kendin teyit et."));
    return acilir(u, `ulke:${ad}`,
      [e("b", null, ad), e("span", { class: "haplar" }, hap(`${Object.keys(olcutler).length} ölçütten ${tutan}`, tutan >= 4 ? "yesil" : tutan >= 2 ? "mavi" : "gri"),
        hap(`izin ${kalma.mezun_ay} ay${kalma.kolaylik.calisma === null ? "a kadar" : ""}`, "gri"), hap(`ort. maaş ${H.paraYaz(`${Math.round(kalma.oecd / 100) * 100} USD`)}`, "gri")),
      e("small", null, kalma.engel)],
      e("ul", { class: "olcutler" }, Object.entries(olcutler).map(([anahtar, yazi]) => {
        const [im, anlam, sinif] = OLCUT_ISARETI[kalma.kolaylik[anahtar]];
        return e("li", { class: sinif }, e("span", { "aria-hidden": "true" }, im), e("span", null, yazi, gizli(`: ${anlam}`), kalma.kolaylik[anahtar] === null && " (şarta bağlı ya da belirsiz)"));
      })),
      satir("Mezuniyet izni", { yazi: ozet, kaynak }),
      satir("Çalışma izni ve maaş şartı", kalma.vize),
      satir("Kalıcı oturum", kalma.oturum),
      satir("Mezun maaşı", kalma.mezun_maasi) || e("div", { class: "satir" }, e("b", null, "Mezun maaşı"), e("p", null, "Doğrulanmış resmî bir rakam bulunamadı.")),
      kalma.is_bulma !== null && e("div", { class: "satir" }, e("b", null, "İş bulma"), e("p", null, `Yeni üniversite mezunlarında çalışanların oranı: %${String(kalma.is_bulma).replace(".", ",")}.`)),
      satir("Vatandaşlık", kalma.vatandaslik),
      satir("Türkiye vatandaşıysan", kalma.turkiye),
      teklifler.map((t) => e("p", { class: "teklif" }, hap("teklif", "sari"), " ", e("b", null, t.ad), ". ", t.ayrinti, " ", dis(t.kaynak, "Resmî belge"))),
      e("p", { class: "aciklama" }, `Portalda bu ülkeden ${program} program var.`));
  }

  function agirlikPaneli(u, doldur) {
    const kaydiricilar = Object.entries(AGIRLIKLAR).map(([anahtar, [ad, alt]]) => kaydirici({
      ad, alt, en_az: 0, en_cok: 100, adim: 5, deger: u.profil.agirlik[anahtar], yaz: String, anahtar: `agirlik:${anahtar}`,
      surerken: (sayi) => { u.profil.agirlik = { ...u.profil.agirlik, [anahtar]: sayi }; doldur(); },
      birakinca: () => u.degistir({}),
    }));
    return e("section", { class: "panel", "aria-label": "Ağırlıklar" },
      e("p", { class: "aciklama" }, "Senin için önemli olanı artır, liste hemen yeniden sıralanır. Toplamın 100 olması gerekmez."),
      e("div", { class: "kaydiricilar" }, kaydiricilar),
      dugme("İlk ayarlara dön", () => u.degistir({ agirlik: { ...H.AGIRLIK } }), { "data-anahtar": "agirlik-ilk" }));
  }

  /** Kaydırmalı ayar. surerken her harekette, birakinca parmağını çekince çalışır. */
  function kaydirici({ ad, alt, en_az, en_cok, adim, deger, bos, yaz, anahtar, surerken, birakinca }) {
    const sonuc = e("output", null, deger === null ? "girilmedi" : yaz(deger));
    const girdi = e("input", { type: "range", min: en_az, max: en_cok, step: adim, value: deger ?? bos, "data-anahtar": anahtar,
      "aria-valuetext": sonuc.textContent, onchange: birakinca, oninput: () => {
        sonuc.textContent = yaz(Number(girdi.value));
        girdi.setAttribute("aria-valuetext", sonuc.textContent);
        surerken(Number(girdi.value));
      } });
    return e("label", { class: "kaydirici" }, e("span", null, ad), sonuc, girdi, alt && e("small", null, alt));
  }

  function suzgec(u, bolum, doldur) {
    const secim = u.gorunum[bolum];
    const programlar = u.programlar.filter((p) => bolumde(p, bolum));
    const ulkeler = ["", "ABD", "İngiltere", "Kanada", "Avrupa"].filter((ulke) => programlar.some((p) => ulkeUyar(p, ulke)));
    const secici = (anahtar, ad, secenekler) => e("select", { "aria-label": ad, "data-anahtar": `${bolum}:${anahtar}`,
      onchange: (olay) => { Object.assign(secim, { [anahtar]: olay.target.value }, anahtar === "sira" && { ters: false }); u.ciz(); } },
    secenekler.map(([deger, yazi]) => e("option", { value: deger, selected: secim[anahtar] === deger }, yazi)));
    return e("div", { class: "suzgec" },
      e("div", { class: "cipler", role: "group", "aria-label": "Ülke" }, ulkeler.map((ulke) => e("button", { type: "button",
        "aria-pressed": String(secim.ulke === ulke), "data-anahtar": `${bolum}:ulke:${ulke}`,
        onclick: () => { secim.ulke = ulke; u.ciz(); } }, ulke || "Tümü"))),
      e("div", { class: "secimler" },
        e("input", { type: "search", placeholder: "Okul ara", "aria-label": "Okul ara", value: secim.ara, "data-anahtar": `${bolum}:ara`,
          oninput: (olay) => { secim.ara = olay.target.value; doldur(); } }),
        secici("alan", "Alan", [["", "Tüm alanlar"], ...Object.entries(ALANLAR).filter(([a]) => programlar.some((p) => p.alan === a))]),
        bolum !== "garanti" && !u.genis.matches && secici("sira", "Sıralama",
          (bolum === "hedef" ? Object.keys(SIRALAMA).filter((a) => a !== "baslangic") : [...(bolum === "yaz" ? ["baslangic"] : []), "okul", "ucret", "son_tarih"]).map((a) => [a, `${SIRALAMA[a].ad}${{ puan: "a", ucret: "e", prestij: "e", ise_girme: "ye", son_tarih: "e", okul: "a", baslangic: "a" }[a]} göre`]))));
  }

  /** Hedef, garanti ya da diğer listesi. Sana kapalı programlar en altta, nedeniyle durur. */
  function programListesi(u, bolum) {
    const secim = u.gorunum[bolum];
    const uyan = u.programlar.filter((p) => bolumde(p, bolum) && ulkeUyar(p, secim.ulke) && (!secim.alan || p.alan === secim.alan)
      && sade(`${p.okul} ${p.program} ${p.sehir} ${p.ulke}`).includes(sade(secim.ara.trim())));
    if (!uyan.length) {
      return [e("div", { class: "bos" }, e("p", null, "Aradığına uyan program yok."),
        dugme("Süzgeci temizle", () => { Object.assign(secim, { ulke: "", alan: "", ara: "" }); u.ciz(); }))];
    }
    const acik = uyan.filter((p) => !p.engel);
    const kapali = uyan.filter((p) => p.engel);
    const garanti = bolum === "garanti";      // yalnızca garanti listesinde destek bilgisi var
    const sirali = garanti ? H.garantiSirala(acik, u.portal.kurlar).map((p) => hazirla(u, p))
      : sirala(acik.map((p) => hazirla(u, p)), secim, u);
    const cizilen = u.genis.matches ? (garanti ? garantiTablo : hedefTablo)(u, sirali, bolum)
      : e("ul", { class: "kartlar" }, sirali.map((s) => (garanti ? garantiKart : hedefKart)(u, s, bolum)));
    return [sirali.length > 0 && cizilen,
      sirali.length > 0 && e("p", { class: "aciklama" }, "Yıl ve kaynak için programa dokun. ! işareti: değer kontrol bekliyor ya da eski olabilir."),
      sirali.length > 0 && kurNotu(u),
      kapali.length > 0 && e("section", { class: "kapali" }, e("h2", null, "Sana uygun olmayanlar"),
        e("ul", { class: "kartlar" }, kapali.map((p) => kart(u, p, [e("p", null, p.engel)]))))].filter(Boolean);
  }

  /** Listelerdeki satır: logo, ad, altında ne verilirse; sağında puan ve yıldız. */
  function kart(u, p, altindakiler, sagda) {
    return e("li", null,
      e("a", { class: "kart", href: `#okul/${p.kimlik}` }, logo(p),
        e("span", { class: "kart-orta" }, e("b", null, p.okul), e("small", null, p.program), altindakiler, eskiHapi(u, p)), sagda),
      yildiz(u, p));
  }

  function hedefKart(u, { p, puan, zorluk }, bolum) {
    const { prestij, ucret, ise_girme, son_tarih } = p.bilgiler;
    const girme = ise_girme && H.oranYaz(ise_girme.deger);
    const hedefte = bolum === "hedef";      // "Diğer"de sıra, işe girme ve puan yok; boşuna "yok" yazılmaz
    return kart(u, p, [
      !hedefte && e("small", null, p.sehir),
      bolum === "yaz" && e("p", null, e("b", null, `Başlangıç: ${p.baslangic.yazi}`)),
      bolum === "yaz" && p.destek && e("p", { class: "s" }, `Destek: ${DESTEK[p.destek.etiket][0]}`),
      e("p", null, hedefte && [prestij ? [`QS ${prestij.deger}${qsAlani(p)}`, isaret(prestij)] : "QS sırası yok", ", "],
        ucret ? [dolarla(ucret, u.portal.kurlar), isaret(ucret)] : hedefte ? "ücret bilinmiyor" : "Ücret bilinmiyor"),
      hedefte && e("p", { class: ise_girme ? null : "s" }, girme ? [`İşe girme ${girme.oran}, ${girme.sure}`, isaret(ise_girme)] : "İşe girme oranı yok"),
      e("p", { class: son_tarih ? null : "s" }, son_tarih ? [`Başvuru: ${tahminYaz(son_tarih)}`, isaret(son_tarih)] : "Başvuru tarihi bilinmiyor"),
    ], e("span", { class: "kart-sag" },
      hedefte && (puan.puan === null ? e("small", null, puanYok(u, "puan yok")) : e("strong", null, gizli("Puan "), puan.puan)),
      zorluguBelli(zorluk) && zorlukHapi(zorluk),
      hedefte && puan.eksik.length > 0 && e("small", null, "eksik veri")));
  }

  function garantiKart(u, { p, zorluk }) {
    const eksik = H.eksikZorunlular(p, u.profil, u.portal.yol);
    return kart(u, p, [
      e("small", null, p.sehir),
      e("p", { class: "haplar" }, hap(...DESTEK[p.destek.etiket]), isaret(p.bilgiler.destek), zorluguBelli(zorluk) && zorlukHapi(zorluk)),
      e("p", null, p.destek.kapsam),
      p.bilgiler.ucret && e("p", { class: "s" }, `Destek öncesi: ${dolarla(p.bilgiler.ucret, u.portal.kurlar)}`, isaret(p.bilgiler.ucret)),
      e("p", { class: "s" }, `Destekle okul ücreti: ${dolarla(p.bilgiler.cepten, u.portal.kurlar)}`, isaret(p.bilgiler.cepten)),
      p.bilgiler.son_tarih && e("p", null, `Başvuru: ${tahminYaz(p.bilgiler.son_tarih)}`, isaret(p.bilgiler.son_tarih)),
      p.destek.uluslararasi === "sor" && e("p", { class: "s" }, "Uluslararası öğrenciye açık mı, okula sor"),
      eksik.length > 0 && e("p", { class: "s" }, `Zorunlu ders eksik: ${eksik.join(", ")}`),
    ]);
  }

  /** Bilgisayardaki tablo. Sütun: [başlık, hücre(satır), sıralama anahtarı, sınıf adı]. */
  function tablo(u, satirlar, sutunlar, secim) {
    const baslik = ([ad, , anahtar, sinif]) => {
      if (!anahtar) return e("th", { scope: "col", class: sinif }, ad);
      const secili = secim.sira === anahtar;
      const azalan = Boolean(SIRALAMA[anahtar].azalan) !== secim.ters;
      const tikla = () => { Object.assign(secim, secili ? { ters: !secim.ters } : { sira: anahtar, ters: false }); u.ciz(); };
      return e("th", { scope: "col", "aria-sort": secili && (azalan ? "descending" : "ascending") },
        e("button", { type: "button", onclick: tikla, "data-anahtar": `sutun:${anahtar}` }, ad,
          e("span", { class: "ok", "aria-hidden": "true" }, secili ? (azalan ? "▼" : "▲") : "")));
    };
    return e("table", { class: "tablo" },
      e("thead", null, e("tr", null, sutunlar.map(baslik), e("th", { scope: "col" }, gizli("Yıldız")))),
      e("tbody", null, satirlar.map((s) => e("tr", null, sutunlar.map(([, hucre, , sinif], sira) => e(sira ? "td" : "th",
        sira ? { class: sinif } : { scope: "row" }, hucre(s))), e("td", null, yildiz(u, s.p))))));
  }

  const okulHucresi = ({ p }) => e("a", { class: "kart", href: `#okul/${p.kimlik}` }, logo(p),
    e("span", { class: "kart-orta" }, e("b", null, p.okul), e("small", null, p.program)));

  /** "Diğer" listesinde puan, QS sırası ve işe girme bilgisi yok; o sütunlar çizilmez. */
  function hedefTablo(u, satirlar, bolum) {
    const sutunlar = [
      ["Okul", okulHucresi, "okul"],
      ["Başlangıç", ({ p }) => [p.baslangic?.yazi, p.destek && e("small", null, `destek: ${DESTEK[p.destek.etiket][0]}`)], "baslangic"],
      ["Puan", ({ puan }) => [puan.puan === null ? e("span", { class: "s" }, puanYok(u, "yok")) : e("strong", null, puan.puan),
        puan.eksik.length > 0 && e("small", null, "eksik veri")], "puan"],
      ["Zorluk", ({ zorluk }) => zorlukHapi(zorluk)],
      ["QS sırası", ({ p }) => (p.bilgiler.prestij ? [p.bilgiler.prestij.deger, isaret(p.bilgiler.prestij),
        qsListesi(p) && e("small", null, qsListesi(p))] : "yok"), "prestij"],
      ["Ücret", ({ p }) => [dolarla(p.bilgiler.ucret, u.portal.kurlar), isaret(p.bilgiler.ucret)], "ucret"],
      ["İşe girme", ({ p }) => {
        if (!p.bilgiler.ise_girme) return e("span", { class: "s" }, "yok");
        const { oran, sure } = H.oranYaz(p.bilgiler.ise_girme.deger);
        return [oran, isaret(p.bilgiler.ise_girme), e("small", null, sure)];
      }, "ise_girme"],
      ["Şehir", ({ p }) => p.sehir, null, "sehir"],      // dar pencerede gizlenir
      ["Son tarih", sonTarihHucresi, "son_tarih"],
    ];
    return tablo(u, satirlar, sutunlar.filter(([, , anahtar]) => !(bolum === "hedef" ? ["baslangic"] : ["puan", "prestij", "ise_girme", bolum !== "yaz" && "baslangic"]).includes(anahtar)), u.gorunum[bolum]);
  }

  function garantiTablo(u, satirlar) {
    return tablo(u, satirlar, [
      ["Okul", okulHucresi],
      ["Destek", ({ p }) => [hap(...DESTEK[p.destek.etiket]), isaret(p.bilgiler.destek), e("p", null, p.destek.kapsam),
        p.destek.uluslararasi === "sor" && e("p", { class: "s" }, "Uluslararası öğrenciye açık mı, okula sor")]],
      ["Destekle okul ücreti", ({ p }) => [dolarla(p.bilgiler.cepten, u.portal.kurlar), isaret(p.bilgiler.cepten),
        p.bilgiler.ucret && e("small", null, `destek öncesi ${dolarla(p.bilgiler.ucret, u.portal.kurlar)}`, isaret(p.bilgiler.ucret))]],
      ["Zorluk", ({ p, zorluk }) => [zorlukHapi(zorluk), isaret(p.bilgiler.sinif), zorluk.etiket === "zor" && e("small", null, zorluk.neden)]],
      ["Şehir", ({ p }) => p.sehir],
      ["Son tarih", sonTarihHucresi],
    ], u.gorunum.garanti);
  }

  // ---------------------------------------------------------------- 3. İstediklerim

  function istediklerim(u) {
    const secili = u.yildizlilar();
    if (!secili.length) {
      return [e("div", { class: "bos" }, e("h2", null, "Henüz yıldızladığın program yok"),
        e("p", null, "Hedef, Garanti ya da Diğer listesinde bir programın yanındaki yıldıza dokun. Program giriş yoluyla birlikte buraya gelir."),
        e("a", { class: "dugme", href: "#okullar/hedef" }, "Hedef okullara git"))];
    }
    const eksikler = H.ortakEksikler(secili, u.profil, u.portal.yol).slice(0, 5);
    return [
      secili.length > 1 && e("p", null, e("a", { class: "dugme", href: "#karsilastir", "data-anahtar": "karsilastir-ac" }, "Yan yana karşılaştır")),
      eksikler.length > 0 && e("section", { class: "panel" }, e("h2", null, "Önce şunlar"),
        e("p", { class: "aciklama" }, "İstediğin programların ortak dersleri, en çok istenenden başlayarak."),
        eksikler.map((k) => e("div", { class: "r" },
          e("span", null, k.baslik, e("small", null, `${k.sayi} programda ${k.zorunlu === k.sayi ? "zorunlu" : k.zorunlu ? `var, ${H.ekli(k.zorunlu)} zorunlu tutuyor` : "öneriliyor"}`)),
          hap(...DURUM[k.durum])))),
      e("ul", { class: "kartlar istenen" }, secili.map((p) => {
        const { toplam, biten, siradaki } = H.ozet(p, u.profil, u.portal.yol);
        const tarih = p.bilgiler.son_tarih && H.seninTarihin(p.bilgiler.son_tarih.deger);
        return kart(u, p, p.engel ? [e("p", null, `Sana uygun değil: ${p.engel}`)] : [
          e("p", null, ilerleme(biten, toplam)),
          e("span", { class: "cubuk", "aria-hidden": "true" }, e("span", { style: `width:${(biten / toplam) * 100}%` })),
          siradaki && e("p", null, `Sırada: ${siradaki.simdi}`),
          e("p", { class: "s" }, tarih ? [`Başvuru: ${H.tarihYaz(tarih)} (tahmin)`, isaret(p.bilgiler.son_tarih)] : "Başvuru tarihini okul yazmıyor"),
        ]);
      })),
      e("p", { class: "aciklama" }, "Yıl ve kaynak için programa dokun."),
    ].filter(Boolean);
  }

  // ---------------------------------------------------------------- 3b. Karşılaştırma

  const KARSI_SINIRI = 4;

  /** Yıldızladığın programlardan en çok 4 tanesi yan yana. Seçim sayfa kapanınca unutulur. */
  function karsilastir(u) {
    const yildizli = u.yildizlilar();
    const ust = [geriBaglantisi(u, "karsilastir/", "#okullar/istediklerim", "İstediklerim", "karsilastir-geri"),
      e("div", { class: "baslik" }, e("h1", null, "Karşılaştır"))];
    if (yildizli.length < 2) {
      return e("div", null, ust, e("div", { class: "bos" }, e("h2", null, "En az iki program yıldızla"),
        e("p", null, "Okullar listesinde beğendiğin programların yanındaki yıldıza dokun, sonra buraya dön."),
        e("a", { class: "dugme", href: "#okullar/hedef" }, "Okullara git")));
    }
    const kayitli = u.gorunum.karsi?.filter((k) => yildizli.some((p) => p.kimlik === k));
    const secim = kayitli || yildizli.slice(0, 3).map((p) => p.kimlik);
    const degistir = (k) => { u.gorunum.karsi = secim.includes(k) ? secim.filter((x) => x !== k) : [...secim, k]; u.ciz(); };
    const secili = yildizli.filter((p) => secim.includes(p.kimlik));
    const dolu = secim.length >= KARSI_SINIRI;
    return e("div", null, ust,
      e("p", { class: "aciklama" }, `En çok ${KARSI_SINIRI} program seç.`),
      e("div", { class: "cipler", role: "group", "aria-label": "Karşılaştırılacak programlar" }, yildizli.map((p) => e("button", {
        type: "button", "aria-pressed": String(secim.includes(p.kimlik)), disabled: dolu && !secim.includes(p.kimlik),
        "data-anahtar": `karsi:${p.kimlik}`, onclick: () => degistir(p.kimlik) }, `${p.okul}, ${p.program}`))),
      secili.length < 2 ? e("p", { class: "aciklama" }, "Tabloyu görmek için en az iki program seç.") : karsiTablo(u, secili),
      secili.length > 1 && e("p", { class: "aciklama" }, "Maaşları okullar farklı yıllarda ve farklı biçimde ölçüyor. Küçük farklara bakıp karar verme. Kaynak ve yıl için programın adına dokun."));
  }

  function karsiTablo(u, secili) {
    const { kurlar, yol } = u.portal;
    const yok = (yazi) => e("span", { class: "s" }, yazi);
    const satirlar = [
      ["Zorluk", (p) => zorlukHapi(H.zorluk(p, u.profil, yol))],
      ["Okul ücreti", (p) => [dolarla(p.bilgiler.ucret, kurlar), isaret(p.bilgiler.ucret)]],
      ["Destek", (p) => (p.destek ? [hap(...DESTEK[p.destek.etiket]), p.bilgiler.cepten && e("small", null, `destekle ${dolarla(p.bilgiler.cepten, kurlar)}`)] : yok("belli değil"))],
      ["Maaş", (p) => (p.bilgiler.maas ? [dolarla({ deger: p.bilgiler.maas.deger.split(" ", 2).join(" ") }, kurlar), isaret(p.bilgiler.maas), e("small", null, `${p.bilgiler.maas.deger.split(" ")[2]}, ${p.bilgiler.maas.yil}`)] : yok("bilinmiyor"))],
      ["İşe girme", (p) => {
        if (!p.bilgiler.ise_girme) return yok("bilinmiyor");
        const { oran, sure } = H.oranYaz(p.bilgiler.ise_girme.deger);
        return [oran, isaret(p.bilgiler.ise_girme), e("small", null, sure)];
      }],
      ["Başlangıç", (p) => baslangici(p)?.yazi || yok("bilinmiyor")],
      ["Süre", (p) => (p.sure_ay ? `${p.sure_ay} ay` : yok("bilinmiyor"))],
      ["Son tarih", (p) => sonTarihHucresi({ p })],
      ["Eksik zorunlu dersin", (p) => H.eksikZorunlular(p, u.profil, yol).join(", ") || "yok"],
      ["STEM", (p) => (p.stem === true ? "evet" : p.stem === false ? "hayır" : yok("yazmıyor"))],
      ["Şehir", (p) => p.sehir],
    ];
    return e("div", { class: "karsi", tabindex: "0", role: "region", "aria-label": "Karşılaştırma tablosu" }, e("table", { class: "tablo" },
      e("thead", null, e("tr", null, e("td", null), secili.map((p) => e("th", { scope: "col" },
        e("a", { href: `#okul/${p.kimlik}` }, logo(p), e("b", null, p.okul), e("small", null, p.program)))))),
      e("tbody", null, satirlar.map(([ad, hucre]) => e("tr", null, e("th", { scope: "row" }, ad), secili.map((p) => e("td", null, hucre(p))))))));
  }

  function ilerleme(biten, toplam) {
    if (!biten) return `${toplam} adım, hiçbiri tamam değil`;
    return biten === toplam ? `${toplam} adımın hepsi tamam` : `${toplam} adımın ${H.ekli(biten)} tamam`;
  }

  // ---------------------------------------------------------------- 4. Okul ayrıntısı

  const DURUM = { tamam: ["tamam", "yesil"], planinda: ["planında", "mavi"], rotada: ["rotanda", "mavi"], secilecek: ["çeyreğini seç", "gri"],
    eksik: ["eksik", "sari"], sor: ["okula sor", "gri"] };
  const SCORECARD_ALANI = { 5213: "iş analitiği", 5202: "işletme yönetimi", 2705: "istatistik" };

  function ayrinti(u, kimlik) {
    const p = u.programlar.find((x) => x.kimlik === kimlik);
    const geri = e("a", { class: "geri", href: u.sonListe }, simge(GERI, 20), u.sonListe === "#karsilastir" ? "Karşılaştır" : "Okullar");
    if (!p) return e("div", null, geri, e("div", { class: "bos" }, e("h1", null, "Bu program listede yok"), e("p", null, "Kaldırılmış ya da adresi değişmiş olabilir.")));
    const { puan, zorluk } = hazirla(u, p);
    const stem = p.stem === true ? "STEM" : p.stem === false ? "STEM değil" : p.ulke === "ABD" ? "STEM olduğu yazmıyor" : null;
    return e("article", { class: "ayrinti" }, geri,
      e("header", { class: "ayrinti-ust" }, logo(p, true),
        e("div", { class: "kart-orta" }, e("h1", null, p.okul), e("p", null, p.program),
          e("small", null, [p.sehir, p.ulke === "Avrupa" ? null : p.ulke, p.sure_ay && `${p.sure_ay} ay`, stem].filter(Boolean).join(", "))),
        yildiz(u, p)),
      p.engel ? e("p", { class: "uyari" }, e("b", null, "Sana uygun değil. "), `${p.engel}.`.replace("..", "."))
        : e("div", { class: "ozet" },
          p.liste === "hedef" && e("div", { class: "ozet-puan" }, e("strong", null, puan.puan ?? "yok"), e("small", null, puanYok(u, "puan"))),
          e("div", null, zorlukHapi(zorluk), e("p", null, `${zorluk.neden}.`), p.liste === "hedef" && puanDokumu(u, p, puan))),
      !p.engel && kontrolNotu(u, p),
      minorUyarisi(u, p),
      e("div", { class: "ayrinti-govde" },
        e("div", { class: "alan-bilgi" }, p.destek && destekKutusu(u, p), sayilar(u, p), kimlerAliniyor(u, p)),
        !p.engel && girisYolu(u, p),
        e("div", { class: "alan-sart" }, sartlar(p), calismaIzni(u, p))));
  }

  /** "Math minor'ı bırakırsan..." uyarısı, yalnızca gerçekten bir zorunlu dersi etkiliyorsa. */
  function minorUyarisi(u, p) {
    if (p.engel || !u.profil.minor) return null;
    const simdi = H.eksikZorunlular(p, u.profil, u.portal.yol);
    const kapali = H.eksikZorunlular(p, { ...u.profil, minor: false }, u.portal.yol).filter((ders) => !simdi.includes(ders));
    return kapali.length > 0 && e("p", { class: "uyari" }, `Math minor'ı bırakırsan zorunlu dersler eksik kalır: ${kapali.join(", ")}.`);
  }

  function puanDokumu(u, p, puan) {
    const olcu = H.olculer(p, u.portal.kurlar);
    return e("details", { class: "dokum" }, e("summary", null, puan.puan === null ? "Neden puanı yok?" : "Puan nasıl çıktı?"),
      e("table", null, e("thead", null, e("tr", null, ["Ölçü", "100 üzerinden", "Ağırlık"].map((ad) => e("th", { scope: "col" }, ad)))),
        e("tbody", null, Object.entries(AGIRLIKLAR).map(([anahtar, [ad]]) => e("tr", null, e("th", { scope: "row" }, ad),
          e("td", null, olcu[anahtar] === null ? "veri yok" : Math.round(olcu[anahtar])), e("td", null, u.profil.agirlik[anahtar]))))),
      agirliksiz(u) && e("p", null, "Bütün ağırlıklar 0 olduğu için puan hesaplanmıyor."),
      puan.eksik.length > 0 && e("p", null, puan.eksik.length >= 2 ? "İki ölçü birden eksik olunca puan verilmez." : "Eksik ölçü hesaba katılmadı."));
  }

  /** Solda adı, sağda değeri, altında açıklaması olan satır. */
  function satir(ad, deger, alt) {
    const aciklama = [alt].flat().filter(Boolean);
    return e("div", { class: "satir" }, e("div", { class: "r" }, e("span", { class: "s" }, ad), e("b", null, deger)),
      aciklama.length > 0 && e("small", null, aciklama));
  }

  function destekKutusu(u, p) {
    const d = p.destek;
    const kontrol = p.bilgiler.destek?.durum === "kontrol";
    const { cepten } = p.bilgiler;                // destekten sonra kalan okul ücreti
    const uyari = cepten && { kontrol: "kontrol et", eski: "eski" }[cepten.durum];
    return e("section", { class: "destek" }, e("h2", null, "Destek"), hap(...DESTEK[d.etiket]), kontrol && hap("kontrol et", "sari"),
      e("p", null, `${d.kapsam}.`),
      kontrol && e("p", { class: "uyari" }, `${p.bilgiler.destek.neden}. Desteğin sürdüğünü okuldan doğrula.`),
      // Ücretin kaynağı ve kontrol tarihi desteğinkinden ayrıdır. Veride olmayan yazılmaz.
      satir("Destekle okul ücreti", [dolarla(cepten, u.portal.kurlar), uyari && [" ", hap(uyari, "sari")]], cepten && [
        cepten.durum === "kontrol" && cepten.neden && `${cepten.neden}; eski değer duruyor. `,
        (cepten.yil || cepten.not) && `${buyukHarfle([cepten.yil, cepten.not].filter(Boolean).join(", "))}. `,
        cepten.kaynak && ["Ücretin kaynağı: ", kaynakLinki(cepten.kaynak), ". "],
        cepten.bakildi && `Son kontrol: ${H.tarihYaz(cepten.bakildi)}${cepten.elle ? ", elle girildi" : ""}.`]),
      satir("Karşılığında", d.saat ? `haftada ${d.saat} saat` : "okul yazmıyor"),
      satir("Uluslararası öğrenci", d.uluslararasi === "acik" ? "alabiliyor" : "okula sor"),
      satir("Bu yılki destek son tarihi", d.son_tarih ? H.tarihYaz(d.son_tarih) + (gecti(u, d.son_tarih) ? " (geçti)" : "") : "okul yazmıyor",
        d.son_tarih && `Senin için tahmin: ${H.tarihYaz(H.seninTarihin(d.son_tarih))}.`),
      e("small", null, "Kaynak: ", kaynakLinki(d.kaynak), `. Son kontrol: ${H.tarihYaz(p.sartlar.bakildi)}`));
  }

  /** Kaynağı, yılı ve son kontrol tarihiyle bir sayı. Yoksa "yok" der. */
  const BAKILMADI = "henüz araştırılmadı";      // programın dosyasındaki "bakilmadi" listesi
  const yokluk = (p, bilgi) => (p.bakilmadi?.includes(bilgi) ? BAKILMADI : "açıklanmamış");

  function bilgiSatiri(ad, bilgi, yaz, ek, yoksa = "yok") {
    if (!bilgi) return satir(ad, e("span", { class: "s" }, yoksa), yoksa === BAKILMADI ? "Okulun sayfasından bak." : "Okulun sayfasında bulunamadı.");
    const durum = { kontrol: hap("kontrol et", "sari"), eski: hap("yenisi çıkmış olabilir", "sari") }[bilgi.durum];
    return satir(ad, [yaz(bilgi.deger), durum && [" ", durum]], [
      bilgi.durum === "kontrol" && `${bilgi.neden}; eski değer duruyor. `,
      `${buyukHarfle([ek, bilgi.yil, bilgi.not].filter(Boolean).join(", "))}. `,
      kaynakLinki(bilgi.kaynak), `. Son kontrol: ${H.tarihYaz(bilgi.bakildi)}${bilgi.elle ? ", elle girildi" : ""}`]);
  }

  /** Yaz başlangıcı ayrı tutulur, çünkü "Yazın" listesine yalnızca o girer. */
  const baslangici = (p) => p.baslangic || p.guz_baslangici;

  function sayilar(u, p) {
    const basla = baslangici(p);
    const b = p.bilgiler;
    const { kurlar } = u.portal;
    const parayla = (deger) => (deger.endsWith("USD") || H.dolar({ deger }, kurlar) === null ? H.paraYaz(deger)
      : `${H.paraYaz(deger)} (${dolarla({ deger }, kurlar)})`);
    return e("section", null, e("h2", null, "Sayılar"),
      bilgiSatiri("Okul ücreti", b.ucret, parayla, p.destek ? "Destek öncesi" : H.yillikUcret(b.ucret) ? null : "Programın tamamı", "bilinmiyor"),
      p.liste === "hedef" && bilgiSatiri("Prestij", b.prestij, (deger) => `QS ${deger}`, p.siralama),
      bilgiSatiri("İşe girme", b.ise_girme, (deger) => `${H.oranYaz(deger).oran}, ${H.oranYaz(deger).sure}`, null, yokluk(p, "ise_girme")),
      bilgiSatiri("Maaş", b.maas, (deger) => {
        const [sayi, para, tur] = deger.split(" ");
        return `${H.paraYaz(`${sayi} ${para}`)}, ${tur}`;
      }, null, yokluk(p, "maas")),
      p.abd_maasi && satir("ABD'nin resmî verisi", H.paraYaz(`${p.abd_maasi.deger} USD`), [
        `Bu okulda ${SCORECARD_ALANI[p.abd_maasi.alan]} alan kodundan mezun olanların 1 yıl sonraki ortanca maaşı. Uluslararası öğrencileri kapsamıyor. `,
        kaynakLinki(`https://collegescorecard.ed.gov/school/?${p.abd_maasi.okul}`),
        u.portal.okundu?.abd_maaslari ? `. Verinin okunduğu gün: ${H.tarihYaz(u.portal.okundu.abd_maaslari)}` : ". Verinin okunduğu gün bu kopyada yazmıyor"]),
      basla && satir("Başlangıç", basla.yazi, [basla.not && `${basla.not}. `, kaynakLinki(basla.kaynak), `. Son kontrol: ${H.tarihYaz(basla.bakildi)}`]),
      bilgiSatiri("Bu yılki son tarih", b.son_tarih, () => sonTarihYaz(u, b.son_tarih)),
      b.son_tarih && satir("Senin son tarihin", `${H.tarihYaz(H.seninTarihin(b.son_tarih.deger))} (tahmin)`, "Bu yılki tarihten tahmin. Okul 2030 güzünde kesinleştirir."),
      [b.ucret, b.cepten].some((x) => x && !x.deger.endsWith("USD")) && kurNotu(u));
  }

  /** Okulun kendi yayımladığı sınıf bilgisi: aldığı öğrencilerin notu, sınavı, deneyimi ve bölümü. */
  function kimlerAliniyor(u, p) {
    const s = p.sinif;
    if (!s && !p.kisi) return e("section", null, e("h2", null, "Kimler alınıyor"), e("p", { class: "aciklama" }, p.bakilmadi?.includes("sinif") ? "Sınıf bilgisi henüz araştırılmadı." : "Okulun sayfasında sınıf bilgisi bulunamadı."));
    const { ortalama, tur, aralik, gre, gre_tur, gre_aralik, deneyim_ay, basvuru, kabul, kisi, bolumler } = s || {};
    const not = H.gecerliNot(u.profil);
    const kontrol = p.bilgiler.sinif;
    const eskimis = kontrol && kontrol.durum !== "tamam";
    const yakin = (bolumler || []).filter((b) => b.yakin).reduce((t, b) => t + b.yuzde, 0);
    return e("section", null, e("h2", null, "Kimler alınıyor"),
      eskimis && e("p", null, hap("yenisi çıkmış olabilir", "sari")),
      ortalama && satir("Not ortalaması", `${H.notYaz(ortalama)} ${tur}`, [aralik && `${H.notYaz(aralik[0])} ile ${H.notYaz(aralik[1])} arası. `,
        not && `${buyukHarfle(not.ad)} ${H.notYaz(not.sayi)}.`]),
      (gre || gre_aralik) && satir("GRE sayısal", gre ? `${gre} ${gre_tur}` : `${gre_aralik.join("-")} arası`,
        [gre && gre_aralik && `Çoğu ${gre_aralik.join("-")} arası. `, u.profil.gre !== null && `Seninki ${u.profil.gre}.`]),
      deneyim_ay && satir("İş deneyimi", `ortalama ${H.sureYaz(deneyim_ay)}`),
      basvuru && satir("Başvuran", `${H.sayiYaz(basvuru)} kişi`, kabul && `${H.sayiYaz(kabul)} kişi kabul edilmiş, başvuranların %${H.ekli(Math.round((kabul / basvuru) * 100))}.`),
      (kisi || p.kisi) && satir("Sınıf", kisi ? `${kisi} kişi` : `en çok ${p.kisi} kişi`, kisi && p.kisi && `En çok ${p.kisi} kişi alıyor.`),
      bolumler && e("div", { class: "satir" }, e("div", { class: "r" }, e("span", { class: "s" }, "Hangi bölümlerden"),
        yakin > 0 && e("b", null, `%${H.ekli(yakin)} sana yakın`)), dagilim(bolumler)),
      s?.not && e("p", { class: "aciklama" }, `${s.not}.`),
      s ? e("small", null, "Kaynak: ", s.kaynaklar.map((adres, sira) => [sira > 0 && ", ", kaynakLinki(adres)]), `, ${s.yil}. Son kontrol: ${H.tarihYaz(eskimis ? s.bakildi : kontrol?.bakildi || s.bakildi)}`)
        : e("small", null, "Kaynak: ", kaynakLinki(p.sartlar.kaynak), `. Son kontrol: ${H.tarihYaz(p.sartlar.bakildi)}`));
  }

  /** Bölümlerin payı. Mavi çubuk ve kalın yazı: ekonomi ya da işletme alanından. */
  const dagilim = (bolumler) => e("ul", { class: "dagilim" }, bolumler.map((b) => e("li", { class: b.yakin && "yakin" },
    e("span", null, b.ad, b.yakin && gizli(" (sana yakın)")), e("span", null, `%${b.yuzde}`),
    e("span", { class: "cubuk", "aria-hidden": "true" }, e("span", { style: `width:${b.yuzde}%` })))));

  // Giriş yolu: solda zaman, ortada duraklar, sonunda okulun logosu.
  function girisYolu(u, p) {
    const adimlar = H.girisYolu(p, u.profil, u.portal.yol);
    const biten = adimlar.filter((a) => a.durum === "tamam").length;
    let oncekiZaman = null;
    const satirlar = adimlar.map((a) => {
      const ayniZaman = a.zaman === oncekiZaman;
      oncekiZaman = a.zaman;
      const zorunluluk = a.zorunlu === true ? "zorunlu" : a.zorunlu === false && (["ders", "deneyim"].includes(a.tur) ? "önerilen" : "isteğe bağlı");
      const ozellik = { class: `durak ${a.durum}`, "data-anahtar": `adim:${a.id}` };
      const durak = a.tur === "ortalama" || a.kendiliginden ? e("span", ozellik)      // bunlar işaretlenmez, girdiklerinden hesaplanır
        : e("input", { ...ozellik, type: "checkbox", checked: a.durum === "tamam", onchange: () => u.isaretle(a.id) });
      return e("li", { class: a.durum === "tamam" ? "adim bitti" : "adim" }, e("label", null,
        e("span", { class: "zaman" }, ayniZaman ? gizli(a.zaman) : a.zaman), durak,
        e("span", { class: "adim-yazi" },
          e("span", { class: "adim-ad" }, e("b", null, a.baslik), DURUM[a.durum] && hap(...DURUM[a.durum])),
          (zorunluluk || a.ayrinti || a.kendiliginden) && e("small", null, zorunluluk && `${buyukHarfle(zorunluluk)}. `, a.ayrinti,
            a.kendiliginden && ` ${a.kendiliginden}`))));
    });
    return e("section", { class: "alan-yol" }, e("h2", null, "Bu programı istiyorsan"),
      e("p", { class: "aciklama" }, `${ilerleme(biten, adimlar.length)}. Yaptıkça işaretle; bir dersi burada işaretlersen öbür programlarda da tamam olur. `,
        "Derslerin çeyreğini ", e("a", { href: "#yol" }, "Yol haritam"), "'da seçersin."),
      e("ol", { class: "yol" }, satirlar,
        e("li", { class: "varis" }, e("span", { class: "zaman" }, "Master"), logo(p), e("span", null, e("b", null, p.okul), e("small", null, p.program)))),
      e("p", { class: "aciklama" }, "Bunlar girmek için gerekenler; hepsini yapmak kabul demek değil."));
  }

  function sartlar(p) {
    const s = p.sartlar;
    const yok = () => e("span", { class: "s" }, "okul yazmıyor");
    const { en_az } = s.ortalama;
    const sinavAdi = s.sinav.tur || "GRE ya da GMAT";
    const sinav = { zorunlu: `${sinavAdi} zorunlu`, istege_bagli: `${sinavAdi} isteğe bağlı`, kosullu: `${sinavAdi}, bazı adaylar muaf`, yok: "istemiyor" };
    const dil = [s.ingilizce.toefl !== null && `TOEFL ${s.ingilizce.toefl}`, s.ingilizce.ielts !== null && `IELTS ${H.sayiYaz(s.ingilizce.ielts)}`].filter(Boolean).join(" ya da ");
    return e("section", null, e("h2", null, "Okulun yazdığı şartlar"),
      satir("Not ortalaması", en_az === null ? s.ortalama.not || yok() : `en az ${H.notYaz(en_az)}`, [en_az !== null && s.ortalama.not && `${s.ortalama.not}. `, s.ortalama.kaynak && kaynakLinki(s.ortalama.kaynak)]),
      satir("Sınav", sinav[s.sinav.durum] || yok(), [s.sinav.en_az !== null && `${H.enAzSinav(s.sinav)}. `, s.sinav.not && `${s.sinav.not}.`]),
      satir("İngilizce sınavı", s.ingilizce.muaf ? "ABD'de okuduğun için muafsın" : dil || yok(),
        s.ingilizce.muaf === null && dil && "ABD'de okuyan muaf mı, okul yazmıyor."),
      satir("Referans mektubu", s.referans.sayi === 0 ? "istenmiyor" : s.referans.sayi ?? (s.referans.not ? "istiyor" : yok()), s.referans.not && s.referans.sayi !== 0 && `${buyukHarfle(s.referans.not)}.`),
      satir("Yazı ya da video", s.yazi || yok()),
      satir("Mülakat", s.mulakat || yok()),
      satir("İş deneyimi", s.is_deneyimi || yok()),
      s.ozel.length > 0 && e("ul", { class: "notlar" }, s.ozel.map((not) => e("li", null, `${not}.`))),
      e("small", null, "Kaynak: ", kaynakLinki(s.kaynak), `. Son kontrol: ${H.tarihYaz(s.bakildi)}`),
      e("p", null, dis(p.sayfa, "Programın sayfasını aç")));
  }

  function calismaIzni(u, p) {
    const stem = { true: "Mezuniyetten sonra 12 ay çalışma izni (OPT), program STEM sayıldığı için 24 ay daha.",
      false: "Mezuniyetten sonra 12 ay çalışma izni (OPT). Program STEM sayılmadığı için uzatması yok.",
      null: "Mezuniyetten sonra 12 ay çalışma izni (OPT). STEM ise 24 ay daha var; okul STEM olduğunu yazmıyor, sor." };
    return e("section", null, e("h2", null, "Mezun olunca"), p.izin.map((ulke) => {
      const izin = u.portal.izin.ulkeler[ulke];
      return e("div", { class: "satir" }, e("b", null, ulke), e("p", null, ulke === "ABD" ? stem[p.stem] : izin.ozet),
        e("small", null, "Kaynak: ", kaynakLinki(izin.kaynak), `. Son kontrol: ${H.tarihYaz(izin.bakildi || u.portal.izin.bakildi)}`),
        izin.kalma && e("p", null, e("a", { href: "#okullar/ulkeler", onclick: () => u.gorunum.acik.add(`ulke:${ulke}`) }, `${ulke}: iş vizesi, maaş ve oturum`)),
        (izin.teklifler || []).map((t) => e("p", { class: "teklif" }, hap("teklif", "sari"), " ", e("b", null, t.ad), ". ", t.ayrinti, " ", dis(t.kaynak, "Resmî belge"))));
    }));
  }

  // ---------------------------------------------------------------- 5. Profilim

  // Öneri gruplarının başlığı ve açıklaması. Sıra ekrandaki sıradır.
  const ONERI_GRUPLARI = {
    zor: ["Zor, ama denemeye değer", "QS'te ilk 10'da ya da aldığı öğrencilerin notu seninkinden yüksek."],
    denk: ["Sana denk", "Notun, aldığı öğrencilerinkine yakın ya da üstünde."],
    guvenli: ["Güvenli", "Notun, aldığı öğrencilerin ortalamasının üstünde. Yine de kesin kabul demek değil."],
    notsuz: ["Not ortalaması yazmayanlar", "Yazdığı şartları tutuyorsun, ama aldığı öğrencilerin notunu açıklamıyor."],
    destek: ["Asistanlık ya da burs verenler", "Garanti listesinden, tarihi uyan ve desteği en kesin olan önce."],
  };

  // Öğrencilerin kendi yazdığı kabul kayıtları: [adres, ad, açıklama]. GradCafe'nin şartları link vermeyi yasaklıyor, adresi yazıyla durur.
  const OGRENCI_SITELERI = [
    [null, "The GradCafe: thegradcafe.com/survey", "Her alandan; okul ve bölüm adıyla aranıyor. Site link verilmesini istemiyor, adresi tarayıcına yaz."],
    ["https://gmatclub.com/forum/decision-tracker/summary-by-school.html", "GMAT Club karar takibi", "İşletme okulları, okul okul. Üyelik istemeden okunuyor."],
    ["https://quantnet.com/tracker/", "QuantNet Tracker", "Finans mühendisliği ve finans masterları."],
  ];

  /** Solda senin bilgilerin, sağda onlara göre öneriler. Telefonda alt alta gelir. */
  function profilim(u) {
    const sonuc = e("div");
    const doldur = () => sonuc.replaceChildren(...oneriler(u));
    doldur();
    return e("div", null, e("div", { class: "baslik" }, e("h1", null, "Profilim"),
      e("a", { class: "dugme", href: "#gelisimim", "data-anahtar": "gelisim-ac" }, "Gelişimim")),
      e("div", { class: "iki-sutun" }, e("div", null, notPaneli(u, doldur), stajPaneli(u), beceriPaneli(u), dersPaneli(u)), sonuc),
      kayitTasima(u), yedekPaneli(u));
  }

  function notPaneli(u, doldur) {
    const { profil } = u;
    return e("section", { class: "panel form" }, e("h2", null, "Notun ve sınavın"),
      e("p", { class: "aciklama" }, "Yalnızca bu cihazda durur, hiçbir yere gönderilmez."),
      e("div", { class: "yan-yana" },
        sayiAlani(u, "ortalama", "Not ortalaman", "4 üzerinden; yoksa boş bırak", "decimal", 0, 4, (s) => Math.round(s * 100) / 100),
        sayiAlani(u, "gre", "GRE sayısal", "130-170; girmediysen boş bırak", "numeric", 130, 170, Math.round)),
      profil.ortalama === null && kaydirici({ ad: "Hedeflediğin ortalama", alt: "Notun çıkana kadar öneriler buna göre.", en_az: 2.5, en_cok: 4, adim: 0.05,
        bos: H.ORNEK_HEDEF, deger: profil.hedef, yaz: H.notYaz, anahtar: "hedef", birakinca: () => u.degistir({}),
        surerken: (sayi) => { u.profil = { ...u.profil, hedef: sayi }; doldur(); } }),
      profil.ortalama === null && profil.hedef !== null && dugme("Temizle", () => geriAlinabilir(u, { hedef: null }, "Hedeflediğin ortalama silindi."),
        { "aria-label": "Hedeflediğin ortalamayı temizle", "data-anahtar": "hedef-temizle", "data-yedek": "hedef" }));
  }

  function sayiAlani(u, anahtar, ad, ipucu, klavye, en_az, en_cok, yuvarla) {
    const alt = e("small", { id: `${anahtar}-ipucu` }, ipucu);
    const girdi = e("input", { type: "text", inputmode: klavye, autocomplete: "off", value: u.profil[anahtar] === null ? "" : String(u.profil[anahtar]).replace(".", ","),
      "data-anahtar": `alan:${anahtar}`, "aria-describedby": alt.id, onchange: () => {
        const yazi = girdi.value.trim().replace(",", ".");
        const sayi = Number(yazi);
        if (yazi !== "" && !(sayi >= en_az && sayi <= en_cok)) {
          girdi.setAttribute("aria-invalid", "true");
          alt.textContent = `${en_az} ile ${en_cok} arasında bir sayı yaz. Kaydedilmedi.`;
          return;
        }
        u.degistir({ [anahtar]: yazi === "" ? null : yuvarla(sayi) });
      } });
    return e("label", { class: "alan" }, e("span", null, ad), girdi, alt);
  }

  const secenekler = (liste, secili) => liste.map(([deger, yazi]) => e("option", { value: deger, selected: deger === secili }, yazi));

  function stajPaneli(u) {
    const { stajlar } = u.profil;
    const alan = e("select", null, secenekler(Object.entries(H.STAJ_ALANLARI).map(([anahtar, { ad }]) => [anahtar, ad])));
    const ay = e("select", null, secenekler(Array.from({ length: 12 }, (_, i) => [i + 1, `${i + 1} ay`]), 3));
    const yer = e("input", { type: "text", maxlength: 60, autocomplete: "off", "data-anahtar": "staj-yer" });
    const ekle = () => {
      u.gorunum.acik.delete("staj-ekle");
      geriAlinabilir(u, { stajlar: [...stajlar, { alan: alan.value, ay: Number(ay.value), ad: yer.value.trim() }] }, "Stajın eklendi.");
    };
    return e("section", { class: "panel form" }, e("h2", null, "Stajlarım"),
      stajlar.length === 0 && e("p", { class: "aciklama" }, "Yaptıkça ekle, alanı uyan programlar öne çıkar."),
      e("p", null, e("a", { class: "dugme", href: "#stajlar", "data-anahtar": "stajlar-ac" }, "Staj bul")),
      stajlar.length > 0 && e("ul", null, stajlar.map((s, sira) => e("li", { class: "r staj" },
        e("span", null, H.STAJ_ALANLARI[s.alan].ad, e("small", null, [`${s.ay} ay`, s.ad].filter(Boolean).join(", "))),
        dugme("Sil", () => geriAlinabilir(u, { stajlar: stajlar.filter((_, i) => i !== sira) }, "Staj silindi."),
          { "aria-label": `${H.STAJ_ALANLARI[s.alan].ad} stajını sil`, "data-anahtar": `staj-sil:${sira}` })))),
      stajlar.length < 12 && acilir(u, "staj-ekle", "Staj ekle", e("div", { class: "form" },
        e("div", { class: "yan-yana" }, e("label", { class: "alan" }, e("span", null, "Alanı"), alan), e("label", { class: "alan" }, e("span", null, "Süresi"), ay)),
        e("label", { class: "alan" }, e("span", null, "Nerede (isteğe bağlı)"), yer),
        dugme("Ekle", ekle, { "data-anahtar": "staj-ekle" }))));
  }

  // ---------------------------------------------------------------- 5b. Stajlar

  const ULUSLARARASI = { acik: ["F-1 olabiliyor", "yesil"], sor: ["F-1 için sor", "gri"] };

  /** Staj fırsatları ve başvuru takibin. Liste ayar/stajlar.json'dan gelir, takip yalnızca tarayıcında durur. */
  function stajlar(u) {
    const { stajlar: veri } = u.portal;
    const sinif = u.gorunum.stajSinifi || 0;
    const { basvurular } = u.profil;
    const uyanlar = veri.liste.filter((s) => !sinif || s.siniflar.includes(sinif));
    const takipte = uyanlar.filter((s) => basvurular[s.kimlik]);
    const oburleri = uyanlar.filter((s) => !basvurular[s.kimlik]);
    const cip = (deger, ad) => e("button", { type: "button", "aria-pressed": String(deger === sinif), "data-anahtar": `staj-sinif:${deger}`,
      onclick: () => { u.gorunum.stajSinifi = deger; u.ciz(); } }, ad);
    const listesi = (satirlar) => e("div", { class: "ulke-listesi" }, satirlar.map((s) => stajKarti(u, s)));
    return e("div", { class: "dar" }, geriBaglantisi(u, "stajlar/", "#profilim", "Profilim", "stajlar-geri"),
      e("div", { class: "baslik" }, e("h1", null, "Stajlar")),
      e("p", { class: "aciklama" }, "Tarihler okuduğum yılın tarihleri; senin yılında değişebilir. Başvurmadan önce sayfasına bak."),
      acilir(u, "staj-izin", "Önce bunu oku: F-1 ile staj izni", e("ul", { class: "belgeler" }, veri.cpt.kurallar.map((k) => e("li", null, k))),
        e("small", null, "Kaynak: ", veri.cpt.kaynaklar.map((adres, sira) => [sira > 0 && ", ", kaynakLinki(adres)]), `. Son kontrol: ${H.tarihYaz(veri.cpt.bakildi)}`)),
      e("div", { class: "cipler", role: "group", "aria-label": "Sınıfın" }, cip(0, "Hepsi"), [1, 2, 3, 4].map((s) => cip(s, `${s}. sınıf`))),
      takipte.length > 0 && e("section", null, e("h2", null, "Takip ettiklerin"), listesi(takipte)),
      e("section", null, e("h2", null, takipte.length ? "Öbürleri" : "Başvurabileceklerin"),
        oburleri.length ? listesi(oburleri) : e("p", { class: "aciklama" }, "Bu sınıf için listede başka staj yok.")),
      acilir(u, "staj-kapali", `Sana kapalı olanlar (${veri.kapali.length})`, e("p", { class: "aciklama" }, "F-1 öğrencisini almıyorlar, vakit harcama."),
        e("ul", { class: "belgeler" }, veri.kapali.map((s) => e("li", null, dis(s.kaynak, s.ad), e("small", null, `${s.neden}. Son kontrol: ${H.tarihYaz(s.bakildi)}`))))));
  }

  function stajKarti(u, s) {
    const { basvurular } = u.profil;
    const durum = basvurular[s.kimlik];
    const secim = e("select", { "data-anahtar": `staj-durum:${s.kimlik}`, onchange: () => {
      const { [s.kimlik]: _, ...kalan } = basvurular;
      geriAlinabilir(u, { basvurular: secim.value ? { ...kalan, [s.kimlik]: secim.value } : kalan }, "Staj takibin değişti.");
    } }, secenekler([["", "takipte değil"], ...Object.entries(H.STAJ_DURUMLARI)], durum || ""));
    return acilir(u, `staj:${s.kimlik}`, [e("b", null, s.kurum), e("span", null, s.ad),
      e("span", { class: "haplar" }, durum && hap(H.STAJ_DURUMLARI[durum], "mavi"), hap(H.STAJ_ALANLARI[s.alan].ad.toLocaleLowerCase("tr"), "gri"), hap(...ULUSLARARASI[s.uluslararasi]))],
      e("label", { class: "alan" }, e("span", null, "Başvurun"), secim),
      [["Kimler başvurabilir", s.kimler], ["Başvuru", s.basvuru], ["Uluslararası öğrenci", s.uluslararasi_not], ["Yer", s.yer], ["Ücret", s.ucret || "Yazmıyor"], ["Ayrıntı", s.beklenen]]
        .map(([ad, deger]) => deger && e("div", { class: "satir" }, e("b", null, ad), e("p", null, deger))),
      e("p", null, dis(s.kaynak, "Resmî sayfası"), e("small", null, ` Son kontrol: ${H.tarihYaz(s.bakildi)}`)));
  }

  /** Öğrendiğin programlar. u.gorunum.beceriDuzenle: o an düzenlenen becerinin anahtarı. */
  function beceriPaneli(u) {
    const { beceriler } = u.profil;
    const satir = (b, sira) => {
      const anahtar = H.beceriAnahtari(b.ad);
      if (u.gorunum.beceriDuzenle === anahtar) return e("li", { class: "beceri-duzen" }, beceriFormu(u, b, sira));
      const duzenle = () => { u.gorunum.beceriDuzenle = anahtar; u.ciz(); };
      const sil = () => geriAlinabilir(u, { beceriler: beceriler.filter((_, i) => i !== sira) }, "Beceri silindi.");
      return e("li", { class: "r beceri" },
        e("span", null, b.ad, e("small", null, `${H.BECERI_SEVIYELERI[b.seviye]}, kanıt: ${H.BECERI_KANITLARI[b.kanit]}`), b.not && e("small", null, b.not)),
        e("span", { class: "beceri-dugmeleri" },
          dugme("Düzenle", duzenle, { "aria-label": `${b.ad} becerisini düzenle`, "data-anahtar": `beceri-duzenle:${anahtar}`, "data-yedek": `beceri-secim:${anahtar}` }),
          dugme("Sil", sil, { "aria-label": `${b.ad} becerisini sil`, "data-anahtar": `beceri-sil:${anahtar}`, "data-yedek": "acilir:beceri-ekle" })));
    };
    return e("section", { class: "panel form" }, e("h2", null, "Becerilerim"),
      e("p", { class: "aciklama" }, "Beceri, okulun istediği dersin yerine sayılmaz. Zorluğu, puanı ve eksik derslerini değiştirmez."),
      beceriler.length === 0 && e("p", { class: "aciklama" }, "Öğrendiğin programları buraya ekle."),
      beceriler.length > 0 && e("ul", null, beceriler.map(satir)),
      beceriler.length < H.BECERI_SINIRI ? acilir(u, "beceri-ekle", "Beceri ekle", beceriFormu(u, null, null))
        : e("p", { class: "aciklama" }, `${H.BECERI_SINIRI} beceriye ulaştın. Yenisini eklemek için birini sil.`));
  }

  /** Ekleme (eski null) ve düzenleme formu. */
  function beceriFormu(u, eski, sira) {
    const anahtar = eski ? H.beceriAnahtari(eski.ad) : "+";      // "+" ekleme formu; adı "yeni" olan beceriyle karışmaz
    const kimlik = (alan) => `beceri-${alan}:${anahtar}`;
    const secili = !eski ? "" : H.HAZIR_BECERILER.includes(eski.ad) ? eski.ad : "diger";
    const kendi = e("input", { type: "text", maxlength: 40, autocomplete: "off", value: secili === "diger" ? eski.ad : "", "data-anahtar": kimlik("kendi") });
    const kendiAlani = e("label", { class: "alan", hidden: secili !== "diger" }, e("span", null, "Adını yaz"), kendi);
    const secim = e("select", { "data-anahtar": kimlik("secim"), onchange: () => { kendiAlani.hidden = secim.value !== "diger"; } },
      secenekler([["", "Seç"], ...H.HAZIR_BECERILER.map((ad) => [ad, ad]), ["diger", "Kendim yazacağım"]], secili));
    const seviye = e("select", { "data-anahtar": kimlik("seviye") }, secenekler(Object.entries(H.BECERI_SEVIYELERI), eski ? eski.seviye : "baslangic"));
    const kanit = e("select", { "data-anahtar": kimlik("kanit") }, secenekler(Object.entries(H.BECERI_KANITLARI), eski ? eski.kanit : "yok"));
    const not = e("input", { type: "text", maxlength: 120, autocomplete: "off", value: eski ? eski.not : "", "data-anahtar": kimlik("not") });
    const hata = e("p", { class: "uyari", role: "alert", hidden: true });
    const kaydet = (olay) => {
      const yeni = { ad: secim.value === "diger" ? kendi.value : secim.value, seviye: seviye.value, kanit: kanit.value, not: not.value };
      const sonuc = H.beceriKoy(u.profil.beceriler, yeni, sira);
      if (sonuc.hata) {
        hata.textContent = sonuc.hata;
        hata.hidden = false;
        return;
      }
      // Basılan düğme ekrandan kalkarsa odak bu becerinin Düzenle düğmesine geçsin.
      const kaydedilen = sonuc.beceriler[sira ?? sonuc.beceriler.length - 1];
      olay.currentTarget.setAttribute("data-yedek", `beceri-duzenle:${H.beceriAnahtari(kaydedilen.ad)}`);
      if (eski) u.gorunum.beceriDuzenle = null;
      geriAlinabilir(u, { beceriler: sonuc.beceriler }, eski ? "Beceri değişti." : "Beceri eklendi.");
    };
    const vazgec = () => { u.gorunum.beceriDuzenle = null; u.ciz(); };
    return e("div", { class: "form" },
      e("label", { class: "alan" }, e("span", null, "Beceri"), secim),
      kendiAlani,
      e("div", { class: "yan-yana" }, e("label", { class: "alan" }, e("span", null, "Seviye"), seviye), e("label", { class: "alan" }, e("span", null, "Kanıt"), kanit)),
      e("label", { class: "alan" }, e("span", null, "Not (isteğe bağlı)"), not),
      hata,
      dugme(eski ? "Kaydet" : "Ekle", kaydet, { "data-anahtar": kimlik("kaydet") }),
      eski && dugme("Vazgeç", vazgec, { "data-anahtar": kimlik("vazgec"), "data-yedek": `beceri-duzenle:${anahtar}` }));
  }

  /** Bitirdiğin dersler ve harfleri. Önce okulların istediği dersler, sonra rotandaki ve alman gereken öbürleri. */
  function dersPaneli(u) {
    const { profil } = u;
    const { yol } = u.portal;
    const istenen = new Set(Object.values(yol.konular).flatMap((konu) => konu.dersler));
    const obur = [...new Set([...Object.keys(R.gerekenler(profil, yol)), ...Object.keys(profil.tamam)])].filter((kod) => !istenen.has(kod));
    const grup = (anahtar, ad, kodlar) => acilir(u, anahtar, [ad, e("small", null, `${kodlar.length} dersten ${kodlar.filter((kod) => profil.tamam[kod]).length} tanesi işaretli`)],
      e("ul", { class: "isler" }, kodlar.map((kod) => dersSatiri(u, kod))));
    const { hepsi, sayisal } = H.dersOrtalamasi(profil, yol);
    return e("section", { class: "panel form" }, e("h2", null, "Aldığım dersler"),
      e("p", { class: "aciklama" }, "Bitirdiğini işaretle, harfini seç."),
      grup("dersler-istenen", "Okulların istediği dersler", [...istenen]),
      grup("dersler-obur", "Öbür derslerin", obur),
      hepsi && e("div", null, e("p", null, `Girdiğin harflerden ortalaman ${H.notYaz(hepsi.ortalama)} (${hepsi.kredi} kredi).`,
        sayisal && ` Matematik ve istatistikte ${H.notYaz(sayisal.ortalama)}.`),
      profil.ortalama !== hepsi.ortalama && dugme("Ortalamam olarak kullan", () => geriAlinabilir(u, { ortalama: hepsi.ortalama }, "Ortalaman değişti."), { "data-anahtar": "harften-ortalama" })));
  }

  function dersSatiri(u, kod) {
    const { profil } = u;
    const { baslik, kisa, kredi } = R.dersBilgisi(kod, profil, u.portal.yol);
    const alindi = Boolean(profil.tamam[kod]);
    const harfSec = (olay) => {
      const { [kod]: _, ...notlar } = profil.notlar;
      u.degistir({ notlar: olay.target.value ? { ...notlar, [kod]: olay.target.value } : notlar });
    };
    return e("li", { class: "ders" }, e("label", { class: "is" },
      e("input", { type: "checkbox", checked: alindi, "data-anahtar": `ders:${kod}`, onchange: () => u.degistir({ tamam: { ...profil.tamam, [kod]: !alindi } }) }),
      e("span", null, baslik, e("small", null, `${kredi} kredi`))),
    alindi && e("select", { "aria-label": `${kisa} harf notu`, "data-anahtar": `harf:${kod}`, onchange: harfSec },
      secenekler([["", "harf yok"], ...Object.keys(H.HARFLER).map((harf) => [harf, harf])], profil.notlar[kod] || "")));
  }

  /** Sağdaki bölüm: seni ne ilerletir, öneri grupları ve öğrenci sitelerinin linkleri. */
  function oneriler(u) {
    const { gorunum } = u;
    const not = H.gecerliNot(u.profil);
    const gruplar = H.oner(u.programlar.filter((p) => !gorunum.oneriAlani || p.alan === gorunum.oneriAlani), u.profil, u.portal.yol, u.portal.kurlar);
    const dolu = Object.entries(ONERI_GRUPLARI).filter(([ad]) => gruplar[ad].length);
    const bos = Object.entries(ONERI_GRUPLARI).filter(([ad]) => !gruplar[ad].length).map(([, [baslik]]) => baslik);
    const neye = not ? `${buyukHarfle(not.ad)} ${H.notYaz(not.sayi)}. ` : `Örnek olarak ${H.notYaz(H.ORNEK_HEDEF)} ortalamaya göre; notunu ya da hedefini girince değişir. `;
    const alanSec = (olay) => { gorunum.oneriAlani = olay.target.value; u.ciz(); };
    return [
      ilerletenler(u),
      e("section", null,
        e("div", { class: "baslik" }, e("h2", null, "Sana öneriler"),
          e("select", { class: "secim", "aria-label": "Alan", "data-anahtar": "oneri-alani", onchange: alanSec },
            secenekler([["", "Tüm alanlar"], ...Object.entries(ALANLAR)], gorunum.oneriAlani))),
        e("p", { class: "aciklama" }, neye, "Derslerin, stajların ve GRE'n de hesapta. Şartını tutmadığın program önerilmez. ABD'de yazın başlamayan ya da başlangıcı bilinmeyenler sona iner; Kanada ve Avrupa'da böyle bir şart yok."),
        dolu.map(([ad, [baslik, alt]]) => e("section", { class: "oneri-grubu" }, e("h3", null, baslik), e("p", { class: "aciklama" }, alt),
          e("ul", { class: "kartlar" }, gruplar[ad].map((oneri) => oneriKarti(u, oneri))))),
        bos.length > 0 && e("p", { class: "aciklama" }, `${gorunum.oneriAlani ? "Bu alanda" : "Şu an"} boş olan gruplar: ${bos.join("; ")}.`),
        dolu.length > 0 && e("p", { class: "aciklama" }, "Yıl ve kaynak için programa dokun."),
        kurNotu(u)),
      ogrenciSiteleri(),
    ].filter(Boolean);
  }

  function oneriKarti(u, { p, artilar, eksiler }) {
    const { prestij, ucret, cepten } = p.bilgiler;
    const { en_az } = p.sartlar.ortalama;
    const alinan = p.sinif?.ortalama ? [`sınıf ${H.TUR_ADI[p.sinif.tur]} ${H.notYaz(p.sinif.ortalama)}`]
      : en_az !== null && `en az ${H.notYaz(en_az)} istiyor`;
    const gerekce = (sinif, okunus, yazilar) => yazilar.map((yazi) => e("p", { class: sinif }, gizli(`${okunus}: `), yazi));
    const parcalar = [prestij && [`QS ${prestij.deger}${qsAlani(p)}`, isaret(prestij)],
      ucret && [dolarla(ucret, u.portal.kurlar), isaret(ucret)], alinan].filter(Boolean);
    return kart(u, p, [
      p.liste !== "garanti" ? e("p", null, parcalar.map((parca, i) => [i > 0 && ", ", parca]))
        : [e("p", { class: "haplar" }, hap(...DESTEK[p.destek.etiket]), isaret(p.bilgiler.destek)),
          e("p", null, `Destekle okul ücreti ${dolarla(cepten, u.portal.kurlar)}`, isaret(cepten), alinan && [", ", alinan])],
      gerekce("arti", "Artı", artilar), gerekce("eksi", "Eksi", eksiler),
      ISARET_YAZISI[p.bilgiler.sinif?.durum] && e("p", { class: "s" }, `Sınıf bilgisi ${ISARET_YAZISI[p.bilgiler.sinif.durum]}.`),
    ]);
  }

  /** En çok üç iş: yapınca en çok programı açan önce. */
  function ilerletenler(u) {
    const isler = H.ilerleten(u.programlar, u.profil, u.portal.yol).slice(0, 3);
    return isler.length > 0 && e("section", { class: "panel" }, e("h2", null, "Seni en çok ne ilerletir"),
      isler.map((is) => e("div", { class: "r" }, e("span", null, is.baslik, e("small", null, is.neden)),
        is.degisim && dugme("Hedeflerime ekle", () => geriAlinabilir(u, is.degisim, "Hedeflerine eklendi."), { "data-anahtar": `ilerlet:${is.id}` }))));
  }

  const ogrenciSiteleri = () => e("section", null, e("h2", null, "Öğrencilerin kabul kayıtları"),
    e("p", { class: "aciklama" }, "Bu sitelerde öğrenciler \"şu ortalamayla şuraya kabul aldım\" diye yazıyor. Yazılanları kimse doğrulamıyor, o yüzden önerilerde kullanılmıyor; fikir almak için bak."),
    e("ul", { class: "belgeler" }, OGRENCI_SITELERI.map(([adres, ad, alt]) => e("li", null, dis(adres, ad), e("small", null, alt)))));

  /** Kutudaki yazıyı seçip panoya kopyalar. Olmazsa yazı seçili kalır ve false döner. */
  async function panoyaKopyala(kutu) {
    kutu.select();
    try {
      await navigator.clipboard.writeText(kutu.value);
      return true;
    } catch {
      return document.execCommand("copy");      // eski tarayıcılar için
    }
  }

  /** Yedek'te ve "Getir"de ortak onay kutusu: ne geleceğini gösterir, "evet" demeden kayda dokunmaz. */
  function gelenOnayi(u, gelen, { nerede, uyari, evet, evetAdi, vazgecAdi, donus, yukle, vazgec }) {
    const adet = ({ ceyrek, ders }) => `${ceyrek} kapanan çeyrek, ${ders} biten ders`;
    const gelecek = H.yedekOzeti(gelen);
    return e("div", null, e("h3", null, `${nerede} ne var`),
      e("p", null, `${adet(gelecek)}.`),
      e("p", null, gelecek.gun ? `${nerede}ki son yedek tarihi: ${H.tarihYaz(gelecek.gun)}.` : `${nerede} yedek tarihi yazmıyor.`),
      e("p", { class: "s" }, `Bu cihazda şu an: ${adet(H.yedekOzeti(u.profil))}.`),
      e("p", { class: "uyari" }, uyari),
      e("div", { class: "dugmeler" },
        dugme(evet, yukle, { "data-anahtar": evetAdi, "data-yedek": donus }),
        dugme("Vazgeç", vazgec, { "data-anahtar": vazgecAdi, "data-yedek": donus })));
  }

  /** Gelen kaydı yazar ve geri dönebilmek için eskisini u.gorunum[geriAdi] içinde tutar. */
  function uzerineYaz(u, gelen, yazi, geriAdi) {
    const once = u.profil;
    geriAlinabilir(u, gelen, yazi);
    u.gorunum[geriAdi] = { once, sonra: u.profil };
    u.ciz();
  }

  /** Geri alma düğmesi: üzerine yazdıktan sonra başka bir şey değiştirmediysen sayfada durur. */
  function geriDugmesi(u, geriAdi, { yazi, sonuc, anahtar, donus }) {
    const geri = u.gorunum[geriAdi];
    if (geri?.sonra !== u.profil) return false;
    return dugme(yazi, () => { u.gorunum[geriAdi] = null; geriAlinabilir(u, geri.once, sonuc); },
      { "data-anahtar": anahtar, "data-yedek": donus });
  }

  function kayitTasima(u) {
    const cikan = e("textarea", { rows: 3, readonly: true, hidden: true, "aria-label": "Kayıt metnin", onfocus: () => cikan.select() });
    const aday = u.gorunum.tasimaAdayi;        // onay bekleyen metin
    const gelen = e("textarea", { rows: 3, placeholder: "MP1: ile başlayan metni buraya yapıştır", "aria-label": "Öbür cihazın metni", spellcheck: "false",
      "data-anahtar": "tasi-metin", oninput: () => { u.gorunum.tasimaAdayi = null; onayYeri.hidden = true; } }, aday?.metin);
    const hata = e("p", { class: "uyari", role: "alert", hidden: true });
    const kopyala = async () => {
      cikan.value = H.tasiYaz(u.profil);
      cikan.hidden = false;
      const oldu = await panoyaKopyala(cikan);
      u.bildir(oldu ? "Metin kopyalandı. Öbür cihazda Getir kutusuna yapıştır." : "Metin seçildi. Kopyala deyip öbür cihaza yapıştır.");
    };
    const getir = () => {
      hata.hidden = true;
      try {
        u.gorunum.tasimaAdayi = { metin: gelen.value, profil: H.tasiOku(gelen.value, u.portal.yol) };
      } catch (sorun) {
        u.gorunum.tasimaAdayi = null;
        onayYeri.hidden = true;
        hata.textContent = `${sorun.message} Kayıtların olduğu gibi duruyor.`;
        hata.hidden = false;
        return;
      }
      u.ciz();
      document.querySelector?.('[data-anahtar="tasi-vazgec"]')?.focus();      // Enter'a basınca kayıtların üzerine yazılmasın
    };
    const onayYeri = e("div", null, aday && gelenOnayi(u, aday.profil, {
      nerede: "Metinde", uyari: "Getirirsen bu cihazdaki bütün kayıtlarının üzerine metindekiler yazılır.",
      evet: "Evet, getir", evetAdi: "tasi-yukle", vazgecAdi: "tasi-vazgec", donus: "tasi-getir",
      yukle: () => { u.gorunum.tasimaAdayi = null; uzerineYaz(u, aday.profil, "Kayıtların geldi.", "tasimaGeri"); },
      vazgec: () => { u.gorunum.tasimaAdayi = null; u.ciz(); },
    }));
    return e("section", { class: "panel tasima" }, e("h2", null, "Kayıtlarımı taşı"),
      e("p", { class: "aciklama" }, "Yıldızların, ders rotan, işaretlerin, notun, stajların, becerilerin ve kapattığın çeyrekler başka cihaza kendiliğinden geçmez. Metni kopyala, öbür cihazda buraya yapıştır. Aynı metin yedeğin olur; içinde notun da var, herkese açık bir yere koyma."),
      e("div", { class: "iki-kutu" },
        e("div", null, e("h3", null, "Bu cihazdan al"), cikan, dugme("Metni kopyala", kopyala, { "data-anahtar": "tasi-al" })),
        e("div", null, e("h3", null, "Öbür cihazdan getir"), gelen, hata, dugme("Getir", getir, { "data-anahtar": "tasi-getir" }),
          e("small", null, "Önce ne geleceğini gösterir; onaylamadan bir şey değişmez."),
          geriDugmesi(u, "tasimaGeri", { yazi: "Getirmeyi geri al", sonuc: "Getirmeyi geri aldın.", anahtar: "tasi-geri", donus: "tasi-getir" }),
          onayYeri)));
  }

  // ---------------------------------------------------------------- 5b. Yedek

  /** Dosyayı cihaza indirir; hiçbir yere göndermez. Blob ve download bağlantısı iPhone Safari'de de çalışan yol. */
  function yedekIndir(u) {
    const kayit = H.yedekKaydi(u.profil, u.bugun);
    const adres = URL.createObjectURL(new Blob([H.tasiYaz(kayit)], { type: "application/octet-stream" }));
    const bag = e("a", { href: adres, download: H.yedekAdi(u.bugun), hidden: true });
    document.body.append(bag);
    bag.click();
    bag.remove();
    setTimeout(() => URL.revokeObjectURL(adres), 60000);      // hemen silinirse Safari dosyayı alamayabilir
    const geriler = [u.gorunum.yedekGeri, u.gorunum.tasimaGeri].filter((g) => g?.sonra === u.profil);
    u.degistir({ sonYedek: kayit.sonYedek });
    if (geriler.length) {                     // indirmek, geri alma hakkını bitirmesin
      for (const geri of geriler) geri.sonra = u.profil;
      u.ciz();
    }
    u.bildir("Yedek dosyasını indirdin.");
  }

  const yedekDugmesi = (u) => dugme("Yedeği indir", () => yedekIndir(u), { "data-anahtar": "yedek-indir" });

  /** Son yedeğin tarihi ve gerekiyorsa yenisi için öneri. */
  function yedekDurumu(u) {
    const { sonYedek } = u.profil;
    return [e("p", null, sonYedek ? `Son yedeği ${H.tarihYaz(sonYedek.gun)} günü indirdin.` : "Henüz yedek indirmedin."),
      H.yedekEski(u.profil) && e("p", { class: "uyari" }, sonYedek
        ? "Son yedekten sonra çeyrek kapattın. Yeni bir yedek indirmeni öneririm."
        : "Kapattığın çeyrek var. Bir yedek indirmeni öneririm.")];
  }

  /** Seçilen dosyayı okur. Kayda dokunmaz: sonuç onay için u.gorunum.yedekAdayi'nda bekler. */
  async function yedekSec(u, dosya) {
    let aday;
    try {
      if (dosya.size > H.YEDEK_SINIRI) throw new Error("Dosya çok büyük, portalın yedeği olamaz.");
      const metin = await dosya.text().catch(() => { throw new Error("Dosya okunamadı. Yeniden seçmeyi dene."); });
      aday = { profil: H.yedekOku(metin, u.portal.yol) };
    } catch (sorun) {
      aday = { hata: `${sorun.message} Kayıtların olduğu gibi duruyor.` };
    }
    u.gorunum.yedekAdayi = aday;
    u.ciz();
    document.querySelector?.('[data-anahtar="yedek-vazgec"]')?.focus();      // Enter'a basınca kayıtların üzerine yazılmasın
  }

  function yedekPaneli(u) {
    const aday = u.gorunum.yedekAdayi;

    const girdi = e("input", { type: "file", accept: ".txt,text/plain", hidden: true, "data-anahtar": "yedek-dosya", onchange: () => {
      const [dosya] = girdi.files;
      girdi.value = "";                     // aynı dosya yeniden seçilebilsin
      return dosya && yedekSec(u, dosya);
    } });
    const yukle = () => { u.gorunum.yedekAdayi = null; uzerineYaz(u, aday.profil, "Yedeği geri yükledin.", "yedekGeri"); };
    const vazgec = () => { u.gorunum.yedekAdayi = null; u.ciz(); };
    const onay = () => gelenOnayi(u, aday.profil, {
      nerede: "Dosyada", uyari: "Geri yüklersen bu cihazdaki bütün kayıtlarının üzerine dosyadakiler yazılır.",
      evet: "Evet, geri yükle", evetAdi: "yedek-yukle", vazgecAdi: "yedek-vazgec", donus: "yedek-sec", yukle, vazgec,
    });
    return e("section", { class: "panel tasima yedek" }, e("h2", null, "Yedek"),
      e("p", { class: "aciklama" }, "Kayıtlarını dosya olarak cihazına indir. Dosya hiçbir yere gönderilmez; içinde notun da var, herkese açık bir yere koyma."),
      yedekDurumu(u),
      e("p", { class: "aciklama" }, "Dosyanın kaydedildiğini buradan göremiyorum. İndirilenler klasöründe olduğuna bak."),
      e("div", { class: "dugmeler" }, yedekDugmesi(u), dugme("Yedekten geri yükle", () => girdi.click(), { "data-anahtar": "yedek-sec" }),
        geriDugmesi(u, "yedekGeri", { yazi: "Geri yüklemeyi geri al", sonuc: "Geri yüklemeyi geri aldın.", anahtar: "yedek-geri", donus: "yedek-sec" })),
      girdi,
      aday?.hata && e("p", { class: "uyari", role: "alert" }, aday.hata),
      aday?.profil && onay());
  }

  // ---------------------------------------------------------------- 5c. Gelişimim

  /** Yatay çubuk. oran 0 ile 1 arası. */
  function gidisCubugu(oran) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    const dolu = document.createElementNS(svg.namespaceURI, "rect");
    dolu.setAttribute("width", `${Math.round(Math.min(1, oran) * 1000) / 10}%`);
    dolu.setAttribute("height", "100%");
    svg.append(dolu);
    return svg;
  }

  /** Ortalama ve biten kredinin gidişi. Sayısı olmayan satıra çubuk çizilmez. Ekran okuyucu tabloyu okur. */
  function gidis(u, satirlar) {
    const hedefKredi = u.portal.yol.kurallar.mezuniyet_kredisi;
    const olculer = [
      { ad: "Not ortalaman", aciklama: "Tam çubuk 4,0.", enCok: 4, deger: (k) => k.ortalama, yaz: H.notYaz },
      { ad: "Biten kredi", aciklama: `Tam çubuk ${hedefKredi} kredi.`, enCok: hedefKredi, deger: (k) => k.biten, yaz: String },
    ];
    const hucre = (olcu, kayit) => (!kayit ? "kapatılmadı" : olcu.deger(kayit) === null ? "girilmedi" : olcu.yaz(olcu.deger(kayit)));
    const cubuk = (olcu, kayit) => (kayit && olcu.deger(kayit) !== null ? gidisCubugu(olcu.deger(kayit) / olcu.enCok) : e("span"));
    return e("section", null, e("h2", null, "Gidişin"),
      olculer.map((olcu) => e("div", { "aria-hidden": "true" }, e("h3", null, olcu.ad), e("p", { class: "aciklama" }, olcu.aciklama),
        e("ul", { class: "gidis" }, satirlar.map(({ ad, kayit }) => e("li", null,
          e("span", null, ad), cubuk(olcu, kayit), e("span", null, hucre(olcu, kayit))))))),
      e("div", { class: "gizli" }, e("table", null, e("caption", null, "Not ortalaman ve biten kredin, çeyrek çeyrek"),
        e("thead", null, e("tr", null, ["Çeyrek", ...olculer.map((o) => o.ad)].map((ad) => e("th", { scope: "col" }, ad)))),
        e("tbody", null, satirlar.map(({ ad, kayit }) => e("tr", null, e("th", { scope: "row" }, ad),
          olculer.map((olcu) => e("td", null, hucre(olcu, kayit)))))))));
  }

  /** Kendi adresi olan ekran: #gelisimim. Yalnızca profil.kapananlar okunur, hiçbir sayı yeniden hesaplanmaz. */
  function gelisimim(u) {
    const { yol } = u.portal;
    const satirlar = H.gelisimSatirlari(u.profil.kapananlar, yol);
    const ust = [geriBaglantisi(u, "gelisimim/", "#profilim", "Profilim", "gelisim-geri"),
      e("div", { class: "baslik" }, e("h1", null, "Gelişimim"))];
    if (!satirlar.length) {
      const ilk = yol.donemler.find((d) => d.ders);
      return e("div", { class: "dar" }, ust,
        e("p", null, "Kapattığın her çeyreğin sayıları burada yan yana durur; neyin nasıl değiştiğini görürsün."),
        e("p", null, ilk.baslar <= u.bugun ? "İlk kapanışı şimdi yapabilirsin."
          : `İlk kapanışı ${ilk.ad} çeyreği başlayınca, ${H.tarihYaz(ilk.baslar)} gününden itibaren yapabilirsin.`),
        e("p", null, e("a", { class: "dugme", href: "#yol", "data-anahtar": "gelisim-yol" }, "Yol haritam")));
    }
    const ortalamasiz = satirlar.some((s) => s.kayit && s.kayit.ortalama === null);
    return e("div", { class: "dar" }, ust,
      e("p", { class: "aciklama" }, "Sayılar çeyreği kapattığın gün saklananlar; sonradan yeniden hesaplanmaz. "
        + "Denk ve güvenli okul sayıları, okulların verisi değişince de bir kapanıştan öbürüne oynayabilir."),
      ortalamasiz && e("p", { class: "aciklama" }, "Ortalama girmeden kapattığın çeyrekte denk ve güvenli sayıları gerçek notuna göre değil: "
        + "hedef girdiysen ona göre sayıldı, girmediysen 0 görünebilir."),
      gidis(u, satirlar),
      e("section", null, e("h2", null, "Çeyrek çeyrek"), satirlar.map(({ ad, kayit }) => e("section", null, e("h3", null, ad),
        kayit ? [
          satir("Not ortalaman", kayit.ortalama === null ? "girilmedi" : H.notYaz(kayit.ortalama)),
          satir("Biten kredi", String(kayit.biten)),
          satir("Staj sayısı", String(kayit.staj)),
          satir("Beceri sayısı", String(kayit.beceri)),
          satir("Denk okul sayısı", String(kayit.denk)),
          satir("Güvenli okul sayısı", String(kayit.guvenli)),
        ] : e("p", { class: "aciklama" }, "kapatılmadı")))));
  }

  // ---------------------------------------------------------------- 6. Yol haritam

  /** Dersleri kullanıcı seçer; öneriler ve uyarılar rota.js'ten gelir. Telefonda sıra: hedefler, rota, gerekenler. */
  function yolHaritam(u) {
    const { yol } = u.portal;
    const donemler = R.donemler(u.profil, yol);
    const simdi = donemler.findIndex((d) => d.ad === R.simdikiDonem(yol, u.bugun));      // harita başlamadıysa -1
    const etiketler = { [simdi]: "şimdi", [simdi + 1]: "sırada" };
    u.gorunum.acikDonemler ||= new Set([donemler[simdi]?.ad, donemler[simdi + 1]?.ad]);
    return e("div", null, e("div", { class: "baslik" }, e("h1", null, "Yol haritam")),
      e("div", { class: "rota" }, hedefPaneli(u),
        e("section", { class: "rota-yol" }, e("h2", null, "Çeyrek çeyrek rotan"),
          e("p", { class: "aciklama" }, "Dersleri sen seçersin. Öneriler bölümünün, hedeflerinin ve masterların istediği derslerden çıkar, sen seçtikçe yeniden dağılır. Bitirdiğin dersi işaretle."),
          e("ol", { class: "yol donemler" }, donemler.map((d, sira) => ceyrek(u, d, etiketler[sira]))),
          e("p", { class: "aciklama" }, "Hangi dersin hangi çeyrekte açıldığı okulun kayıt ekranında yazar. Seçtiklerini her çeyrek danışmanınla doğrula. "
            + "Rotan bu cihazda durur, öbür cihaza Profilim'deki Kayıtlarımı taşı ile geçer."),
          e("small", null, `Louisiana Tech ${yol.katalog.yil} kataloğu: `, dis(yol.katalog.bolum, "Business Economics"), ", ", dis(yol.katalog.minor, "math minor"), ", ",
            dis(yol.katalog.dersler, "ders açıklamaları"), ", ", dis(yol.katalog.kurallar, "kredi kuralları"), ", ", dis(yol.katalog.takvim, "takvim"),
            `. Son kontrol: ${H.tarihYaz(yol.katalog.bakildi)}`)),
        gerekenlerPaneli(u)));
  }

  /** Dersi bir çeyreğe koyar ya da taşır; donem null ise rotadan çıkarır. */
  function rotaDegistir(u, kod, donem) {
    const { yol } = u.portal;
    const { kisa } = R.dersBilgisi(kod, u.profil, yol);
    geriAlinabilir(u, R.rotayaKoy(u.profil, kod, donem, yol), donem ? `${kisa} şimdi ${donem} çeyreğinde.` : `${kisa} rotandan çıktı.`);
  }

  /** Haritadaki bir çeyrek. Kapalıyken seçtiklerin, daha seçmediysen önerilenler görünür. */
  function ceyrek(u, d, etiket) {
    const { acikDonemler } = u.gorunum;
    const hepsi = [...d.dersler, ...d.isler];
    const biten = hepsi.filter((x) => x.bitti).length;
    const durum = biten > 0 && biten === hepsi.length && !d.oneriler.length ? "bitti" : d.dersler.length ? "secildi" : d.ders ? "secilmedi" : "";
    const kisalar = (dersler) => dersler.map((ders) => ders.kisa).join(", ");
    const icinde = d.dersler.length ? kisalar(d.dersler) : d.oneriler.length ? `Önerilen: ${kisalar(d.oneriler)}` : d.isler[0]?.ad;
    const sayilar = [d.dersler.length > 0 ? `${d.dersler.length} ders, ${d.kredi} kredi` : d.istege_bagli ? "isteğe bağlı" : d.oneriler.length > 0 && "daha ders seçmedin",
      biten > 0 && `${hepsi.length} işin ${H.ekli(biten)} bitti`].filter(Boolean).join(", ");
    const govde = e("div");
    const doldur = () => { if (!govde.childNodes.length) govde.append(...ceyrekIci(u, d)); };      // kapalı çeyreğin içi açılınca çizilir
    if (acikDonemler.has(d.ad)) doldur();
    const acKapa = (olay) => { acikDonemler[olay.target.open ? "add" : "delete"](d.ad); if (olay.target.open) doldur(); };
    return e("li", { class: `adim donem ${durum}` },
      e("span", { class: `durak ${{ bitti: "tamam", secildi: "planinda" }[durum] || ""}` }),
      e("details", { open: acikDonemler.has(d.ad), ontoggle: acKapa },
        e("summary", { "data-anahtar": `donem:${d.ad}` }, e("b", null, d.ad), etiket && hap(etiket, "mavi"),
          icinde && e("span", { class: "icinde" }, icinde), sayilar && e("small", null, `${buyukHarfle(sayilar)}.`)),
        govde),
      kapanabilir(u, d) && e("a", { class: "dugme", href: `#ceyrek/${encodeURIComponent(d.ad)}`, "data-anahtar": `kapat:${d.ad}`,
        "aria-label": `${d.ad}: ${kapatmaAdi(u, d)}` }, kapatmaAdi(u, d)));
  }

  /** Çeyreğin içi: seçtiklerin, önerilenler, başka ders listesi ve yapılacak işler. */
  function ceyrekIci(u, d) {
    const bolum = (baslik, ...icerik) => e("section", null, e("h3", null, baslik), icerik);
    const bosNotu = d.istege_bagli ? "Bu yaz için öneri yok. Buraya ders koyarsan öbür çeyrekler hafifler."
      : d.basladi ? "Çeyrek başladığı için yeni öneri yok. Aldığın dersleri listeden ekleyebilirsin." : "Bu çeyrek için başka öneri yok.";
    return [
      d.ilk_ders && e("p", { class: "aciklama" }, `İlk ders ${H.tarihYaz(d.ilk_ders)}, son ders ${H.tarihYaz(d.son_ders)}.`),
      d.dersler.length > 0 && bolum("Seçtiklerin", e("ul", null, d.dersler.map((ders) => secilenDers(u, d, ders))), d.notlar.map((not) => e("p", { class: "uyari" }, not))),
      d.ders && bolum("Önerilenler", d.oneriler.length ? e("ul", null, d.oneriler.map((ders, sira) => onerilenDers(u, d, ders, sira))) : e("p", { class: "aciklama" }, bosNotu),
        baskaDers(u, d)),
      d.isler.length > 0 && bolum("Yapılacaklar", e("ul", null, d.isler.map((is) => e("li", null, e("label", { class: is.bitti ? "is bitti" : "is" },
        e("input", { type: "checkbox", checked: is.bitti, disabled: Boolean(is.kendiliginden), "data-anahtar": `is:${is.id}`, onchange: () => u.isaretle(is.id) }),
        e("span", null, is.ad, (is.ayrinti || is.kaynak || is.kendiliginden) && e("small", null, is.ayrinti, is.kaynak && [" ", dis(is.kaynak, "Kaynak")],
          is.kendiliginden && ` ${is.kendiliginden}`,
          is.id === "aleks-okul" && is.bitti && ` Sayılan sonuç: ${R.yerlestirme(u.profil, u.portal.yol).ad}. Farklıysa yukarıdaki Hedeflerim'de değiştir.`))))))),
    ].filter(Boolean);
  }

  /** Rotandaki ders. Seçmelinin adını kendin yazarsın; listede olmayan dersin kredisini de seçersin. */
  function secilenDers(u, d, ders) {
    const { kod } = ders;
    const { profil } = u;
    const kimlik = `is-${kod.replace(" ", "-")}`;
    const adYaz = (olay) => {
      const { [kod]: _, ...adlar } = profil.dersAdi;
      const ad = olay.target.value.trim();
      u.degistir({ dersAdi: ad ? { ...adlar, [kod]: ad } : adlar });
    };
    const bosAdi = u.portal.yol.dersler[kod].ad;
    const alan = ders.secmeli && [
      e("input", { type: "text", maxlength: 60, autocomplete: "off", value: profil.dersAdi[kod] || "", placeholder: bosAdi, "aria-label": `${bosAdi}: dersin adı`,
        list: ders.secenekler && `${kimlik}-liste`, "data-anahtar": `ad:${kod}`, onchange: adYaz }),
      ders.secenekler && e("datalist", { id: `${kimlik}-liste` }, ders.secenekler.map((ad) => e("option", { value: ad })))];
    const krediSec = ders.grup === "ek" && e("select", { class: "secim", "aria-label": `${ders.kisa}: kredisi`, "data-anahtar": `kredi:${kod}`,
      onchange: (olay) => u.degistir({ ekKredi: { ...profil.ekKredi, [kod]: Number(olay.target.value) } }) }, secenekler([1, 2, 3, 4].map((k) => [k, `${k} kredi`]), ders.kredi));
    const adsiz = ders.secmeli && !profil.dersAdi[kod];
    const alt = [ders.secmeli && !adsiz && `${bosAdi}.`, !krediSec && `${ders.kredi} kredi.`, adsiz && "Adını yaz.", !ders.bitti && (adsiz || !ders.secmeli) && ders.not && `${ders.not}.`,
      Object.hasOwn(profil.kapananlar, d.ad) && !profil.tamam[kod] && "Sonucu bekleniyor."];
    return e("li", { class: ders.bitti ? "rota-ders bitti" : "rota-ders" },
      e("input", { type: "checkbox", class: "kutu", id: kimlik, checked: ders.bitti, "aria-label": `${ders.baslik}: bitirdim`, "data-anahtar": `is:${kod}`, onchange: () => u.isaretle(kod) }),
      e("div", null, alan || e("label", { for: kimlik }, ders.baslik), e("small", null, alt.filter(Boolean).join(" ")), krediSec,
        ders.uyarilar.map((uyari) => e("p", { class: "ders-uyari" }, uyari))),
      ceyrekSec(u, ders, { yazi: "Değiştir", simdiki: d.ad, anahtar: `tasi:${kod}`, yedek: `donem:${d.ad}` }));
  }

  const onerilenDers = (u, d, ders, sira) => e("li", { class: "r" },
    e("div", null, ders.baslik, e("small", null, `${ders.kredi} kredi. ${H.dersNedeni(ders.kod, u.programlar, u.profil, u.portal.yol)}`)),
    dugme("Ekle", () => rotaDegistir(u, ders.kod, d.ad), { "aria-label": `${ders.baslik}: ${d.ad} çeyreğine ekle`, "data-anahtar": `oner:${d.ad}:${sira}`, "data-yedek": `donem:${d.ad}` }));

  function baskaDers(u, d) {
    const liste = e("select", { class: "secim", "aria-label": `${d.ad} için başka ders`, "data-anahtar": `baska:${d.ad}` }, e("option", { value: "" }, "Başka ders seç"),
      R.secilebilirler(u.profil, u.portal.yol).map((grup) => e("optgroup", { label: grup.ad }, grup.dersler.map((ders) => e("option", { value: ders.kod }, ders.baslik)))));
    return e("div", { class: "baska" }, liste, dugme("Ekle", () => (liste.value ? rotaDegistir(u, liste.value, d.ad) : liste.focus()),
      { "aria-label": `Seçtiğin dersi ${d.ad} çeyreğine ekle`, "data-anahtar": `baska-ekle:${d.ad}` }));
  }

  /** Dersin çeyreğini seçtiren liste. Rotadaysa sonunda "Rotadan çıkar" da vardır. */
  function ceyrekSec(u, { kod, baslik }, { yazi, simdiki, anahtar, yedek }) {
    const { yol } = u.portal;
    const onerilen = R.oneriler(u.profil, yol).zaman[kod];
    const ceyrekler = yol.donemler.filter((d) => d.ders && !(yazi && d.ad === simdiki)).map((d) => d.ad);
    return e("select", { class: "secim", "aria-label": `${baslik}: çeyreği`, "data-anahtar": anahtar, "data-yedek": yedek,
      onchange: (olay) => rotaDegistir(u, kod, olay.target.value === "cikar" ? null : olay.target.value) },
    yazi && e("option", { value: "", selected: true, disabled: true }, yazi),
    ceyrekler.map((ad) => e("option", { value: ad, selected: !yazi && ad === simdiki }, ad === onerilen ? `${ad} (öneri)` : ad)),
    simdiki && e("option", { value: "cikar" }, "Rotadan çıkar"));
  }

  const GEREKEN_GRUPLARI = { baslangic: ["Başlangıç matematiği"], bolum: ["Bölüm dersleri"], minor: ["Math minor", "Başka bir ileri matematik dersi koyarsan listenin sonundakinin yerine geçer."],
    programlama: ["Programlama"], secmeli: ["Seçmeliler", "Başka bir seçmeli koyarsan önerilen listeden çıkar."], onkosul: ["Seçtiklerinin ön koşulları"], serbest: ["Serbest dersler"] };

  /** Mezuniyete kadar bütün dersler, grup grup. Çeyreği buradan da seçilir. */
  function gerekenlerPaneli(u) {
    const { profil } = u;
    const { yol } = u.portal;
    const gerekli = R.gerekenler(profil, yol);
    const rotada = R.rotaZamanlari(profil);
    const { sigmayan } = R.oneriler(profil, yol);
    const kredi = R.toplamKredi(profil, yol);
    const satir = (kod) => {
      const ders = R.dersBilgisi(kod, profil, yol);
      const tur = yol.secmeliler[ders.grup];
      return e("li", { class: "r" }, e("span", null, ders.baslik, e("small", null, [`${ders.kredi} kredi`, tur && gerekli[kod] === "secmeli" && !ders.secmeli && tur.ad.toLocaleLowerCase("tr")].filter(Boolean).join(", "))),
        R.dersBitti(profil, kod) ? hap(...DURUM.tamam)
          : ceyrekSec(u, ders, { yazi: rotada[kod] ? null : "Çeyrek seç", simdiki: rotada[kod], anahtar: `gerek:${kod}` }));
    };
    const grup = ([anahtar, [ad, aciklama]]) => {
      const kodlar = Object.keys(gerekli).filter((kod) => gerekli[kod] === anahtar);
      const biten = kodlar.filter((kod) => R.dersBitti(profil, kod)).length;
      const planli = kodlar.filter((kod) => rotada[kod] && !R.dersBitti(profil, kod)).length;      // rotanda ama bitmemiş
      const parcalar = [biten && `${H.ekli(biten)} tamam`, planli && `${H.ekli(planli)} rotanda`].filter(Boolean).join(", ");
      const durum = !parcalar ? `${kodlar.length} ders, daha seçmedin` : biten === kodlar.length ? `${kodlar.length} ders, hepsi tamam`
        : planli === kodlar.length ? `${kodlar.length} ders, hepsi rotanda` : `${kodlar.length} dersten ${parcalar}`;
      return kodlar.length > 0 && acilir(u, `gereken:${anahtar}`, [ad, e("small", null, durum)], aciklama && e("p", { class: "aciklama" }, aciklama), e("ul", null, kodlar.map(satir)));
    };
    return e("section", { class: "panel form rota-gerek" }, e("h2", null, "Alman gerekenler"),
      // Biten ve rotaya konan krediler ayrı yazılır. ALEKS kredisi ikisine de katılmaz: seçtiğin hedefe bağlı.
      e("p", { class: "aciklama" }, `Bitirdiğin derslerden ${kredi.biten - kredi.aleks} kredin var. Rotana koyup henüz bitirmediğin derslerden ${kredi.rotada - kredi.biten} kredi var.`,
        kredi.aleks > 0 && (R.aleksGirildi(profil) ? ` ALEKS sonucundan (${R.yerlestirme(profil, yol).ad}) ${kredi.aleks} kredi daha geliyor.`
          : ` ALEKS kredisi, Hedeflerim'de seçtiğin sonuca (${R.yerlestirme(profil, yol).ad}) bağlı: o sonucu alırsan ${kredi.aleks} kredi daha gelir.`),
        ` ${kredi.aleks ? "Listedekilerin hepsi ve ALEKS kredisiyle" : "Listedekilerin hepsiyle"} ${kredi.toplam} kredi oluyor, mezuniyet için en az ${yol.kurallar.mezuniyet_kredisi} gerekiyor.`),
      e("span", { class: "cubuk", "aria-hidden": "true" }, e("span", { style: `width:${(kredi.rotada / kredi.toplam) * 100}%` })),
      sigmayan.length > 0 && e("p", { class: "uyari" }, `Kalan çeyreklere sığmayan ${sigmayan.length} ders var: ${sigmayan.slice(0, 5).map((kod) => R.dersBilgisi(kod, profil, yol).kisa).join(", ")}${sigmayan.length > 5 ? "…" : "."} `,
        "Yaz çeyreğine ders koymayı ya da bir çeyrekte dört ders almayı dene."),
      Object.entries(GEREKEN_GRUPLARI).map(grup));
  }

  /** ALEKS sonucun, math minor, programlama ve staj. Telefonda kapalı durur, özeti görünür. */
  function hedefPaneli(u) {
    const { profil } = u;
    const { yol } = u.portal;
    const icerik = [
      e("p", { class: "aciklama" }, "Öneriler buna göre değişir. Notun, harflerin ve stajların ", e("a", { href: "#profilim" }, "Profilim"), " ekranında."),
      e("fieldset", null, e("legend", null, R.aleksGirildi(profil) ? "ALEKS sonucun" : "ALEKS hedefin"),
        e("small", null, R.aleksGirildi(profil) ? "Seçili olan, sınav sonucun sayılıyor. Farklıysa doğrusunu seç."
          : "Sınava girince Bahar 2027 yapılacaklarında «9 Mart 2027: ALEKS'e okulda gir» kutusunu işaretle ve sonucunu burada seç."),
        yol.yerlestirme.map(({ id, ad, alt }) => e("label", { class: "secenek" },
          e("input", { type: "radio", name: "aleks", checked: profil.aleks === id, "data-anahtar": `aleks:${id}`, onchange: () => u.degistir({ aleks: id }) }),
          e("span", null, ad, e("small", null, `${alt}.`)))),
        e("small", null, dis(yol.katalog.yerlestirme, "Yerleştirme kuralı"))),
      hedefAnahtarlari(profil, (yeni) => u.degistir(yeni))];
    if (u.genis.matches) return e("section", { class: "panel form rota-hedef" }, e("h2", null, "Hedeflerim"), icerik);
    const ozet = [`ALEKS ${R.aleksGirildi(profil) ? "" : "hedefi "}${R.yerlestirme(profil, yol).ad}`, profil.minor && "math minor", profil.programlama && "programlama", `${profil.staj || "hiç"} staj`].filter(Boolean).join(", ");
    return e("section", { class: "panel rota-hedef" }, acilir(u, "hedefler", [e("b", null, "Hedeflerim"), e("small", null, ozet)], e("div", { class: "form" }, icerik)));
  }

  /** Math minor, programlama ve staj: hem hedeflerinde hem "Şöyle olursa"da kullanılır. */
  function hedefAnahtarlari(deger, degisince) {
    const acKapa = (anahtar, ad, alt) => e("label", { class: "secenek" },
      e("input", { type: "checkbox", role: "switch", checked: deger[anahtar], "data-anahtar": `ayar:${anahtar}`, onchange: () => degisince({ [anahtar]: !deger[anahtar] }) }),
      e("span", null, ad, e("small", null, alt)));
    return [acKapa("minor", "Math minor", "24 kredi: calculus, lineer cebir, olasılık"),
      acKapa("programlama", "Programlama dersleri", "CIS 3153 ve CIS 3233, iki işletme seçmelisi yerine"),
      e("fieldset", null, e("legend", null, "Başvuruya kadar yapacağın staj"), e("div", { class: "cipler" }, [0, 1, 2].map((sayi) => e("button",
        { type: "button", "aria-pressed": String(deger.staj === sayi), "data-anahtar": `ayar:staj:${sayi}`, onclick: () => degisince({ staj: sayi }) }, sayi))))];
  }

  // ---------------------------------------------------------------- 6b. Çeyreği kapat

  /** Başlamış ya da bitmiş ders çeyreği kapatılabilir. Kapattığın çeyrek hep açılır. */
  const kapanabilir = (u, d) => d.ders && (d.baslar <= u.bugun || Object.hasOwn(u.profil.kapananlar, d.ad));

  /** Yol haritam'daki düğmenin yazısı. Sonraki çeyrek kapandıysa burada yalnızca geç gelen not girilir. */
  const kapatmaAdi = (u, d) => (H.sonrakiKapanis(u.profil.kapananlar, d.ad, u.portal.yol) ? "Geç gelen notu gir"
    : Object.hasOwn(u.profil.kapananlar, d.ad) ? "Kapanışı düzelt" : "Çeyreği kapat");

  /** Kendi adresi olan ekran: #ceyrek/<çeyrek adı> */
  function ceyrekKapat(u, ad) {
    const { yol } = u.portal;
    const geri = geriBaglantisi(u, `ceyrek/${ad}`, "#yol", "Yol haritam", "kapanis-geri");
    const acilamaz = (baslik, yazi) => e("div", { class: "dar" }, geri, e("div", { class: "bos" }, e("h1", null, baslik), e("p", null, yazi)));
    const d = yol.donemler.find((x) => x.ad === ad && x.ders);
    if (!d) return acilamaz("Böyle bir çeyrek yok", "Adres yanlış ya da değişmiş. Yol haritam'dan bir çeyrek seç.");
    if (!kapanabilir(u, d)) return acilamaz(`${ad} daha başlamadı`, "Çeyrek başlayınca buradan kapatabilirsin.");

    // İlk kapanışta karşılaştırmak için: bu ekranı ilk açtığın andaki profil.
    u.gorunum.ceyrekAcilis ||= {};
    u.gorunum.ceyrekAcilis[ad] ||= u.profil;
    const kayit = u.profil.kapananlar[ad];
    const son = u.gorunum.ceyrekOzeti;

    const sonraki = H.sonrakiKapanis(u.profil.kapananlar, ad, yol);

    const kapat = (olay) => {
      const hatali = olay.currentTarget?.closest(".dar").querySelector("[aria-invalid=true]");
      if (hatali) return hatali.focus();        // geçersiz ortalama düzelmeden kapanmasın
      const yeni = H.kapanisKaydi(u.programlar, u.profil, yol, u.bugun);
      const onceki = H.oncekiKapanis(u.profil.kapananlar, ad, yol);
      const baz = onceki ? onceki.kayit : H.kapanisKaydi(u.programlar, u.gorunum.ceyrekAcilis[ad], yol, u.bugun);
      u.gorunum.ceyrekOzeti = { kayit: yeni, karsi: onceki && onceki.ad, fark: H.kapanisFarki(baz, yeni),
        okulYok: Object.keys(baz.okullar).length === 0 };
      geriAlinabilir(u, { kapananlar: H.kapanisEkle(u.profil.kapananlar, ad, yeni, yol) }, kayit ? `${ad} kaydı yenilendi.` : `${ad} kapandı.`);
    };
    const geriAl = () => {
      const { [ad]: _, ...kalan } = u.profil.kapananlar;
      geriAlinabilir(u, { kapananlar: kalan }, `${ad} kapatması geri alındı.`);
    };

    const dersler = u.profil.rota[ad] || [];
    const { hepsi } = H.dersOrtalamasi(u.profil, yol);
    return e("div", { class: "dar" }, geri,
      e("div", { class: "baslik" }, e("h1", null, `${ad} çeyreği`)),
      e("p", { class: "aciklama" }, sonraki
        ? `Sonra ${sonraki} çeyreğini kapattın; buradaki kapanış artık değişmez. Geç gelen notu yine girebilirsin, sıradaki kapanışta görünür.`
        : kayit ? `Bu çeyreği ${H.tarihYaz(kayit.gun)} günü kapattın. Düzeltip yeniden kapatırsan yalnızca bu çeyreğin kaydı yenilenir.`
        : "Notlarını gir, yaptıklarını ekle, en altta çeyreği kapat. Boş not engel değil, sonra da girebilirsin."),
      e("section", null, e("h2", null, "Derslerin ve harflerin"),
        dersler.length ? e("ul", null, dersler.map((kod) => kapanisDersi(u, kod)))
          : e("p", { class: "aciklama" }, "Bu çeyreğin rotasında ders yok. Yine de kapatabilirsin. Ders eklemek istersen ",
            e("a", { href: "#yol", "data-anahtar": "kapanis-rota" }, "Yol haritam"), "'a dön.")),
      e("section", { class: "panel form" }, e("h2", null, "Not ortalaman"),
        sayiAlani(u, "ortalama", "Not ortalaman", "4 üzerinden; yoksa boş bırak", "decimal", 0, 4, (s) => Math.round(s * 100) / 100),
        hepsi && e("p", { class: "aciklama" }, `Portaldaki derslerin ortalaması: ${H.notYaz(hepsi.ortalama)} (${hepsi.kredi} kredi).`)),
      e("p", { class: "aciklama" }, "Bu çeyrekte staj yaptıysan ya da bir şey öğrendiysen aşağıya ekle."),
      stajPaneli(u),
      beceriPaneli(u),
      // Özet, yalnızca ait olduğu kayıt hâlâ duruyorsa görünür.
      kayit && son?.kayit === kayit && kapanisOzeti(u, ad, son),
      kayit && son?.kayit === kayit && e("section", { class: "panel yedek" }, e("h2", null, "Yedek al"),
        e("p", { class: "aciklama" }, "İstersen kayıtlarını şimdi dosya olarak indir. Zorunlu değil."),
        yedekDurumu(u),
        e("div", { class: "dugmeler" }, yedekDugmesi(u))),
      kayit && e("section", null, e("h2", null, "Kapanışta saklanan"),
        satir("Not ortalaman", kayit.ortalama === null ? "girilmedi" : H.notYaz(kayit.ortalama)),
        satir("Biten kredi", String(kayit.biten)),
        satir("Staj ve beceri", `${kayit.staj} staj, ${kayit.beceri} beceri`),
        satir("Okullar", `${kayit.denk} denk, ${kayit.guvenli} güvenli`),
        kayit.ortalama === null && e("p", { class: "aciklama" }, "Ortalaman girilmediği için okullar hedeflediğin ortalamaya göre sayıldı; hedefin de yoksa 0 görünebilir.")),
      !sonraki && e("div", { class: "dugmeler" },
        dugme(kayit ? "Yeniden kapat" : "Çeyreği kapat", kapat, { class: "dugme ana", "data-anahtar": "ceyrek-kapat" }),
        kayit && dugme("Kapatmayı geri al", geriAl, { "data-anahtar": "ceyrek-geri-al", "data-yedek": "ceyrek-kapat" })));
  }

  /** Rotadaki bir ders. Harf seçince ders işaretlenir; "harf yok" seçince yeniden sonucu beklenir. */
  function kapanisDersi(u, kod) {
    const { profil } = u;
    const { baslik, kisa, kredi } = R.dersBilgisi(kod, profil, u.portal.yol);
    const alindi = Boolean(profil.tamam[kod]);
    const harf = alindi ? profil.notlar[kod] || "" : "";
    const durum = !alindi ? "sonucu bekleniyor" : harf === "F" ? "F aldın, bitmiş sayılmıyor" : harf ? "tamamlandı" : "bitirdin, harfini girmedin";
    const harfSec = (olay) => {
      const secilen = olay.target.value;
      const { [kod]: eskiNot, ...notlar } = u.profil.notlar;
      const { [kod]: eskiIsaret, ...tamam } = u.profil.tamam;
      u.degistir(secilen ? { notlar: { ...notlar, [kod]: secilen }, tamam: { ...tamam, [kod]: true } } : { notlar, tamam });
    };
    return e("li", { class: "r kapanis-ders" },
      e("span", null, baslik, e("small", null, `${kredi} kredi, ${durum}`)),
      e("select", { class: "secim", "aria-label": `${kisa} harf notu`, "data-anahtar": `kapanis-harf:${kod}`, onchange: harfSec },
        secenekler([["", "harf yok"], ...Object.keys(H.HARFLER).map((h) => [h, h])], harf)));
  }

  /** Kapatınca ne değişti. karsi: karşılaştırılan çeyrek; null ise bu ekranı ilk açtığın an. */
  function kapanisOzeti(u, ad, { karsi, fark, okulYok }) {
    const notu = (sayi) => (sayi === null ? "girilmedi" : H.notYaz(sayi));
    const program = (kimlik) => {
      const p = u.programlar.find((x) => x.kimlik === kimlik);
      return e("a", { href: `#okul/${kimlik}` }, `${p.okul}, ${p.program}`);
    };
    const zorluklar = (f) => e("p", { class: "haplar" }, zorlukHapi({ etiket: f.once }),
      e("span", { class: "s", "aria-hidden": "true" }, "→"), gizli("yerine"), zorlukHapi({ etiket: f.sonra }));
    const liste = (baslik, satirlar) => satirlar.length > 0 && [e("h3", null, baslik), e("ul", { class: "belgeler" }, satirlar)];
    const neyle = !karsi ? "Bu çeyrekten önce kapattığın çeyrek yok: bu ekranı ilk açtığın andaki hâlinle karşılaştırdım."
      : karsi === ad ? "Bu çeyreği bir önceki kapatışınla karşılaştırdım." : `${karsi} kapanışınla karşılaştırdım.`;
    return e("section", { class: "panel" }, e("h2", null, "Ne değişti"),
      e("p", { class: "aciklama" }, neyle),
      okulYok && e("p", { class: "aciklama" }, "Karşılaştıracak okul listesi saklanmamış, okulları karşılaştıramadım."),
      fark.ayni && e("p", null, fark.veri.length ? "Ortalaman, kredin, stajın ve becerin aynı." : "Hiçbir şey değişmedi."),
      fark.ortalama && e("p", null, `Not ortalaman: ${notu(fark.ortalama[0])} → ${notu(fark.ortalama[1])}`),
      fark.biten && e("p", null, `Biten kredin: ${fark.biten[0]} → ${fark.biten[1]}`),
      fark.staj && e("p", null, `Staj sayın: ${fark.staj[0]} → ${fark.staj[1]}`),
      fark.beceri && e("p", null, `Beceri sayın: ${fark.beceri[0]} → ${fark.beceri[1]}`),
      liste("Zorluğu değişen okullar", fark.degisen.map((f) => e("li", null, program(f.kimlik), zorluklar(f)))),
      liste("Eksik zorunlu dersi kalmayan programlar", fark.tamamlanan.map((kimlik) => e("li", null, program(kimlik)))),
      fark.tamamlanan.length > 0 && e("p", { class: "aciklama" }, "Bu, derslerin bittiği demek değil: rotandaki ve alacakların arasındaki dersler de sayılıyor."),
      fark.veri.length > 0 && e("p", { class: "aciklama" }, "Aşağıdakilerde okulun bilgisi de değişti. Fark senden mi okuldan mı, ayıramadım."),
      liste("Okulun bilgisi de değişti", fark.veri.map((f) => e("li", null, program(f.kimlik),
        f.zorlukVeriden && zorluklar(f),
        f.dersVeriden && e("small", null, f.eksik ? "Zorunlu ders eksiğin var görünüyor." : "Zorunlu ders eksiğin kalmamış görünüyor.")))));
  }

  // ---------------------------------------------------------------- 7. Şöyle olursa

  function soyleOlursa(u) {
    const sonuc = e("div", { "aria-live": "polite" });
    const deneme = () => ({ ...u.profil, ...u.gorunum.deneme });
    const doldur = () => sonuc.replaceChildren(...denemeSonucu(u, deneme()));
    const dene = (yeni) => Object.assign(u.gorunum.deneme, yeni);
    const simdi = deneme();
    const [notAlani, notAdi] = u.profil.ortalama === null ? ["hedef", "Hedeflediğin ortalama"] : ["ortalama", "Not ortalaman"];
    doldur();
    return e("div", null, e("div", { class: "baslik" }, e("h1", null, "Şöyle olursa")),
      e("div", { class: "iki-sutun" },
        e("section", { class: "panel form" }, e("p", { class: "aciklama" }, "Bir şeyi değiştir, sonucu hemen gör. Deneme kaydedilmez."),
          kaydirici({ ad: notAdi, en_az: Math.min(2.5, Math.floor((u.profil[notAlani] ?? 2.5) * 20) / 20), en_cok: 4, adim: 0.05, bos: H.ORNEK_HEDEF, deger: simdi[notAlani], yaz: H.notYaz,
            anahtar: "dene:ortalama", surerken: (sayi) => { dene({ [notAlani]: sayi }); doldur(); } }),
          kaydirici({ ad: "GRE sayısal", en_az: Math.min(145, u.profil.gre ?? 145), en_cok: 170, adim: 1, bos: 160, deger: simdi.gre, yaz: String,
            anahtar: "dene:gre", surerken: (sayi) => { dene({ gre: sayi }); doldur(); } }),
          hedefAnahtarlari(simdi, (yeni) => { dene(yeni); u.ciz(); })),
        sonuc));
  }

  function denemeSonucu(u, deneme) {
    const alanlar = ["ortalama", "hedef", "gre", "minor", "programlama", "staj"];
    const ayni = alanlar.every((a) => deneme[a] === u.profil[a]);
    const sonuc = H.dene(u.programlar, u.profil, deneme, u.portal.yol);
    const acik = u.programlar.filter((p) => !p.engel);
    const sayac = (ad, [once, sonra], toplam) => e("div", { class: "sayac" },
      e("strong", null, once === sonra ? sonra : [once, e("span", { class: "s", "aria-hidden": "true" }, " → "), gizli(" iken "), sonra]),
      e("span", null, ad, e("small", null, `${toplam} program içinde`)));
    return [
      e("section", null, e("h2", null, "Zorunlu dersi eksik olmayan"),
        sayac("Bütün programlar", sonuc.dersTamam, acik.length),
        sayac("Garanti seçenekler", sonuc.garantiAcik, acik.filter((p) => p.liste === "garanti").length)),
      e("section", null, e("h2", null, "Zorluğu değişenler"),
        sonuc.degisen.length === 0 && e("p", { class: "aciklama" }, ayni ? "Şu an profilindeki değerler görünüyor." : "Bu değişiklik hiçbir programın zorluğunu değiştirmiyor."),
        e("ul", { class: "kartlar" }, sonuc.degisen.map(({ kimlik, once, sonra }) => kart(u, u.programlar.find((p) => p.kimlik === kimlik),
          [e("p", { class: "haplar" }, zorlukHapi({ etiket: once }), e("span", { class: "s", "aria-hidden": "true" }, "→"), gizli("yerine"), zorlukHapi({ etiket: sonra }))])))),
      !ayni && e("div", { class: "dugmeler" },
        dugme("Bunu profilim yap", () => {
          u.gorunum.deneme = {};
          geriAlinabilir(u, Object.fromEntries(alanlar.map((a) => [a, deneme[a]])), "Profilin değişti.");
        }, { class: "dugme ana", "data-anahtar": "dene-kaydet" }),
        dugme("Profilime dön", () => { u.gorunum.deneme = {}; u.ciz(); }, { "data-anahtar": "dene-sil" })),
    ].filter(Boolean);
  }

  // ---------------------------------------------------------------- 8. Değişenler

  const BILGI_ADI = { ucret: "okul ücreti", son_tarih: "son tarih", ise_girme: "işe girme oranı", prestij: "QS sırası", maas: "maaş",
    cepten: "destekle okul ücreti", sinav: "sınav şartı", ingilizce: "İngilizce şartı", destek: "destek", rapor: "işe girme raporu", sinif: "sınıf profili" };
  const ELLE_YAZILAN = ["ucret", "cepten", "prestij", "ise_girme", "maas", "son_tarih", "rapor"];      // bunlar elle.csv'de, öbürleri programın dosyasında

  function degerYaz(bilgi, deger) {
    if (deger === null || deger === undefined) return "yok";
    if (bilgi === "ucret" || bilgi === "cepten") return H.paraYaz(deger);
    if (bilgi === "son_tarih") return H.tarihYaz(deger);
    if (bilgi === "ise_girme") return H.oranYaz(deger).oran;
    if (bilgi === "maas") return H.paraYaz(deger.split(" ").slice(0, 2).join(" "));
    return String(deger);
  }

  function degisenler(u) {
    const { portal } = u;
    const bekleyen = (durum) => u.programlar.flatMap((p) => Object.entries(p.bilgiler).filter(([, b]) => b.durum === durum).map(([ad, b]) => ({ p, ad, b })));
    const kontrol = bekleyen("kontrol");
    const eski = bekleyen("eski");
    const okunamayan = portal.okunamayan || [];
    const sayi = kontrol.length + okunamayan.length;
    const haber = ({ p, ad }, alt) => e("li", null, e("span", { class: "kart" }, logo(p),
      e("span", { class: "kart-orta" }, e("b", null, p.okul), e("small", null, p.program), e("p", null, `${buyukHarfle(BILGI_ADI[ad] || ad)}: `, alt))));
    const duzelt = ({ p, ad }) => {
      const dosya = ELLE_YAZILAN.includes(ad) ? "elle.csv" : `ayar/programlar/${p.kimlik}.json`;
      return u.depo ? dis(`${u.depo}/edit/main/${dosya}`, `${dosya} dosyasında düzelt`) : `doğrusunu ${dosya} dosyasına yaz`;
    };
    return e("div", { class: "dar" }, e("div", { class: "baslik" }, e("h1", null, "Değişenler")),
      e("section", null, e("h2", null, sayi ? `Kontrol bekleyen ${sayi} bilgi` : "Kontrol bekleyen bilgi yok"),
        sayi === 0 && e("p", { class: "aciklama" }, `Son güncelleme ${H.tarihYaz(portal.guncellendi)}. Kontrol bekleyen bilgi yok.`),
        okunamayan.length > 0 && e("ul", { class: "belgeler" }, okunamayan.map((k) => e("li", null, e("p", null, dis(k.kaynak, k.ad)),
          e("small", null, `Son okunduğu gün ${H.tarihYaz(k.tarih)}. O günden beri okunamıyor, eski bilgi duruyor.`)))),
        e("ul", { class: "kartlar" }, kontrol.map((k) => haber(k, [`${k.b.neden}. `, dis(k.b.kaynak, "Okulun sayfası"), ", ", duzelt(k)])))),
      eski.length > 0 && e("section", null, e("details", null, e("summary", null, `Yenisi çıkmış olabilecek ${eski.length} bilgi`),
        e("p", { class: "aciklama" }, "13 aydır yenilenmemiş değerler."),
        e("ul", { class: "kartlar" }, eski.map((k) => haber(k, [`${[k.b.deger && degerYaz(k.ad, k.b.deger), k.b.yil].filter(Boolean).join(", ")}. `, dis(k.b.kaynak, "Okulun sayfası")]))))),
      e("section", null, e("h2", null, "Son değişiklikler"),
        portal.degisenler.length === 0 && e("p", { class: "aciklama" }, "Henüz yok. Haftalık kontrol bir ücreti, son tarihi ya da kuralı değişmiş bulunca buraya yazar."),
        e("ul", { class: "kartlar" }, portal.degisenler.map((d) => {
          const p = u.programlar.find((x) => x.kimlik === d.program);
          if (p) return haber({ p, ad: d.bilgi }, [`${degerYaz(d.bilgi, d.eski)} → ${degerYaz(d.bilgi, d.yeni)}`, e("small", null, `Görüldüğü gün: ${H.tarihYaz(d.tarih)}. Kaynak: `, kaynakLinki(d.kaynak))]);
          return d.ulke ? belge({ ...d, baslik: `${d.ulke}: ${d.baslik}` }, portal, "Görüldüğü gün") : null;
        }))),
      e("section", null, e("h2", null, "ABD'de çalışma izni belgeleri"),
        e("p", { class: "aciklama" }, "Resmî Gazete'deki son belgeler, İngilizce adlarıyla. \"Teklif\" henüz kesinleşmemiş demek."),
        e("ul", { class: "belgeler" }, portal.abd_kurallari.map((b) => belge(b, portal)))));
  }

  function belge(b, portal, tarihAdi = "Yayım tarihi") {
    const not = portal.izin.belge_notlari[b.kaynak];
    return e("li", null, e("p", null, dis(b.kaynak, b.baslik), " ", hap(b.tur, b.tur === "teklif" ? "sari" : "gri")),
      e("small", null, `${tarihAdi}: ${H.tarihYaz(b.tarih)}`), not && e("p", null, not.not, " ", dis(not.kaynak, "Kaynak")));
  }

  // ---------------------------------------------------------------- 9. Bugün

  /** Kesin ders tarihi olmayan dönemin başlangıcı: "yaklaşık Eylül 2030". */
  const yaklasik = (tarih) => `yaklaşık ${H.tarihYaz(tarih).replace(/^\d+ /, "")}`;
  const dersTarihleri = (d) => (d.ilk_ders ? `İlk ders: ${H.tarihYaz(d.ilk_ders)}. Son ders: ${H.tarihYaz(d.son_ders)}.`
    : "Ders tarihleri portalda yok, okulun takviminden bak.");

  /** Takvimde neredesin: başlık ve altındaki satırlar. */
  function neredesin({ durum, simdiki, sonraki, son }) {
    const siradaki = sonraki && [
      e("p", null, `Sıradaki çeyrek: ${sonraki.ad}${sonraki.istege_bagli ? " (isteğe bağlı)" : ""}. `,
        `Başlangıç: ${sonraki.ilk_ders ? H.tarihYaz(sonraki.baslar) : yaklasik(sonraki.baslar)}.`),
      e("p", { class: "aciklama" }, dersTarihleri(sonraki))];
    if (durum === "takvim-bitti") {
      return [e("h2", null, "Yol haritandaki takvim bitti"), e("p", null, `Son dönem: ${son.ad}, başlangıcı ${yaklasik(son.baslar)}.`)];
    }
    if (durum === "mezun") return [e("h2", null, "Mezuniyeti işaretledin"), e("p", null, "Artık ders önerisi yok.")];
    if (durum === "okuldan-once") return [e("h2", null, "Okul henüz başlamadı"), siradaki];
    if (durum === "ara") {
      return [e("h2", null, "İki çeyrek arasındasın"), e("p", null, `${simdiki.ad} bitti. Son ders: ${H.tarihYaz(simdiki.son_ders)}.`), siradaki];
    }
    return [e("h2", null, simdiki.ilk_ders ? `Şu an ${simdiki.ad} çeyreğindesin` : `Yaklaşık takvime göre ${simdiki.ad} çeyreğindesin`),
      !simdiki.ilk_ders && e("p", null, `Başlangıç: ${yaklasik(simdiki.baslar)}.`),
      e("p", null, dersTarihleri(simdiki)),
      simdiki.istege_bagli && e("p", { class: "aciklama" }, "Bu çeyrek isteğe bağlı.")];
  }

  /** Portalın açıldığı ekran: #bugun. İşleri H.bugunDurumu seçer. */
  function bugun(u) {
    const durum = H.bugunDurumu(u.programlar, u.profil, u.portal.yol, u.bugun);
    const acik = H.acikStajlar(u.portal.stajlar.liste, u.profil, u.bugun);
    // Değişenler ekranındaki "Kontrol bekleyen" sayısıyla aynı.
    const bekleyen = u.programlar.flatMap((p) => Object.values(p.bilgiler).filter((b) => b.durum === "kontrol")).length
      + (u.portal.okunamayan || []).length;
    return e("div", { class: "dar" }, e("div", { class: "baslik" }, e("h1", null, "Bugün")),
      e("section", { class: "panel" }, neredesin(durum)),
      e("section", null, e("h2", null, "Şimdi ne yapmalısın"),
        durum.isler.length ? e("ol", { class: "belgeler bugun-isler" }, durum.isler.map((is) => e("li", null,
          e("a", { href: is.adres, "data-anahtar": `bugun:${is.anahtar}` }, is.baslik), e("small", null, is.neden))))
          : e("p", { class: "aciklama" }, "Şu an için yapman gereken bir iş görünmüyor.")),
      acik.length > 0 && e("section", null, e("h2", null, "Staj başvurusu zamanı"),
        e("ul", { class: "belgeler" }, acik.map((s) => e("li", null, e("a", { href: "#stajlar" }, `${s.kurum}, ${s.ad}`), e("small", null, `Baktığım yıl: ${s.basvuru}`))))),
      e("div", { class: "dugmeler" },
        e("a", { class: "dugme", href: "#stajlar", "data-anahtar": "bugun-stajlar" }, "Stajlar"),
        e("a", { class: "dugme", href: "#degisenler", "data-anahtar": "bugun-degisenler" },
          bekleyen ? `Değişenler (${bekleyen} bilgi kontrol bekliyor)` : "Değişenler"),
        e("a", { class: "dugme", href: "#gelisimim", "data-anahtar": "bugun-gelisimim" }, "Gelişimim")));
  }

  return { bugun, okullar, karsilastir, stajlar, ayrinti, profilim, gelisimim, yolHaritam, ceyrekKapat, soyleOlursa, degisenler, dis, dugme, panoyaKopyala };
})();
