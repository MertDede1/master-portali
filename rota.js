/* Ders rotası: mezun olmak ve masterlara girmek için hangi dersler gerekiyor, hangisi hangi çeyreğe uygun?
   Rotayı sen kurarsın. Buradakiler yalnızca öneri ve uyarıdır: seçtiğin dersi ne siler ne yerinden oynatır.
   Sayfaya dokunmaz. Tarayıcıda window.Rota, testte require("../rota.js") ile kullanılır.

   Derslerin listesi ve öneri sırası ayar/yol.json'da: orada üstte duran ders önce önerilir.

   İçindekiler
     1. Dersler     : adı, kredisi, bitti mi, hangi çeyrekte
     2. Gerekenler  : bölümün, minor'ın ve hedeflerinin istediği dersler
     3. Öneriler    : gereken ders hangi çeyreğe uygun
     4. Uyarılar    : ön koşul ve kredi kuralları
     5. Çeyrekler   : her çeyreğin dersleri, önerileri ve işleri
     6. Değişiklik  : dersi koymak, taşımak, çıkarmak; kaydı ayıklamak     */

(function (kok, kur) {
  const rota = kur();
  if (typeof module === "object" && module.exports) module.exports = rota;
  else kok.Rota = rota;
})(typeof window === "undefined" ? globalThis : window, function () {
  "use strict";

  /** Hesabı aynı profil için bir kez yapar. Profil her değişiklikte yeni bir nesne olduğundan eski sonuç karışmaz. */
  function sakla(hesapla) {
    const kutu = new WeakMap();
    return (profil, yol) => {
      if (!kutu.has(yol)) kutu.set(yol, new WeakMap());
      const sonuclar = kutu.get(yol);
      if (!sonuclar.has(profil)) sonuclar.set(profil, hesapla(profil, yol));
      return sonuclar.get(profil);
    };
  }

  // ---------------------------------------------------------------- 1. Dersler

  /** F ile kalınan ders bitmiş sayılmaz. */
  const dersBitti = (profil, kod) => Boolean(profil.tamam[kod]) && profil.notlar[kod] !== "F";

  const krediOku = (kod, profil, yol) => profil.ekKredi[kod] || yol.dersler[kod].kredi;
  const krediTopla = (kodlar, profil, yol) => kodlar.reduce((t, kod) => t + krediOku(kod, profil, yol), 0);

  /** Dersin ekranda görünen hâli. Seçmelinin adını sen yazdıysan ("HIST 1013, World History") o görünür. */
  function dersBilgisi(kod, profil, yol) {
    const ders = yol.dersler[kod];
    const ad = profil.dersAdi[kod] || ders.ad;
    return { ...ders, kod, kredi: krediOku(kod, profil, yol),
      baslik: ders.secmeli ? ad : `${kod}, ${ad}`, kisa: ders.secmeli ? ad.split(",")[0] : kod };
  }

  /** Rotandaki her dersin çeyreği: { "MATH 2413": "Bahar 2027", ... } */
  const rotaZamanlari = (profil) => Object.fromEntries(Object.entries(profil.rota)
    .flatMap(([donem, kodlar]) => kodlar.map((kod) => [kod, donem])));

  /** ALEKS sonucun: hangi dersi atlatıyor, kaç kredi veriyor. */
  const yerlestirme = (profil, yol) => yol.yerlestirme.find((b) => b.id === profil.aleks) || yol.yerlestirme[0];
  /** Okuldaki ALEKS sınavını işaretlediysen seçili sonuç gerçek sonuçtur; işaretlemediysen hedefin. */
  const aleksGirildi = (profil) => Boolean(profil.adimlar["aleks-okul"]);

  // ---------------------------------------------------------------- 2. Gerekenler

  /** Mezuniyete kadar alman gereken dersler ve nedeni: { "MATH 2413": "minor", "ENGL 1013": "bolum", ... }
      Rotana koyduğun ya da bitirdiğin her ders de burada; hiçbir kurala uymayanı "serbest" sayılır. */
  const gerekenler = sakla((profil, yol) => {
    const { dersler, kurallar, secmeliler } = yol;
    const kodlar = Object.keys(dersler);
    const rotada = rotaZamanlari(profil);
    const alinan = (kod) => kod in rotada || dersBitti(profil, kod);
    const neden = {};
    const yaz = (kod, grup) => { neden[kod] ||= grup; };

    for (const kod of kodlar.filter((k) => dersler[k].grup === "bolum")) yaz(kod, "bolum");
    if (profil.programlama) for (const kod of yol.programlama) yaz(kod, "programlama");
    if (profil.minor) for (const kod of minorDersleri(profil, yol, alinan)) yaz(kod, "minor");

    // Seçmeliler: önce senin seçtiklerin, sonra önerilenler, onlar da yetmezse adını senin yazacağın boş satırlar.
    const artan = [];                            // fazladan alınan ekonomi ya da finans dersi işletme seçmelisine sayılır
    for (const [tur, { kac, isletme }] of Object.entries(secmeliler)) {
      const turden = kodlar.filter((kod) => dersler[kod].grup === tur);
      const secilen = [...turden.filter((kod) => alinan(kod) || neden[kod]), ...(tur === "ISL" ? artan : [])];
      const aday = turden.filter((kod) => !secilen.includes(kod));
      const sirali = [...secilen, ...aday.filter((kod) => dersler[kod].oneri), ...aday.filter((kod) => dersler[kod].secmeli)];
      for (const kod of sirali.slice(0, kac)) yaz(kod, "secmeli");
      if (isletme) artan.push(...secilen.slice(kac));
    }

    // Gereken ya da seçtiğin bir dersin ön koşulu eksikse o da gerekiyor.
    const hazir = yerlestirme(profil, yol).sayilan;
    const onKosuluYaz = (kod) => {
      for (const secenekler of dersler[kod].onkosul || []) {
        if (secenekler.some((k) => hazir.includes(k) || neden[k] || (k in dersler && alinan(k)))) continue;
        const ders = secenekler.find((k) => k in dersler);
        yaz(ders, dersler[ders].grup === "baslangic" ? "baslangic" : "onkosul");
        onKosuluYaz(ders);
      }
    };
    for (const kod of kodlar) if ((neden[kod] || alinan(kod)) && !dersBitti(profil, kod)) onKosuluYaz(kod);

    // Mezuniyet kredisi dolana kadar serbest seçmeli.
    let toplam = krediTopla(kodlar.filter((kod) => neden[kod] || alinan(kod)), profil, yol) + aleksKredisi(profil, yol);
    for (const kod of kodlar.filter((k) => dersler[k].grup === "serbest" && !alinan(k))) {
      if (toplam >= kurallar.mezuniyet_kredisi) break;
      yaz(kod, "serbest");
      toplam += dersler[kod].kredi;
    }
    for (const kod of kodlar.filter(alinan)) yaz(kod, "serbest");
    return Object.fromEntries(kodlar.filter((kod) => neden[kod]).map((kod) => [kod, neden[kod]]));
  });

  /** ALEKS'ten gelen MATH 1013 kredisi. Dersi ayrıca aldıysan iki kez sayılmaz. */
  const aleksKredisi = (profil, yol) => ("MATH 1013" in rotaZamanlari(profil) || profil.tamam["MATH 1013"] ? 0 : yerlestirme(profil, yol).kredi);

  /** Minor'ın dersleri. Listedeki başka bir matematik dersini seçersen, önerilenlerin sonundakinin yerine geçer. */
  function minorDersleri(profil, yol, alinan) {
    const { dersler, kurallar } = yol;
    let liste = Object.keys(dersler).filter((kod) => dersler[kod].grup === "minor" || (dersler[kod].minor_sayilir && alinan(kod)));
    const kredi = (kodlar) => krediTopla(kodlar, profil, yol);
    for (const kod of [...liste].reverse()) {
      const kalan = liste.filter((k) => k !== kod);
      const baskasinaGerek = kalan.some((k) => (dersler[k].onkosul || []).some((secenekler) => secenekler.includes(kod)));
      if (!alinan(kod) && !baskasinaGerek && kredi(kalan) >= kurallar.minor_kredisi
        && kredi(kalan.filter((k) => Number(k.slice(5)) > 3000)) >= kurallar.minor_ust_duzey) liste = kalan;
    }
    return liste;
  }

  /** Kredi toplamları: bitirdiğin, rotanda olan ve gerekenlerin hepsi. ALEKS'ten gelen (aleks) üçünün de içinde. */
  function toplamKredi(profil, yol) {
    const kodlar = Object.keys(gerekenler(profil, yol));
    const rotada = rotaZamanlari(profil);
    const aleks = aleksKredisi(profil, yol);
    const topla = (kosul) => krediTopla(kodlar.filter(kosul), profil, yol) + aleks;
    return { aleks, biten: topla((kod) => dersBitti(profil, kod)), rotada: topla((kod) => kod in rotada || dersBitti(profil, kod)), toplam: topla(() => true) };
  }

  // ---------------------------------------------------------------- 3. Öneriler

  const sayisalMi = (kod) => /^(MATH|STAT|QA) /.test(kod);

  /** Dersleri başlamış çeyreğe artık öneri yapılmaz. */
  const basladi = (donem, yol) => Boolean(yol.bugun) && yol.bugun > (donem.ilk_ders || donem.baslar);

  /** Henüz bir çeyreğe koymadığın gerekli dersleri kalan çeyreklere dağıtır. Senin koydukların yerinde durur.

      Çeyrekler sırayla doldurulur. Her birinde önce geç kalmaması gerekenler, sonra ayar/yol.json'daki sıraya göre
      uygun olanlar seçilir: ön koşulu bitmiş, kredisi yeten, çeyreği ağırlaştırmayan (3-4 ders, en çok 12 kredi,
      en çok 2 sayısal ders). Döndürdüğü: zaman { kod: çeyrek }, sigmayan [kod],
      yer { kod: çeyreğin sırası; bir çeyreğe koymadan bitirdiysen -1 }. */
  const oneriler = sakla((profil, yol) => {
    const { dersler, donemler, kurallar } = yol;
    const gerekli = Object.keys(gerekenler(profil, yol));
    const hazir = yerlestirme(profil, yol).sayilan;
    const kredi = (kodlar) => krediTopla(kodlar, profil, yol);
    const sirasi = (ad) => donemler.findIndex((d) => d.ad === ad);
    const acik = donemler.flatMap((d, i) => (d.ders && !d.istege_bagli && !basladi(d, yol) ? [i] : []));
    const oncekiAcik = (i) => acik.filter((a) => a < i).pop() ?? -1;

    // Yeri belli olanlar: bitirdiklerin ve senin koydukların.
    const bitti = Object.keys(dersler).filter((kod) => dersBitti(profil, kod));
    const yer = Object.fromEntries(bitti.map((kod) => [kod, -1]));
    for (const [kod, ad] of Object.entries(rotaZamanlari(profil))) {
      const kaldi = profil.notlar[kod] === "F" && basladi(donemler[sirasi(ad)], yol);      // yeniden alınacak
      if (!kaldi) yer[kod] = sirasi(ad);
    }
    const once = (kod, i) => bitti.includes(kod) || yer[kod] < i;       // ders o çeyrekten önce bitmiş oluyor mu?

    // Ders en geç hangi çeyrekte alınmalı? Masterların istediği dersler başvurudan önce, ön koşul da dersinden önce.
    const enGec = {};
    const sinirla = (kod, sinir) => {
      if (enGec[kod] <= sinir) return;
      enGec[kod] = sinir;
      onKosulunuSinirla(kod, sinir);
    };
    const onKosulunuSinirla = (kod, sinir) => {
      for (const secenekler of dersler[kod].onkosul || []) {
        if (secenekler.some((k) => hazir.includes(k) || once(k, sinir))) continue;
        const ders = secenekler.find((k) => gerekli.includes(k) && !(k in yer));
        if (ders) sinirla(ders, oncekiAcik(sinir));
      }
    };
    const istenen = new Set(Object.values(yol.konular).flatMap((konu) => konu.dersler));
    const basvurudanOnce = oncekiAcik(sirasi(kurallar.basvurudan_once) + 1);
    for (const kod of Object.keys(yer)) if (!bitti.includes(kod)) onKosulunuSinirla(kod, yer[kod]);
    for (const kod of gerekli) if (!(kod in yer)) sinirla(kod, istenen.has(kod) ? basvurudanOnce : acik.at(-1));

    const zaman = {};
    const anaDersler = (kodlar) => kodlar.filter((kod) => krediOku(kod, profil, yol) > 1).length;      // 1 kredilik dersler sayılmaz
    acik.forEach((i, kacinci) => {
      const burada = Object.keys(yer).filter((kod) => yer[kod] === i);
      const oncekiKredi = kredi(Object.keys(yer).filter((kod) => once(kod, i))) + aleksKredisi(profil, yol);
      const kalan = gerekli.filter((kod) => !(kod in yer) || (yer[kod] >= i && acik.includes(yer[kod])));
      const hedef = Math.min(donemler[i].en_cok_ders ?? 4, Math.max(3, Math.min(4, Math.ceil(anaDersler(kalan) / (acik.length - kacinci)))));
      const yakin = acik[kacinci + 1] ?? i;                      // bu çeyrekte ya da bir sonrakinde alınmazsa geç kalacaklar

      const uygun = (kod) => {
        const { onkosul = [], birlikte = [], en_az_kredi = 0, grup } = dersler[kod];
        const ana = anaDersler([kod]) === 1;
        const sayisal = burada.filter(sayisalMi).length + sayisalMi(kod);
        return onkosul.every((secenekler) => secenekler.some((k) => hazir.includes(k) || once(k, i)))
          && birlikte.every((secenekler) => secenekler.some((k) => hazir.includes(k) || once(k, i + 1)))
          && oncekiKredi >= en_az_kredi
          && kredi([...burada, kod]) <= kurallar.en_cok_kredi
          && (!ana || anaDersler(burada) < hedef)
          && sayisal <= (ana && anaDersler(burada) >= 3 ? 1 : 2)                       // dördüncü ders ancak sayısalı az olan çeyreğe
          && (enGec[kod] <= yakin || grup !== "minor" || !burada.some((k) => dersler[k].grup === "minor"));
      };
      for (;;) {
        const aday = gerekli.filter((kod) => !(kod in yer) && uygun(kod));
        const acele = aday.filter((kod) => enGec[kod] <= yakin).sort((a, b) => enGec[a] - enGec[b]);
        const kod = acele[0] ?? aday[0];
        if (!kod) break;
        yer[kod] = i;
        zaman[kod] = donemler[i].ad;
        burada.push(kod);
      }
    });
    return { zaman, yer, sigmayan: gerekli.filter((kod) => !(kod in yer)) };
  });

  // ---------------------------------------------------------------- 4. Uyarılar

  const kosulYaz = (kod) => (kod.startsWith("ALEKS ") ? `ALEKS'ten ${kod.slice(6)}` : kod);

  /** Koyduğun derste kurala uymayan bir şey varsa söyler. Yasaklamaz: danışmanın istisna yapabilir. */
  function dersUyarilari(kod, donemAdi, profil, yol) {
    const i = yol.donemler.findIndex((d) => d.ad === donemAdi);
    if (dersBitti(profil, kod)) {
      return basladi(yol.donemler[i], yol) ? []
        : ["Bu dersi bitirdin diye işaretli. Yeniden almayacaksan rotadan çıkar; şu an bu çeyreğin kredisine sayılıyor."];
    }
    if (basladi(yol.donemler[i], yol)) return profil.notlar[kod] === "F" ? ["F aldın. Yeniden alacağın çeyreğe taşı."] : [];

    const { onkosul = [], birlikte = [], en_az_kredi = 0 } = yol.dersler[kod];
    const hazir = yerlestirme(profil, yol).sayilan;
    const rotada = rotaZamanlari(profil);
    const tamamMi = (k, sinir) => hazir.includes(k) || (k in yol.dersler && dersBitti(profil, k))
      || (k in rotada && yol.donemler.findIndex((d) => d.ad === rotada[k]) < sinir);
    const uyarilar = [];
    if (hazir.includes(kod)) uyarilar.push(aleksGirildi(profil) ? "ALEKS'ten bunun kredisi geliyor, almana gerek kalmıyor."
      : "Hedefin tutarsa ALEKS'ten bunun kredisi geliyor, almana gerek kalmaz.");

    const eksik = onkosul.filter((secenekler) => !secenekler.some((k) => tamamMi(k, i)));
    const yok = eksik.filter((secenekler) => !secenekler.some((k) => k in rotada));
    if (yok.length) uyarilar.push(`Önce ${yok.map((secenekler) => secenekler.map(kosulYaz).join(" ya da ")).join(", ")} gerekiyor, rotanda yok.`);
    for (const secenekler of eksik.filter((s) => !yok.includes(s))) {
      const gecKalan = secenekler.find((k) => k in rotada);
      uyarilar.push(`Önce ${gecKalan} gerekiyor, sen onu ${rotada[gecKalan]} çeyreğine koydun.`);
    }
    for (const secenekler of birlikte) {
      if (!secenekler.some((k) => tamamMi(k, i + 1))) uyarilar.push(`${secenekler.join(" ya da ")} ile birlikte ya da ondan sonra alınıyor.`);
    }
    const { yer } = oneriler(profil, yol);
    const oGune = krediTopla(Object.keys(yer).filter((k) => yer[k] < i || dersBitti(profil, k)), profil, yol) + aleksKredisi(profil, yol);
    if (oGune < en_az_kredi) uyarilar.push(`${en_az_kredi} kredi bitirmiş olman gerekiyor, o çeyreğe kadar ${oGune} kredin oluyor.`);
    return uyarilar;
  }

  /** Çeyreğin toplamıyla ilgili kurallar. Daha ders seçmediysen bir şey söylemez. */
  function ceyrekNotlari(donem, sira, kredi, profil, yol) {
    const { en_cok_kredi, tam_zamanli } = yol.kurallar;
    if (!kredi || basladi(donem, yol)) return [];
    if (kredi > en_cok_kredi) return [`${en_cok_kredi} krediden fazlası için dekanın onayı gerekiyor.`];
    const sonCeyrek = Math.max(...Object.values(oneriler(profil, yol).yer)) <= sira;
    if (kredi < tam_zamanli && !donem.istege_bagli && !sonCeyrek) return [`Tam zamanlı sayılman için en az ${tam_zamanli} kredi gerekiyor, şu an ${kredi}.`];
    return [];
  }

  // ---------------------------------------------------------------- 5. Çeyrekler

  /** Yol haritası: her çeyrekte seçtiklerin, önerilenler ve yapılacak işler. */
  function donemler(profil, yol) {
    const { zaman } = oneriler(profil, yol);
    return yol.donemler.map((donem, sira) => {
      const dersler = (profil.rota[donem.ad] || []).map((kod) => ({ ...dersBilgisi(kod, profil, yol), bitti: dersBitti(profil, kod),
        uyarilar: dersUyarilari(kod, donem.ad, profil, yol) }));
      const kredi = dersler.reduce((t, d) => t + d.kredi, 0);
      const isler = yol.isler.filter((is) => is.donem === donem.ad
        && (!is.minor || profil.minor)
        && (!is.en_az_ortalama || profil.ortalama === null || profil.ortalama >= is.en_az_ortalama)
        && !(["staj-2029", "staj-basvuru-2029"].includes(is.id) && profil.staj < 1)
        && !(["staj-2030", "staj-basvuru-2030"].includes(is.id) && profil.staj < 2));
      return { ...donem, dersler, kredi, notlar: ceyrekNotlari(donem, sira, kredi, profil, yol), basladi: basladi(donem, yol),
        oneriler: Object.keys(zaman).filter((kod) => zaman[kod] === donem.ad).map((kod) => dersBilgisi(kod, profil, yol)),
        isler: isler.map((is) => {
          const kendiliginden = profil.gre !== null && ["sinav", "sinav-calis"].includes(is.id)
            ? `Profilim'deki GRE notundan (${profil.gre}) kendiliğinden tamam.` : null;
          return { ...is, bitti: Boolean(kendiliginden || profil.adimlar[is.id]), kendiliginden };
        }) };
    });
  }

  /** Bugün hangi dönemdeyiz? Haritanın başından önceyse null. */
  function simdikiDonem(yol, bugun) {
    const gecen = yol.donemler.filter((d) => d.baslar <= bugun);
    return gecen.length ? gecen[gecen.length - 1].ad : null;
  }

  /** "Başka ders seç" listesi, grup grup: rotanda olmayan dersler. Bitirdiklerin ayrı grupta durur. */
  function secilebilirler(profil, yol) {
    const { dersler, secmeliler } = yol;
    const gerekli = gerekenler(profil, yol);
    const rotada = rotaZamanlari(profil);
    const ilkEk = Object.keys(dersler).find((kod) => dersler[kod].grup === "ek" && !(kod in rotada) && !dersBitti(profil, kod));
    const grupAdi = (kod) => {
      const { grup } = dersler[kod];
      if (dersBitti(profil, kod)) return "Bitirdiklerin";
      if (gerekli[kod]) return "Alman gerekenler";
      if (secmeliler[grup]) return secmeliler[grup].ad;
      return ["serbest", "ek"].includes(grup) ? "Başka" : "Matematik ve istatistik";
    };
    const gruplar = { "Alman gerekenler": [], "Bitirdiklerin": [] };
    for (const kod of Object.keys(dersler)) {
      if (kod in rotada || (dersler[kod].grup === "ek" && kod !== ilkEk && !dersBitti(profil, kod))) continue;
      (gruplar[grupAdi(kod)] ||= []).push(dersBilgisi(kod, profil, yol));
    }
    return Object.entries(gruplar).filter(([, liste]) => liste.length).map(([ad, liste]) => ({ ad, dersler: liste }));
  }

  // ---------------------------------------------------------------- 6. Değişiklik

  const cikar = (kutu, kod) => Object.fromEntries(Object.entries(kutu).filter(([ad]) => ad !== kod));

  /** Dersi bir çeyreğe koyar ya da taşır; donem null ise rotadan çıkarır. Yeni bir profil döndürür. */
  function rotayaKoy(profil, kod, donem, yol) {
    if (donem && rotaZamanlari(profil)[kod] === donem) return profil;
    const rota = Object.fromEntries(Object.entries(profil.rota).map(([ad, kodlar]) => [ad, kodlar.filter((k) => k !== kod)]));
    if (donem) rota[donem] = [...(rota[donem] || []), kod];
    const yeni = { ...profil, rota: Object.fromEntries(Object.entries(rota).filter(([, kodlar]) => kodlar.length)) };
    if (donem || !yol.dersler[kod].secmeli || profil.tamam[kod]) return yeni;      // bitirdiğin dersin adı ve notu silinmez
    // Adını senin yazdığın bir satır çıkınca boşalır: oraya sonra başka ders yazabilirsin.
    return { ...yeni, ...Object.fromEntries(["dersAdi", "ekKredi", "tamam", "notlar"].map((alan) => [alan, cikar(profil[alan], kod)])) };
  }

  /** Cihazdan ya da öbür cihazdan gelen kaydın rota alanlarını ayıklar: bilinmeyen ders, çeyrek ve sonuç atılır. */
  function rotaAyikla(ham, yol) {
    const nesne = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
    const dersi = (kod) => (typeof kod === "string" && Object.hasOwn(yol.dersler, kod) ? yol.dersler[kod] : null);
    const rota = {};
    const goruldu = new Set();
    for (const { ad } of yol.donemler.filter((d) => d.ders)) {
      const gelen = Object.hasOwn(nesne(ham.rota), ad) ? ham.rota[ad] : [];
      const kodlar = (Array.isArray(gelen) ? gelen : []).filter((kod) => dersi(kod) && !goruldu.has(kod) && goruldu.add(kod));
      if (kodlar.length) rota[ad] = kodlar;
    }
    return {
      aleks: yol.yerlestirme.some((b) => b.id === ham.aleks) ? ham.aleks : yol.yerlestirme[0].id,
      rota,
      dersAdi: Object.fromEntries(Object.entries(nesne(ham.dersAdi)).filter(([kod, ad]) => dersi(kod)?.secmeli && typeof ad === "string" && ad.trim())
        .map(([kod, ad]) => [kod, ad.trim().slice(0, 60)])),
      ekKredi: Object.fromEntries(Object.entries(nesne(ham.ekKredi)).filter(([kod, kredi]) => dersi(kod)?.grup === "ek" && [1, 2, 3, 4].includes(kredi))),
    };
  }

  return { aleksGirildi, dersBitti, dersBilgisi, krediOku, rotaZamanlari, yerlestirme, gerekenler, toplamKredi, oneriler, dersUyarilari, donemler, simdikiDonem,
    secilebilirler, rotayaKoy, rotaAyikla };
});
