/* hesap.js testleri: puan, zorluk, giriş yolu, kayıtlar.
   Çalıştırmak için portal klasöründe:  node --test testler/hesap.test.js   */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../hesap.js");
const R = require("../rota.js");

const PORTAL = path.join(__dirname, "..");
const oku = (...yol) => JSON.parse(fs.readFileSync(path.join(PORTAL, ...yol), "utf8"));
const YOL = oku("testler", "ornek_yol.json");      // donmuş kopya: ders listesini değiştirirsen aşağıdaki hesaplar bozulmasın
const GERCEK_YOL = oku("ayar", "yol.json");
const GERCEK = fs.readdirSync(path.join(PORTAL, "ayar", "programlar"))
  .filter((d) => d.endsWith(".json")).map((d) => ({ ...oku("ayar", "programlar", d), bilgiler: {} }));

// 24 Aralık 2026 Avrupa Merkez Bankası kurları: 1 avronun karşılığı
const KUR = { EUR: 1, USD: 1.0695, GBP: 0.83718, CAD: 1.5362, CHF: 0.9249 };

function bilgi(deger) { return { deger, yil: "2027", kaynak: "https://ornek.edu", bakildi: "2026-12-27", durum: "tamam" }; }

function program(fazla = {}, sart = {}) {
  const { bilgiler = {}, ...ust } = fazla;
  return {
    kimlik: "ornek-ms", okul: "Örnek", program: "MS", liste: "hedef", alan: "is_analitigi", ulke: "ABD", stem: true,
    kisi: null, engel: null, izin: ["ABD"],
    sartlar: {
      kaynak: "https://ornek.edu", bakildi: "2026-12-27", dersler: [], ortalama: { en_az: null, not: null, kaynak: null },
      sinav: { durum: "yok", tur: null, en_az: null, not: null }, ingilizce: { toefl: null, ielts: null, muaf: true },
      referans: { sayi: 2, not: null }, yazi: null, mulakat: null, is_deneyimi: null, ozel: [], ...sart,
    },
    bilgiler: Object.fromEntries(Object.entries(bilgiler).map(([ad, d]) => [ad, bilgi(d)])),
    ...ust,
  };
}

/** Okulun yayımladığı sınıf bilgisi */
const sinif = (fazla) => ({ kaynaklar: ["https://ornek.edu/sinif"], bakildi: "2026-12-27", yil: "2026 girişi", ...fazla });
const enAz = (en_az) => ({ en_az, not: null, kaynak: null });
const sinifNotu = (ortalama) => ({ sinif: sinif({ ortalama, tur: "ortalama" }) });

const WFU = program({ kimlik: "wfu-stats", okul: "Wake Forest", liste: "garanti", alan: "istatistik", kisi: 10,
  destek: { etiket: "yazili", kapsam: "Herkese", saat: "15-18", uluslararasi: "acik", son_tarih: "2027-01-15", kaynak: "https://stats.wfu.edu" },
  bilgiler: { son_tarih: "2027-01-15", cepten: "23190 USD" } }, {
  dersler: [{ konu: "calculus", zorunlu: true }, { konu: "cok_degiskenli", zorunlu: true }, { konu: "lineer_cebir", zorunlu: true },
    { konu: "programlama", zorunlu: true }, { konu: "istatistik", zorunlu: true }],
  sinav: { durum: "istege_bagli", tur: "GRE", en_az: null, not: null }, ingilizce: { toefl: null, ielts: null, muaf: null },
  referans: { sayi: null, not: null } });

const profil = (fazla = {}) => ({ ...H.bosProfil(), ...fazla });
const adim = (p, pr, id) => H.girisYolu(p, pr, YOL).find((a) => a.id === id);

// ------------------------------------------------------------------ puan

test("deneme puanları tutuyor: MIT 86, Washington 78, Imperial 77, LBS 76", () => {
  const ornekler = [
    ["ABD", { prestij: "1", ucret: "96884 USD", ise_girme: "98.5 / 6 ay" }, 86],
    ["ABD", { prestij: "24", ucret: "62955 USD", ise_girme: "92 / 6 ay" }, 78],
    ["İngiltere", { prestij: "9", ucret: "51000 GBP", ise_girme: "97 / 6 ay" }, 77],
    ["İngiltere", { prestij: "7", ucret: "54950 GBP", ise_girme: "96 / 3 ay" }, 76],
  ];
  for (const [ulke, bilgiler, beklenen] of ornekler) {
    const sonuc = H.puan(program({ ulke, bilgiler }), H.bosProfil().agirlik, KUR);
    assert.equal(sonuc.puan, beklenen, `${ulke} ${bilgiler.prestij}`);
    assert.deepEqual(sonuc.eksik, []);
  }
});

test("bir ölçü yoksa kalanlardan hesaplanır, iki ölçü yoksa puan verilmez", () => {
  const agirlik = H.bosProfil().agirlik;
  const bir = H.puan(program({ bilgiler: { prestij: "1", ucret: "20000 USD" } }), agirlik, KUR);
  assert.deepEqual([bir.puan, bir.eksik], [100, ["ise_girme"]]);
  const iki = H.puan(program({ bilgiler: { prestij: "1" } }), agirlik, KUR);
  assert.deepEqual([iki.puan, iki.eksik], [null, ["ise_girme", "ucret"]]);
});

test("kur okunamadıysa ücret eksik sayılır, dolar ücreti yine okunur", () => {
  const bilgiler = { prestij: "9", ise_girme: "96 / 6 ay" };
  assert.deepEqual(H.puan(program({ bilgiler: { ...bilgiler, ucret: "51000 GBP" } }), H.bosProfil().agirlik, null).eksik, ["ucret"]);
  assert.deepEqual(H.puan(program({ bilgiler: { ...bilgiler, ucret: "51000 USD" } }), H.bosProfil().agirlik, null).eksik, []);
});

test("ağırlıkların toplamı 100 olmasa da olur, hepsi sıfırsa puan yok", () => {
  const p = program({ bilgiler: { prestij: "1", ucret: "110000 USD", ise_girme: "100 / 6 ay" } });
  assert.equal(H.puan(p, { ise_girme: 0, prestij: 7, uygunluk: 0, ucret: 7 }, KUR).puan, 50);
  assert.equal(H.puan(p, { ise_girme: 0, prestij: 0, uygunluk: 0, ucret: 0 }, KUR).puan, null);
});

test("STEM olmayan ya da yazmayan ABD programı daha az uygun", () => {
  const agirlik = { ise_girme: 0, prestij: 0, uygunluk: 1, ucret: 0 };
  const bilgiler = { prestij: "1", ucret: "50000 USD", ise_girme: "90 / 6 ay" };
  assert.equal(H.puan(program({ bilgiler }), agirlik, KUR).puan, 100);
  assert.equal(H.puan(program({ bilgiler, stem: null }), agirlik, KUR).puan, 70);
  assert.equal(H.puan(program({ bilgiler, ulke: "Kanada", stem: null }), agirlik, KUR).puan, 60);
  assert.equal(H.puan(program({ bilgiler, ulke: "Avrupa", stem: null }), agirlik, KUR).puan, 30);
});

test("sana kapalı programa puan verilmez", () => {
  const p = program({ engel: "Öğrenci vizesi vermiyor", bilgiler: { prestij: "1", ucret: "50000 USD", ise_girme: "90 / 6 ay" } });
  assert.equal(H.puan(p, H.bosProfil().agirlik, KUR).puan, null);
});

// ------------------------------------------------------------------ zorluk

test("QS ilk 10 ve eksik zorunlu ders zor sayılır", () => {
  assert.equal(H.zorluk(program({ bilgiler: { prestij: "10" } }), profil({ ortalama: 4 }), YOL).etiket, "zor");
  const eksik = H.zorluk(WFU, profil({ ortalama: 4, programlama: false }), YOL);
  assert.equal(eksik.etiket, "zor");
  assert.match(eksik.neden, /Programlama/);
});

test("önerilen ders eksikse zorluk değişmez", () => {
  const p = program({ bilgiler: { prestij: "30" }, ...sinifNotu(3.5) }, { dersler: [{ konu: "programlama", zorunlu: false }], ortalama: enAz(3) });
  assert.equal(H.zorluk(p, profil({ ortalama: 3.5, programlama: false }), YOL).etiket, "denk");
});

test("not ortalaması: sınırın altı zor, 0,1'den fazla geride zor, üstünde güvenli", () => {
  const p = program({ bilgiler: { prestij: "30" }, ...sinifNotu(3.5) }, { ortalama: enAz(3) });
  const etiket = (ortalama) => H.zorluk(p, profil({ ortalama }), YOL).etiket;
  assert.equal(etiket(2.9), "zor");
  assert.equal(etiket(3.39), "zor");
  assert.equal(etiket(3.4), "denk");
  assert.equal(etiket(3.5), "denk");
  assert.equal(etiket(3.6), "güvenli");
});

test("not girilmediyse ya da okul yazmıyorsa nedeni söylenir", () => {
  const yazan = program({ bilgiler: { prestij: "30" }, ...sinifNotu(3.5) });
  assert.equal(H.zorluk(yazan, profil(), YOL).etiket, "notun girilince");
  assert.equal(H.zorluk(program({ bilgiler: { prestij: "30" } }), profil({ ortalama: 4 }), YOL).etiket, "bilgi yok");
});

test("güvenli sayılmayanlar: ilk 25, küçük sınıf, geçilmemiş sınav ortalaması", () => {
  const iyi = profil({ ortalama: 3.9, gre: 168 });
  assert.equal(H.zorluk(program({ bilgiler: { prestij: "25" }, ...sinifNotu(3.5) }), iyi, YOL).etiket, "denk");
  assert.equal(H.zorluk(program({ kisi: 14, bilgiler: { prestij: "30" }, ...sinifNotu(3.5) }), iyi, YOL).etiket, "denk");
  assert.equal(H.zorluk(program({ kisi: 15, bilgiler: { prestij: "30" }, ...sinifNotu(3.5) }), iyi, YOL).etiket, "güvenli");
  const sinavli = program({ bilgiler: { prestij: "30" }, sinif: sinif({ ortalama: 3.5, tur: "ortalama", gre: 167, gre_tur: "ortalama" }) });
  assert.equal(H.zorluk(sinavli, iyi, YOL).etiket, "güvenli");
  assert.equal(H.zorluk(sinavli, { ...iyi, gre: 165 }, YOL).etiket, "denk");
  assert.equal(H.zorluk(sinavli, { ...iyi, gre: null }, YOL).etiket, "denk");
});

test("sınıf ortalamasını yazmayan okulda en az şartı tutuyorsan bunu söyler, güvenli demez", () => {
  const p = program({ bilgiler: { prestij: "30" } }, { ortalama: enAz(3.2) });
  const tutan = H.zorluk(p, profil({ ortalama: 3.6 }), YOL);
  assert.equal(tutan.etiket, "şartı tutuyorsun");
  assert.match(tutan.neden, /3,2.*3,6.*yazmıyor/);
  assert.equal(H.zorluk(p, profil({ ortalama: 3.1 }), YOL).etiket, "zor");
  assert.equal(H.zorluk(p, profil(), YOL).etiket, "notun girilince");
});

test("okulun istediği en az GRE puanının altı zor", () => {
  const p = program({ bilgiler: { prestij: "30" }, ...sinifNotu(3.5) }, { sinav: { durum: "zorunlu", tur: "GRE", en_az: 159, not: null } });
  const dusuk = H.zorluk(p, profil({ ortalama: 3.6, gre: 155 }), YOL);
  assert.equal(dusuk.etiket, "zor");
  assert.match(dusuk.neden, /159.*155/);
  assert.equal(H.zorluk(p, profil({ ortalama: 3.6, gre: 159 }), YOL).etiket, "güvenli");
  assert.equal(H.zorluk(p, profil({ ortalama: 3.6, gre: null }), YOL).etiket, "güvenli");      // henüz girmedi
  const istege = program({ bilgiler: { prestij: "30" }, ...sinifNotu(3.5) }, { sinav: { durum: "istege_bagli", tur: "GRE", en_az: 159, not: null } });
  assert.equal(H.zorluk(istege, profil({ ortalama: 3.6, gre: 155 }), YOL).etiket, "güvenli");      // göndermek zorunda değil
  assert.match(adim(istege, profil({ gre: 155 }), "sinav").ayrinti, /Gönderirsen sayısalda en az 159/);
});

test("not yokken hedeflediğin ortalama kullanılır, not girilince hedefin yerini alır", () => {
  const p = program({ bilgiler: { prestij: "30" }, ...sinifNotu(3.5) });
  const hedefle = H.zorluk(p, profil({ hedef: 3.7 }), YOL);
  assert.equal(hedefle.etiket, "güvenli");
  assert.match(hedefle.neden, /[Hh]edef/);
  const notla = H.zorluk(p, profil({ hedef: 3.7, ortalama: 3.2 }), YOL);
  assert.equal(notla.etiket, "zor");
  assert.doesNotMatch(notla.neden, /[Hh]edef/);
});

test("sana kapalı program zorluk yerine nedenini söyler", () => {
  const sonuc = H.zorluk(program({ engel: "Öğrenci vizesi vermiyor" }), profil({ ortalama: 4 }), YOL);
  assert.deepEqual([sonuc.etiket, sonuc.neden], ["uygun değil", "Öğrenci vizesi vermiyor"]);
});

// ------------------------------------------------------------------ giriş yolu

test("math minor kapanınca Wake Forest'ta calculus ve lineer cebir eksik kalır", () => {
  for (const konu of ["konu:calculus", "konu:cok_degiskenli", "konu:lineer_cebir"]) {
    assert.equal(adim(WFU, profil(), konu).durum, "secilecek", konu);
    assert.equal(adim(WFU, profil({ minor: false }), konu).durum, "eksik", konu);
  }
  assert.equal(adim(WFU, profil(), "minor").durum, "planinda");
  assert.equal(adim(WFU, profil(), "minor").zorunlu, null);      // okul minor'ı değil, dersleri istiyor
  assert.equal(adim(WFU, profil({ minor: false }), "minor").durum, "eksik");
});

test("ders hedeflerindeyse çeyreğini seçmen beklenir, rotana koyunca çeyreği yazar, ikisi de yoksa eksik", () => {
  const durumu = (fazla) => { const a = adim(WFU, profil(fazla), "konu:programlama"); return [a.durum, a.zaman]; };
  const oneri = R.oneriler(profil(), YOL).zaman["CIS 3153"];
  assert.deepEqual(durumu({}), ["secilecek", `${oneri} (öneri)`]);
  assert.deepEqual(durumu({ rota: { "Güz 2028": ["CIS 3153"] } }), ["rotada", "Güz 2028"]);
  assert.deepEqual(durumu({ programlama: false, rota: { "Güz 2028": ["CIS 3153"] } }), ["rotada", "Güz 2028"]);
  assert.deepEqual(durumu({ programlama: false }), ["eksik", "Bahar 2030'dan önce"]);
  assert.match(adim(WFU, profil({ programlama: false }), "konu:programlama").ayrinti, /CIS 3153/);
  assert.deepEqual(durumu({ tamam: { "CIS 3153": true } }), ["tamam", "Bitti"]);
});

test("iki dersli konu: yalnızca biri rotadaysa öbürünün çeyreğini seçmen beklenir", () => {
  const biri = adim(WFU, profil({ rota: { "Bahar 2027": ["MATH 2413"] } }), "konu:calculus");
  assert.deepEqual([biri.durum, biri.zaman], ["secilecek", "Yaz 2027 (öneri)"]);
  const ikisi = adim(WFU, profil({ rota: { "Bahar 2027": ["MATH 2413"], "Güz 2027": ["MATH 2423"] } }), "konu:calculus");
  assert.deepEqual([ikisi.durum, ikisi.zaman], ["rotada", "Güz 2027"]);
});

test("işaretlenen ders bütün programlarda tamam olur, minor kapansa da kalır", () => {
  const bitti = profil({ tamam: { "MATH 2413": true, "MATH 2423": true } });
  const baska = program({ kimlik: "baska" }, { dersler: [{ konu: "calculus", zorunlu: false }] });
  assert.equal(adim(WFU, bitti, "konu:calculus").durum, "tamam");
  assert.equal(adim(baska, bitti, "konu:calculus").durum, "tamam");
  assert.equal(adim(WFU, { ...bitti, minor: false }, "konu:calculus").durum, "tamam");
  assert.equal(adim(WFU, profil({ tamam: { "MATH 2413": true } }), "konu:calculus").durum, "secilecek");
});

test("okulun istemediği adım görünmez, yazmadığı uydurulmaz", () => {
  const kimlikler = H.girisYolu(program(), profil(), YOL).map((a) => a.id);
  for (const olmayan of ["sinav", "ingilizce", "minor", "ortalama", "yazi:ornek-ms", "mulakat:ornek-ms"]) {
    assert.ok(!kimlikler.includes(olmayan), olmayan);
  }
  const sor = adim(WFU, profil(), "sor:wfu-stats");
  assert.equal(sor.durum, "sor");
  assert.match(sor.ayrinti, /referans/i);
  assert.match(sor.ayrinti, /İngilizce/);
  assert.ok(!adim(program(), profil(), "sor:ornek-ms"));
});

test("sınav adımı durumuna göre yazılır", () => {
  const s = (durum, fazla = {}, gre = 165, tur = "GRE") => adim(program({ sinif: fazla.sinif }, { sinav: { durum, tur, en_az: null, not: null, ...fazla.sinav } }),
    profil({ gre }), "sinav");
  assert.equal(s("zorunlu").zorunlu, true);
  assert.equal(s("istege_bagli").zorunlu, false);
  assert.match(s("zorunlu", { sinif: sinif({ gre: 167, gre_tur: "ortalama" }) }).ayrinti, /ortalaması 167.*165/);
  assert.match(s("zorunlu", { sinif: sinif({ gre: 170, gre_tur: "ortanca" }) }).ayrinti, /ortancası 170/);
  assert.match(s("zorunlu", { sinif: sinif({ gre_aralik: [162, 170] }) }).ayrinti, /162-170/);
  assert.match(s("kosullu", { sinav: { not: "Ortalaman 3,4 ve üstüyse muafiyet isteyebilirsin" } }).ayrinti, /muafiyet isteyebilirsin/);
  assert.equal(s("yok"), undefined);
  assert.equal(s(null), undefined);        // yazmıyorsa "Okula sor" adımına gider
});

test("GRE puanını girince sınav adımı tamam olur; puan yetmiyorsa ya da okul yalnızca GMAT istiyorsa olmaz", () => {
  const s = (sinav, gre) => adim(program({}, { sinav: { durum: "zorunlu", tur: "GRE ya da GMAT", en_az: null, not: null, ...sinav } }), profil({ gre }), "sinav");
  assert.equal(s({}, null).durum, "yapilacak");
  assert.equal(s({}, 165).durum, "tamam");
  assert.equal(s({ en_az: 159 }, 158).durum, "yapilacak");
  assert.match(s({ en_az: 159 }, 158).ayrinti, /en az 159/);
  assert.equal(s({ en_az: 159 }, 159).durum, "tamam");
  assert.equal(s({ tur: "GMAT" }, 165).durum, "yapilacak");
});

test("ortalama girilince fark yazar", () => {
  const p = program(sinifNotu(3.64), { ortalama: { ...enAz(3), not: "Son 60 krediye bakıyor" } });
  assert.match(adim(p, profil({ ortalama: 3.5 }), "ortalama").ayrinti, /En az 3,0 istiyor\. Son 60 krediye bakıyor\..*3,5.*3,64/);
  assert.equal(adim(p, profil({ ortalama: 3.5 }), "ortalama").durum, "yapilacak");
  assert.equal(adim(p, profil({ ortalama: 3.7 }), "ortalama").durum, "tamam");
  assert.equal(adim(p, profil({ hedef: 3.7 }), "ortalama").durum, "planinda");       // hedef, olmuş not sayılmaz
  assert.equal(adim(p, profil({ hedef: 3.5 }), "ortalama").durum, "yapilacak");
  assert.match(adim(p, profil(), "ortalama").ayrinti, /ortalaması 3,64/);
  assert.equal(adim(p, profil(), "ortalama").zorunlu, true);
  assert.equal(adim(program(sinifNotu(3.64)), profil(), "ortalama").zorunlu, null);       // en az not koymamış: "isteğe bağlı" da denmez
});

test("staj sayısı yazan programda staj planı adımı kapatır", () => {
  const p = program({}, { is_deneyimi: "2 staj tercih ediliyor", staj: 2 });
  assert.equal(adim(p, profil({ staj: 2 }), "deneyim:ornek-ms").durum, "planinda");
  assert.equal(adim(p, profil({ staj: 1 }), "deneyim:ornek-ms").durum, "eksik");
  assert.equal(adim(p, profil({ staj: 2, adimlar: { "staj-2029": true, "staj-2030": true } }), "deneyim:ornek-ms").durum, "tamam");
});

test("iş deneyimi istemeyen okulda adım yok", () => {
  assert.ok(!adim(program({}, { is_deneyimi: "Zorunlu değil" }), profil(), "deneyim:ornek-ms"));
  assert.ok(!adim(program({}, { is_deneyimi: "En çok 2 yıl" }), profil(), "deneyim:ornek-ms"));
});

test("başvuru tarihi senin yılına taşınır", () => {
  assert.equal(H.seninTarihin("2027-01-15"), "2031-01-15");
  assert.equal(H.seninTarihin("2026-12-01"), "2030-12-01");
  assert.equal(H.seninTarihin("2027-09-30"), "2030-09-30");
  assert.match(adim(WFU, profil(), "basvuru:wfu-stats").zaman, /15 Ocak 2031/);
  assert.match(adim(program(), profil(), "basvuru:ornek-ms").ayrinti, /yazmıyor/);
});

test("adımlar zamana göre sıralı, şartları farklı iki programın yolu farklı", () => {
  const yol = H.girisYolu(WFU, profil(), YOL);
  const siralar = yol.map((a) => a.sira);
  assert.deepEqual(siralar, [...siralar].sort((a, b) => a - b));
  const baska = H.girisYolu(program({ kimlik: "baska" }, { dersler: [{ konu: "istatistik", zorunlu: true }] }), profil(), YOL);
  assert.notDeepEqual(yol.map((a) => a.id), baska.map((a) => a.id));
});

test("işaretlenen adım tamam olur, sayı ve sıradaki adım değişir", () => {
  const once = H.ozet(WFU, profil(), YOL);
  assert.equal(once.biten, 0);
  assert.equal(once.siradaki.baslik, "Calculus");
  const sonra = H.ozet(WFU, profil({ adimlar: { minor: true, "basvuru:wfu-stats": true }, tamam: { "MATH 2413": true, "MATH 2423": true } }), YOL);
  assert.equal(sonra.biten, 3);
  assert.equal(sonra.toplam, once.toplam);
  assert.ok(!["minor", "konu:calculus"].includes(sonra.siradaki.id));
});

test("sırada bekleyen adım, konunun ilk bitmemiş dersini söyler", () => {
  const siradaki = (tamam) => H.ozet(WFU, profil({ tamam }), YOL).siradaki.simdi;
  assert.equal(siradaki({}), "Calculus I");
  assert.equal(siradaki({ "MATH 2413": true }), "Calculus II");
  assert.equal(siradaki({ "MATH 2413": true, "MATH 2423": true }), "Math minor'ı ekle");       // Güz 2027
});

test("konu işaretlenince dersleri, dersleri silinince konu geri alınır", () => {
  const bir = H.isaretle(profil(), "konu:calculus", YOL);
  assert.deepEqual(bir.tamam, { "MATH 2413": true, "MATH 2423": true });
  assert.equal(adim(WFU, bir, "konu:calculus").durum, "tamam");
  assert.deepEqual(H.isaretle(bir, "konu:calculus", YOL).tamam, {});
  const yarim = H.isaretle(profil(), "MATH 2413", YOL);
  assert.deepEqual(yarim.tamam, { "MATH 2413": true });
  assert.deepEqual(H.isaretle(yarim, "konu:calculus", YOL).tamam, { "MATH 2413": true, "MATH 2423": true });
});

test("ders dışındaki adım kendi adıyla işaretlenir, eldeki profil değişmez", () => {
  const once = profil();
  const sonra = H.isaretle(once, "referans:wfu-stats", YOL);
  assert.deepEqual([once.adimlar, sonra.adimlar], [{}, { "referans:wfu-stats": true }]);
  assert.deepEqual(H.isaretle(sonra, "referans:wfu-stats", YOL).adimlar, {});
  const derssiz = { ...YOL, konular: { ...YOL.konular, analiz: { ad: "Analiz", dersler: [] } } };
  assert.deepEqual(H.isaretle(once, "konu:analiz", derssiz).adimlar, { "konu:analiz": true });   // dersi olmayan konu
});

test("eksik dersin yanında nasıl kapanacağı yazar", () => {
  assert.match(adim(WFU, profil({ programlama: false }), "konu:programlama").ayrinti, /programlama derslerini aç/);
  assert.match(adim(WFU, profil({ minor: false }), "konu:lineer_cebir").ayrinti, /math minor'ı aç/);
  const dif = program({}, { dersler: [{ konu: "diferansiyel", zorunlu: false }] });
  assert.match(adim(dif, profil(), "konu:diferansiyel").ayrinti, /Başka ders seç.*minor'ına da sayıl/);
  assert.doesNotMatch(adim(dif, profil({ minor: false }), "konu:diferansiyel").ayrinti, /minor/);
});

test("listedeki her programın yolu kurulabiliyor", () => {
  assert.ok(GERCEK.length > 0);
  for (const p of GERCEK) {
    for (const pr of [profil(), profil({ minor: false, programlama: false, ortalama: 3.6, gre: 165, aleks: "61" }),
      profil({ rota: { "Bahar 2027": ["MATH 2413", "QA 2333"] }, tamam: { "MATH 2423": true, "ECON 2013": true } })]) {
      const yol = H.girisYolu(p, pr, GERCEK_YOL);
      const idler = yol.map((a) => a.id);
      assert.equal(new Set(idler).size, idler.length, p.kimlik);
      assert.ok(idler.includes(`basvuru:${p.kimlik}`), p.kimlik);
      for (const a of yol) {
        assert.ok(a.baslik && a.zaman && Number.isFinite(a.sira), `${p.kimlik} ${a.id}`);
        assert.ok(["tamam", "planinda", "rotada", "secilecek", "eksik", "yapilacak", "sor"].includes(a.durum), `${p.kimlik} ${a.id}`);
        assert.ok(!/undefined|null|NaN/.test(`${a.baslik} ${a.ayrinti} ${a.zaman}`), `${p.kimlik} ${a.id}: ${a.ayrinti}`);
      }
    }
  }
});

// ------------------------------------------------------------------ profil: notlar ve stajlar

test("harf notlarından ortalama: kredi ağırlıklı, yalnızca biten ve notu girilen dersler", () => {
  const p = profil({ tamam: { "BUSN 3201": true, "MATH 2413": true, "ENGL 1013": true, "QA 2333": true },
    notlar: { "BUSN 3201": "C", "MATH 2413": "B", "ENGL 1013": "A", "ECON 2013": "F" } });
  const { hepsi, sayisal } = H.dersOrtalamasi(p, YOL);
  assert.deepEqual(hepsi, { ortalama: 3.29, kredi: 7 });          // (1x2 + 3x3 + 3x4) / 7; bitmemiş ECON 2013 sayılmaz
  assert.deepEqual(sayisal, { ortalama: 3, kredi: 3 });
  assert.deepEqual(H.dersOrtalamasi(profil(), YOL), { hepsi: null, sayisal: null });
  const ek = profil({ tamam: { EK1: true, "ENGL 1013": true }, notlar: { EK1: "B", "ENGL 1013": "A" }, ekKredi: { EK1: 1 } });
  assert.deepEqual(H.dersOrtalamasi(ek, YOL).hepsi, { ortalama: 3.75, kredi: 4 });          // kredisini senin seçtiğin ders
});

test("F alınan ders bitmiş sayılmaz ama ortalamaya girer", () => {
  const p = profil({ tamam: { "MATH 2413": true, "MATH 2423": true }, notlar: { "MATH 2413": "A", "MATH 2423": "F" } });
  assert.equal(adim(WFU, p, "konu:calculus").durum, "secilecek");
  assert.equal(adim(WFU, { ...p, notlar: { "MATH 2413": "A", "MATH 2423": "D" } }, "konu:calculus").durum, "tamam");
  assert.equal(H.dersOrtalamasi(p, YOL).hepsi.ortalama, 2);
});

test("F alınan ders yol haritasında bitmemiş görünür; yeniden işaretlenince F silinir", () => {
  const rota = { "Güz 2027": ["ECON 2013"] };
  const kaldi = profil({ rota, tamam: { "ECON 2013": true }, notlar: { "ECON 2013": "F" } });
  const bitti = (pr) => R.donemler(pr, YOL).flatMap((d) => d.dersler).find((d) => d.kod === "ECON 2013").bitti;
  assert.equal(bitti(kaldi), false);
  const gecti = H.isaretle(kaldi, "ECON 2013", YOL);
  assert.equal(bitti(gecti), true);
  assert.deepEqual(gecti.notlar, {});
  // Yanlışlıkla kaldırılan işaret geri konunca harf yerinde durur.
  const a = profil({ rota, tamam: { "ECON 2013": true }, notlar: { "ECON 2013": "A" } });
  const geri = H.isaretle(H.isaretle(a, "ECON 2013", YOL), "ECON 2013", YOL);
  assert.deepEqual([geri.tamam, geri.notlar], [a.tamam, a.notlar]);
});

test("yazdığın staj, staj isteyen programda sayılır", () => {
  const p = program({}, { is_deneyimi: "2 staj tercih ediliyor", staj: 2 });
  const staj = { alan: "veri", ay: 3, ad: "" };
  assert.equal(H.stajSayisi(profil({ stajlar: [staj], adimlar: { "staj-2029": true } })), 1);      // aynı staj iki kez sayılmaz
  assert.equal(adim(p, profil({ staj: 0, stajlar: [staj, staj] }), "deneyim:ornek-ms").durum, "tamam");
  assert.equal(adim(p, profil({ staj: 2, stajlar: [staj] }), "deneyim:ornek-ms").durum, "planinda");      // staj: başvuruya kadar toplam
  assert.equal(adim(p, profil({ staj: 1, stajlar: [staj] }), "deneyim:ornek-ms").durum, "eksik");
});

// ------------------------------------------------------------------ öneriler

const bolum = (ad, yuzde, yakin) => ({ ad, yuzde, ...(yakin && { yakin }) });
const TAM = { ucret: "60000 USD", ise_girme: "92 / 6 ay" };
const nedenler = (p, pr) => H.nedenler(p, pr, YOL);

test("öneri nedenleri: bölümü yakın sınıf artı, uzak sınıf eksi", () => {
  const p = (yuzde) => program({ sinif: sinif({ bolumler: [bolum("Ekonomi", yuzde, true), bolum("Mühendislik", 90 - yuzde)] }) });
  assert.match(nedenler(p(44), profil()).artilar.join(), /%44'ü ekonomi ya da işletme/);
  assert.match(nedenler(p(5), profil()).eksiler.join(), /%5'i ekonomi ya da işletme/);
  const orta = nedenler(p(20), profil());
  assert.doesNotMatch([...orta.artilar, ...orta.eksiler].join(), /ekonomi/);
  assert.doesNotMatch(JSON.stringify(nedenler(program(), profil())), /ekonomi/);                   // okul yazmıyorsa söylenmez
});

test("öneri nedenleri: dersler, GRE, staj ve iş deneyimi", () => {
  const p = program({ alan: "finans", sinif: sinif({ gre: 165, gre_tur: "ortalama", deneyim_ay: 36 }) }, {
    dersler: [{ konu: "calculus", zorunlu: true }, { konu: "programlama", zorunlu: false }], is_deneyimi: "2 staj", staj: 2 });
  const planli = nedenler(p, profil({ gre: 168, programlama: false }));
  assert.match(planli.artilar.join("|"), /GRE'n 168.*165/);
  assert.match(planli.artilar.join("|"), /2 staj planında/);
  assert.match(planli.eksiler.join("|"), /Önerdiği ders alacakların arasında yok: Programlama/);
  assert.match(planli.eksiler.join("|"), /3 yıl/);
  const bitmis = nedenler(p, profil({ gre: 160, stajlar: [{ alan: "finans", ay: 3, ad: "" }, { alan: "veri", ay: 2, ad: "" }] }));
  assert.match(bitmis.eksiler.join("|"), /GRE'n 160.*165/);
  assert.match(bitmis.artilar.join("|"), /İstediği 2 dersin hepsi alacakların arasında/);
  const rotada = { "Bahar 2027": ["MATH 2413"], "Yaz 2027": ["MATH 2423"], "Bahar 2028": ["CIS 3153"] };
  assert.match(nedenler(p, profil({ rota: rotada })).artilar.join("|"), /İstediği 2 dersin hepsi rotanda/);
  assert.match(bitmis.artilar.join("|"), /[Ff]inans stajın/);
  assert.match(nedenler(program({ sinif: sinif({ deneyim_ay: 5 }) }), profil()).artilar.join(), /yeni mezun/);
  const oneren = { is_deneyimi: "Tercih ediliyor, zorunlu değil", deneyim_onerilen: true };
  assert.match(nedenler(program({}, oneren), profil()).eksiler.join(), /ş deneyimi olanları tercih ediyor/);
  // Sınıfın çoğu yeni mezunsa ikinci kez eksi yazılmaz.
  assert.deepEqual(nedenler(program({ sinif: sinif({ deneyim_ay: 5 }) }, oneren), profil()).eksiler, []);
  assert.equal(nedenler(program({ sinif: sinif({ deneyim_ay: 36 }) }, oneren), profil()).eksiler.length, 1);
});

test("öneriler zorluğa göre ayrılır, kapalı ve şartı tutmayan program önerilmez", () => {
  const liste = [
    program({ kimlik: "ilk10", okul: "A", bilgiler: { prestij: "3", ...TAM } }),
    program({ kimlik: "geride", okul: "B", bilgiler: { prestij: "30", ...TAM }, ...sinifNotu(3.9) }),
    program({ kimlik: "dengi", okul: "C", bilgiler: { prestij: "20", ...TAM }, ...sinifNotu(3.6) }),
    program({ kimlik: "guvenli", okul: "D", bilgiler: { prestij: "40", ...TAM }, ...sinifNotu(3.3) }),
    program({ kimlik: "sart", okul: "E", bilgiler: { prestij: "30", ...TAM } }, { ortalama: enAz(3) }),
    program({ kimlik: "bilinmeyen", okul: "F", bilgiler: { prestij: "30", ...TAM } }),
    program({ kimlik: "kapali", okul: "G", engel: "Vize vermiyor", bilgiler: { prestij: "1", ...TAM } }),
    program({ kimlik: "dersi-eksik", okul: "H", bilgiler: { prestij: "2", ...TAM } }, { dersler: [{ konu: "programlama", zorunlu: true }] }),
    program({ kimlik: "notu-yuksek", okul: "I", bilgiler: { prestij: "4", ...TAM } }, { ortalama: enAz(3.8) }),
    program({ kimlik: "burslu", okul: "K", liste: "garanti", destek: { etiket: "yazili" }, bilgiler: { cepten: "0 USD" } }, { ortalama: enAz(3) }),
  ];
  const oneri = H.oner(liste, profil({ ortalama: 3.65, programlama: false }), YOL, KUR);
  const kimlikler = (grup) => oneri[grup].map((o) => o.p.kimlik).sort();
  assert.deepEqual(kimlikler("zor"), ["geride", "ilk10"]);
  assert.deepEqual(kimlikler("denk"), ["dengi"]);
  assert.deepEqual(kimlikler("guvenli"), ["guvenli"]);
  assert.deepEqual(kimlikler("notsuz"), ["bilinmeyen", "sart"]);       // okul, aldığı öğrencilerin notunu yazmıyor
  assert.deepEqual(kimlikler("destek"), ["burslu"]);
});

test("öneriler tek alanla dolmaz: aynı alandan en çok iki program, yer kalırsa gerisi", () => {
  const p = (kimlik, alan, sira) => program({ kimlik, okul: kimlik, alan, bilgiler: { prestij: String(sira), ...TAM }, ...sinifNotu(3.6) });
  const analitik = ["a1", "a2", "a3", "a4", "a5"].map((k, i) => p(k, "is_analitigi", 12 + i));
  const denkler = (liste) => H.oner(liste, profil({ ortalama: 3.6 }), YOL, KUR).denk.map((o) => o.p.kimlik);
  assert.deepEqual(denkler([...analitik, p("f1", "finans", 24)]), ["a1", "a2", "a3", "f1"]);
  assert.deepEqual(denkler([...analitik, p("f1", "finans", 23), p("v1", "veri_bilimi", 24)]), ["a1", "a2", "f1", "v1"]);
  assert.deepEqual(denkler(analitik), ["a1", "a2", "a3", "a4"]);
});

test("öneri sırası: puan aynıysa sana uyan öne geçer; okul başına bir program", () => {
  const p = (kimlik, okul, bolumler) => program({ kimlik, okul, bilgiler: { prestij: "30", ...TAM }, sinif: sinif({ ortalama: 3.6, tur: "ortalama", gre: 165, gre_tur: "ortalama", bolumler }) });
  const uzak = [bolum("Mühendislik", 90), bolum("Ekonomi", 5, true)];
  const yakin = [bolum("İşletme", 50, true), bolum("Mühendislik", 20)];
  const kimlikler = (liste) => H.oner(liste, profil({ ortalama: 3.6 }), YOL, KUR).denk.map((o) => o.p.kimlik);
  assert.deepEqual(kimlikler([p("uzak", "A", uzak), p("yakin", "B", yakin)]), ["yakin", "uzak"]);
  assert.deepEqual(kimlikler([p("a1", "A", uzak), p("a2", "A", yakin)]), ["a2"]);
});

test("öneriler mezuniyet tarihine bakar: ABD'de yaz başlangıcı bulunmayan sona iner ve uyarı alır", () => {
  const p = (kimlik, sira, fazla = {}) => program({ kimlik, okul: kimlik, bilgiler: { prestij: String(sira), ...TAM }, ...sinifNotu(3.6), ...fazla });
  const yaz = { baslangic: { ay: 7, yazi: "temmuz başı" } };
  const { denk } = H.oner([p("guz", 12), p("yaz", 40, yaz), p("kanada", 45, { ulke: "Kanada" })], profil({ ortalama: 3.6 }), YOL, KUR);
  assert.deepEqual(denk.map((o) => o.p.kimlik), ["yaz", "kanada", "guz"]);
  // Alan sınırı, tarihi uyanı eleyip yerine uymayanı getirmez.
  const hepsi = [p("y1", 30, yaz), p("y2", 31, yaz), p("y3", 32, yaz), p("y4", 33, yaz), p("g", 12, { alan: "finans" })];
  assert.deepEqual(H.oner(hepsi, profil({ ortalama: 3.6 }), YOL, KUR).denk.map((o) => o.p.kimlik), ["y1", "y2", "y3", "y4"]);
  assert.match(denk[0].artilar[0], /Yazın başlıyor \(temmuz başı\)/);
  assert.match(denk[2].eksiler[0], /Yaz başlangıcı bulunmadı/);
  const guzde = H.oner([p("g2", 12, { guz_baslangici: { yazi: "ağustos" } })], profil({ ortalama: 3.6 }), YOL, KUR).denk[0];
  assert.match(guzde.eksiler[0], /Başlangıcı ağustos; mart mezuniyetine uymuyor/);
  assert.ok(!/başlıyor|başlangıcı/.test([...denk[1].artilar, ...denk[1].eksiler].join()));     // 5 ay kuralı ABD içindeki geçişle ilgili
});

test("Diğer listesinden yalnızca yazın başlayanlar önerilir", () => {
  const p = (kimlik, fazla) => program({ kimlik, okul: kimlik, liste: "diger", bilgiler: { ucret: "50000 USD" }, ...sinifNotu(3.5), ...fazla });
  const { guvenli } = H.oner([p("yazlik", { baslangic: { ay: 6, yazi: "haziran" } }), p("gunsuz", { baslangic: { ay: null, yazi: "yaz dönemi" } }), p("guzluk", {})],
    profil({ ortalama: 3.7 }), YOL, KUR);
  assert.deepEqual(guvenli.map((o) => o.p.kimlik).sort(), ["gunsuz", "yazlik"]);
  const yaz = { baslangic: { ay: 6, yazi: "haziran" } };
  const sirali = H.oner([p("pahali", { ...yaz, bilgiler: { ucret: "80000 USD" } }), p("ucuz", yaz)], profil({ ortalama: 3.7 }), YOL, KUR).guvenli;
  assert.deepEqual(sirali.map((o) => o.p.kimlik), ["ucuz", "pahali"]);
  assert.match(guvenli.find((o) => o.p.kimlik === "gunsuz").artilar[0], /gününü okula sor/);
});

test("yıllık ücret programın toplamı sayılmaz", () => {
  assert.equal(H.yillikUcret({ yil: "2026-27, yıllık, uluslararası" }), true);
  assert.equal(H.yillikUcret({ yil: "yıllık; AB dışı" }), true);
  assert.equal(H.yillikUcret({ yil: "2027-28, 1 yıllık yol; 2 yıllık yol 41.800 €" }), false);
  assert.equal(H.yillikUcret({ yil: "2026-27, bir yıllık okul ücreti" }), false);
  assert.equal(H.yillikUcret({ yil: "2025-26, yılda 10.601 CAD, 2 yıl" }), false);
  assert.equal(H.yillikUcret(undefined), false);
});

test("not da hedef de yokken öneri örnek hedefle çıkar", () => {
  const p = program({ kimlik: "dengi", bilgiler: { prestij: "20", ...TAM }, ...sinifNotu(3.7) });
  assert.equal(H.ORNEK_HEDEF, 3.7);
  assert.deepEqual(H.oner([p], profil(), YOL, KUR).denk.map((o) => o.p.kimlik), ["dengi"]);
});

test("listedeki programlarla öneri: her not için dolu, hiçbiri kapalı değil, yazılar düzgün", () => {
  const portal = JSON.parse(fs.readFileSync(path.join(PORTAL, "veri", "portal.js"), "utf8").replace(/^window\.PORTAL = /, "").replace(/;\s*$/, ""));
  for (const ortalama of [2.6, 3, 3.3, 3.5, 3.7, 3.9, 4]) {
    for (const pr of [profil({ ortalama, programlama: false }), profil({ ortalama, gre: 168, stajlar: [{ alan: "finans", ay: 3, ad: "" }] })]) {
      const oneri = H.oner(portal.programlar, pr, GERCEK_YOL, portal.kurlar);
      const hepsi = Object.values(oneri).flat();
      assert.ok(hepsi.length > 0, `${ortalama} için öneri yok`);
      assert.equal(new Set(hepsi.map((o) => o.p.kimlik)).size, hepsi.length);
      for (const o of hepsi) {
        assert.equal(o.p.engel, null);
        assert.deepEqual(H.eksikZorunlular(o.p, pr, GERCEK_YOL), [], o.p.kimlik);
        assert.ok(!/undefined|null|NaN/.test([o.zorluk.neden, ...o.artilar, ...o.eksiler].join(" ")), o.p.kimlik);
      }
    }
  }
});

test("seni ne ilerletir: en çok programı açan iş önce gelir, yapılmış iş söylenmez", () => {
  const p = (kimlik, sart, ust = {}) => program({ kimlik, bilgiler: { prestij: "30" }, ...ust }, sart);
  const liste = [
    p("a", { dersler: [{ konu: "programlama", zorunlu: true }] }), p("b", { dersler: [{ konu: "programlama", zorunlu: true }] }),
    p("c", { sinav: { durum: "zorunlu", tur: "GRE", en_az: null, not: null } }),
    p("d", {}, sinifNotu(3.75)), p("e", {}, sinifNotu(3.75)), p("f", {}, sinifNotu(3.75)),
  ];
  const isler = (pr) => H.ilerleten(liste, pr, YOL).map((i) => [i.id, i.sayi]);
  assert.deepEqual(isler(profil({ ortalama: 3.6, programlama: false })), [["ortalama", 3], ["programlama", 2], ["sinav", 1]]);
  assert.deepEqual(isler(profil({ ortalama: 3.6, gre: 168 })), [["ortalama", 3]]);
  assert.deepEqual(isler(profil({ ortalama: 3.6, programlama: false, gre: 168, rota: { "Bahar 2028": ["CIS 3153"] } })), [["ortalama", 3]]);      // rotanda zaten var
  assert.deepEqual(isler(profil({ ortalama: 4, gre: 168 })), []);
  const minorsuz = H.ilerleten([p("a", { dersler: [{ konu: "calculus", zorunlu: true }] })], profil({ ortalama: 4, minor: false, gre: 168 }), YOL);
  assert.deepEqual(minorsuz.map((i) => [i.id, i.sayi, i.degisim]), [["minor", 1, { minor: true }]]);
});

// ------------------------------------------------------------------ istediklerim ve deneme

test("ortak eksikler en çok istenenden başlar, biten konu listeden çıkar", () => {
  const a = program({ kimlik: "a" }, { dersler: [{ konu: "lineer_cebir", zorunlu: true }, { konu: "programlama", zorunlu: true }] });
  const b = program({ kimlik: "b" }, { dersler: [{ konu: "lineer_cebir", zorunlu: false }] });
  const liste = H.ortakEksikler([a, b], profil({ programlama: false, rota: { "Bahar 2028": ["MATH 3083"] } }), YOL);
  assert.deepEqual(liste.map((e) => [e.konu, e.sayi, e.durum]), [["lineer_cebir", 2, "rotada"], ["programlama", 1, "eksik"]]);
  assert.deepEqual(H.ortakEksikler([a, b], profil({ tamam: { "MATH 3083": true } }), YOL).map((e) => e.konu), ["programlama"]);
  assert.deepEqual(H.ortakEksikler([], profil(), YOL), []);
});

test("şöyle olursa: minor kapanınca dersi karşılanan program ve açık destek azalır", () => {
  const p = program({ kimlik: "hedef", bilgiler: { prestij: "30" }, ...sinifNotu(3.5) }, { dersler: [{ konu: "calculus", zorunlu: true }] });
  const asil = profil({ ortalama: 3.6 });
  const sonuc = H.dene([p, WFU], asil, { ...asil, minor: false }, YOL);
  assert.deepEqual(sonuc.dersTamam, [2, 0]);
  assert.deepEqual(sonuc.garantiAcik, [1, 0]);
  assert.deepEqual(sonuc.degisen.map((d) => [d.kimlik, d.once, d.sonra]), [["hedef", "güvenli", "zor"], ["wfu-stats", "bilgi yok", "zor"]]);
  assert.deepEqual(H.dene([p, WFU], asil, asil, YOL).degisen, []);
  const rotada = { ...asil, rota: { "Bahar 2027": ["MATH 2413"], "Yaz 2027": ["MATH 2423"] } };
  assert.deepEqual(H.dene([p], rotada, { ...rotada, minor: false }, YOL).dersTamam, [1, 1]);       // dersi rotana koyduysan minor'a bağlı değil
});

test("önerilen dersin yanında gerekçesi yazar", () => {
  const liste = [program({ kimlik: "a" }, { dersler: [{ konu: "calculus", zorunlu: true }] }), program({ kimlik: "b" }, { dersler: [{ konu: "calculus", zorunlu: false }] }),
    program({ kimlik: "kapali", engel: "Vize vermiyor" }, { dersler: [{ konu: "calculus", zorunlu: true }] })];
  const neden = (kod, fazla) => H.dersNedeni(kod, liste, profil(fazla), YOL);
  assert.match(neden("MATH 2413"), /^Math minor dersi\. 2 program istiyor, 1'i zorunlu tutuyor\..*MATH 2423 için ön koşul\..*ALEKS'ten 76/);
  assert.doesNotMatch(neden("MATH 2413", { aleks: "61" }), /ALEKS/);
  assert.match(neden("ENGL 1013"), /^Bölüm dersi\. ENGL 1023 için ön koşul\.$/);
  assert.match(neden("ECON 3803"), /^Ekonomi seçmelisi\.$/);
  assert.match(neden("CIS 3153"), /^Programlama hedefin için\..*CIS 3233/);
  assert.match(neden("HUM1"), /Tarih, felsefe/);
  for (const kod of Object.keys(R.gerekenler(profil({ minor: false, aleks: "0" }), YOL))) {
    assert.doesNotMatch(H.dersNedeni(kod, GERCEK, profil({ minor: false, aleks: "0" }), YOL), /undefined|null|NaN|\.\./, kod);
  }
});

test("garanti seçenekler önce desteğin kesinliğine, sonra cepten çıkana göre sıralanır", () => {
  const g = (kimlik, etiket, cepten) => program({ kimlik, liste: "garanti", destek: { etiket }, bilgiler: cepten ? { cepten } : {} });
  const liste = [g("sinirli", "sinirli", "0 USD"), g("yok", "yazili"), g("pahali", "yazili", "30000 USD"), g("ucuz", "yazili", "10000 CAD")];
  assert.deepEqual(H.garantiSirala(liste, KUR).map((p) => p.kimlik), ["ucuz", "pahali", "yok", "sinirli"]);
});

// ------------------------------------------------------------------ yazım

test("para, tarih, oran ve maaş Türkçe yazılır", () => {
  assert.equal(H.paraYaz("96884 USD"), "96.884\u00a0$");      // bölünmez boşluk: işaret alt satıra düşmesin
  assert.equal(H.paraYaz("51000 GBP"), "51.000\u00a0£");
  assert.equal(H.paraYaz("0 USD"), "0\u00a0$");
  assert.equal(H.paraYaz("21202 CAD"), "21.202\u00a0CAD");
  assert.equal(H.tarihYaz("2027-01-05"), "5 Ocak 2027");
  assert.deepEqual(H.oranYaz("98.5 / 6 ay"), { oran: "%98,5", sure: "6 ay içinde" });
  assert.equal(H.oranYaz("84 / mezuniyette").sure, "mezun olurken");
  assert.equal(H.oranYaz("92 / yazmıyor").sure, "süresini okul yazmıyor");
  assert.equal(H.sayiYaz(3.64), "3,64");
});

test("sayının eki: 9 adımın 2'si", () => {
  const beklenen = { 1: "1'i", 2: "2'si", 3: "3'ü", 4: "4'ü", 5: "5'i", 6: "6'sı", 7: "7'si", 8: "8'i", 9: "9'u", 10: "10'u",
    12: "12'si", 20: "20'si", 30: "30'u", 40: "40'ı", 50: "50'si", 60: "60'ı", 70: "70'i", 80: "80'i", 90: "90'ı", 100: "100'ü" };
  for (const [sayi, yazi] of Object.entries(beklenen)) assert.equal(H.ekli(Number(sayi)), yazi);
});

// ------------------------------------------------------------------ cihazdaki kayıt

test("bozuk kayıt boş profille açılır, doğru alanlar korunur", () => {
  for (const bozuk of [null, undefined, "", "{", "[]", "7", '"a"', "null"]) {
    assert.deepEqual(H.kayitOku(bozuk, YOL), H.bosProfil(), String(bozuk));
  }
  const okunan = H.kayitOku(JSON.stringify({ ortalama: 9, gre: "abc", aleks: "9999", minor: "evet", rota: { "Bahar 2027": ["MATH 2413", "YOK 1"], "Bahar 1999": ["ENGL 1013"] }, staj: 1, yildiz: ["mit-mban", "mit-mban", 5],
    tamam: { "MATH 2413": true, x: "y", "YOK 1": true }, adimlar: [], agirlik: { prestij: 200, ucret: 40 }, yabanci: 1 }), YOL);
  assert.deepEqual([okunan.ortalama, okunan.gre, okunan.aleks, okunan.minor, okunan.staj], [null, null, "76", true, 1]);
  assert.deepEqual(okunan.rota, { "Bahar 2027": ["MATH 2413"] });
  assert.deepEqual(okunan.yildiz, ["mit-mban"]);
  assert.deepEqual(okunan.tamam, { "MATH 2413": true });
  assert.deepEqual(okunan.adimlar, {});
  assert.deepEqual([okunan.agirlik.prestij, okunan.agirlik.ucret], [30, 40]);
  assert.ok(!("yabanci" in okunan));
});

test("profilin yeni alanları: eski kayıt açılır, bozuk not, hedef ve staj atılır", () => {
  const eski = H.kayitOku(JSON.stringify({ ortalama: 3.5, staj: 1, tamam: {}, adimlar: {}, yildiz: [] }), YOL);
  assert.deepEqual([eski.ortalama, eski.hedef, eski.notlar, eski.stajlar], [3.5, null, {}, []]);
  const okunan = H.kayitOku(JSON.stringify({ hedef: 5, notlar: { "MATH 2413": "A", "MATH 2423": "Z", "ECON 2013": 4, constructor: "A", "ENGL 1013": "constructor" },
    stajlar: [{ alan: "veri", ay: 3, ad: "x".repeat(200) }, { alan: "yok", ay: 3 }, { alan: "finans", ay: 99 }, { alan: "finans", ay: 2.6 }, null, 5] }), YOL);
  assert.equal(okunan.hedef, null);
  assert.deepEqual(okunan.notlar, { "MATH 2413": "A" });
  assert.deepEqual(okunan.stajlar.map((s) => [s.alan, s.ay, s.ad.length]), [["veri", 3, 60], ["finans", 3, 0]]);
  assert.equal(H.kayitOku(JSON.stringify({ hedef: 3.85 }), YOL).hedef, 3.85);
  assert.equal(H.kayitOku(JSON.stringify({ stajlar: Array(50).fill({ alan: "veri", ay: 1 }) }), YOL).stajlar.length, 12);
});

test("programlama hedefi: eski kayıtta kapalı duran açılır, yeni kayıtta kapattıysan kapalı kalır", () => {
  assert.equal(H.kayitOku(JSON.stringify({ plan: "1023", programlama: false }), YOL).programlama, true);
  assert.equal(H.kayitOku(JSON.stringify({ aleks: "76", programlama: false }), YOL).programlama, false);
  assert.equal(H.kayitOku(JSON.stringify({ ...H.bosProfil(), programlama: false }), YOL).programlama, false);
});

test("kaydın içindeki tehlikeli anahtar profili bozmaz", () => {
  const okunan = H.kayitOku('{"tamam":{"__proto__":true,"constructor":true,"MATH 2413":true},"yildiz":["__proto__"]}', YOL);
  assert.equal(okunan.tamam["MATH 2413"], true);
  assert.equal(Object.getPrototypeOf(okunan.tamam), Object.prototype);
  assert.equal({}.kirli, undefined);
});

test("kayıtlarımı taşı: aynı kayıt geri gelir, bozuk metin hata verir", () => {
  const dolu = { ...H.bosProfil(), ortalama: 3.7, gre: 166, yildiz: ["wfu-stats", "mit-mban"], tamam: { "MATH 2413": true },
    adimlar: { "basvuru:wfu-stats": true, sinav: true }, minor: false, hedef: 3.8, notlar: { "MATH 2413": "A" },
    stajlar: [{ alan: "finans", ay: 3, ad: "Şöyle bir şirket" }], aleks: "61", programlama: false,
    rota: { "Bahar 2027": ["MATH 1233", "ENGL 1013"], "Güz 2028": ["EK1", "HUM1"] }, dersAdi: { HUM1: "HIST 1013, Dünya Tarihi" }, ekKredi: { EK1: 2 } };
  const metin = H.tasiYaz(dolu);
  assert.match(metin, /^MP1:/);
  assert.deepEqual(H.tasiOku(metin, YOL), dolu);
  assert.deepEqual(H.tasiOku(`  ${metin.slice(0, 40)}\n${metin.slice(40)} `, YOL), dolu);   // mesajda satır bölünmüş olabilir
  for (const bozuk of ["", "merhaba", "MP1:", "MP1:%%%", "MP1:" + btoa("7"), "MP1:" + btoa("[]"), metin.slice(0, -6)]) {
    assert.throws(() => H.tasiOku(bozuk, YOL), /metin/i, bozuk);
  }
});

// ------------------------------------------------------------------ beceriler

const beceri = (ad, ek = {}) => ({ ad, seviye: "orta", kanit: "ders", not: "", ...ek });

test("eski kayıt ve eski taşıma metni hiçbir şey kaybetmeden açılır, beceri listesi boş gelir", () => {
  const eski = { ...H.bosProfil(), ortalama: 3.5, yildiz: ["mit-mban"], tamam: { "MATH 2413": true }, stajlar: [{ alan: "veri", ay: 3, ad: "" }] };
  delete eski.beceriler;
  assert.deepEqual(H.kayitOku(JSON.stringify(eski), YOL), { ...eski, beceriler: [] });
  assert.deepEqual(H.tasiOku(H.tasiYaz(eski), YOL), { ...eski, beceriler: [] });
});

test("bozuk beceri satırı atılır, uzun yazı kısalır, en çok 30 beceri kalır", () => {
  const oku = (beceriler) => H.kayitOku(JSON.stringify({ beceriler }), YOL).beceriler;
  for (const bozuk of ["x", 5, {}, null]) assert.deepEqual(oku(bozuk), [], JSON.stringify(bozuk));
  const okunan = oku([null, 5, "Excel", [], {}, beceri(""), beceri("   "), beceri(7), beceri("A", { seviye: "usta" }), beceri("B", { seviye: "constructor" }),
    beceri("C", { kanit: "__proto__" }), beceri("Excel", { not: 9, yabanci: 1 }), beceri("EXCEL"), beceri("x".repeat(100), { not: "y".repeat(500) })]);
  assert.deepEqual(okunan.map((b) => [b.ad.length, b.not.length]), [[5, 0], [40, 120]]);
  assert.deepEqual(Object.keys(okunan[0]), ["ad", "seviye", "kanit", "not"]);
  assert.equal(oku(Array.from({ length: 50 }, (_, i) => beceri(`Beceri ${i}`))).length, 30);
});

test("aynı ad iki kez eklenmez: büyük küçük harf ve Türkçe I, İ fark etmez", () => {
  for (const [var_olan, yeni] of [["Power BI", "power bi"], ["Power BI", "POWER Bİ"], ["Power BI", "power bı"], ["SQL", "sql"],
    ["İstatistik", "istatistik"], ["İstatistik", "ISTATISTIK"], ["İstatistik", "İstatistik".toLowerCase()], ["Excel", "  excel  "]]) {
    assert.match(H.beceriKoy([beceri(var_olan)], beceri(yeni)).hata, /zaten/, `${var_olan} / ${yeni}`);
  }
  assert.equal(H.beceriKoy([beceri("R")], beceri("Rust")).beceriler.length, 2);
});

test("düzenlerken kendi adı tekrar sayılmaz, başka becerinin adı alınamaz, 30 doluyken düzenlenir", () => {
  const liste = [beceri("Excel"), beceri("SQL")];
  assert.equal(H.beceriKoy(liste, beceri("sql", { seviye: "ileri" }), 1).beceriler[1].seviye, "ileri");
  assert.match(H.beceriKoy(liste, beceri("EXCEL"), 1).hata, /zaten/);
  const dolu = Array.from({ length: 30 }, (_, i) => beceri(`Beceri ${i}`));
  assert.match(H.beceriKoy(dolu, beceri("Python")).hata, /30/);
  assert.equal(H.beceriKoy(dolu, beceri("Python"), 0).beceriler.length, 30);
});

test("beceriler taşıma metniyle aynen geri gelir", () => {
  const dolu = profil({ beceriler: [beceri("Python", { kanit: "proje", not: "Küçük bir çözümleme yaptım" })] });
  assert.deepEqual(H.tasiOku(H.tasiYaz(dolu), YOL), dolu);
});

test("beceri dersin yerine sayılmaz: zorluk, puan, konu durumu, eksik dersler ve öneri nedenleri aynı kalır", () => {
  const p = program({ bilgiler: { prestij: "30", ucret: "50000 USD", ise_girme: "90 / 6 ay" }, ...sinifNotu(3.5) },
    { dersler: [{ konu: "programlama", zorunlu: true }] });
  const once = profil({ ortalama: 3.6, programlama: false });
  const sonra = { ...once, beceriler: H.HAZIR_BECERILER.map((ad) => beceri(ad, { seviye: "ileri", kanit: "sertifika" })) };
  assert.deepEqual(H.eksikZorunlular(p, sonra, YOL), H.eksikZorunlular(p, once, YOL));
  assert.ok(H.eksikZorunlular(p, sonra, YOL).length > 0);
  assert.deepEqual(H.konuDurumu("programlama", sonra, YOL), H.konuDurumu("programlama", once, YOL));
  assert.deepEqual(H.zorluk(p, sonra, YOL), H.zorluk(p, once, YOL));
  assert.deepEqual(H.puan(p, sonra.agirlik, KUR), H.puan(p, once.agirlik, KUR));
  assert.deepEqual(H.nedenler(p, sonra, YOL), H.nedenler(p, once, YOL));
});

// ------------------------------------------------------------------ çeyrek kapatma

const GUN_ = "2027-06-01";
const kapanis = (pr, programlar) => H.kapanisKaydi(programlar, pr, YOL, GUN_);
const hedefOkul = (sinifOrt = 3.5, sart = {}) => program({ bilgiler: { prestij: "30" }, ...sinifNotu(sinifOrt) }, { ortalama: enAz(3), ...sart });
const satirOrnegi = { gun: GUN_, ortalama: null, biten: 6, staj: 0, beceri: 1, denk: 2, guvenli: 3, okullar: { "ornek-ms": "d1 abc def" } };

test("kapanış: eski ve boş kayıt hiçbir şey kaybetmeden açılır", () => {
  const eski = { ...H.bosProfil(), ortalama: 3.5, tamam: { "ENGL 1013": true }, rota: { "Bahar 2027": ["ENGL 1013"] } };
  delete eski.kapananlar;
  assert.deepEqual(H.kayitOku(JSON.stringify(eski), YOL), { ...eski, kapananlar: {} });
  assert.deepEqual(H.tasiOku(H.tasiYaz(eski), YOL), { ...eski, kapananlar: {} });
  assert.deepEqual(H.kayitOku(null, YOL).kapananlar, {});
});

test("kapanış: bozuk satır atılır, sağlamı kalır", () => {
  const oku = (kapananlar) => H.kayitOku(JSON.stringify({ kapananlar }), YOL).kapananlar;
  for (const bozuk of ["x", 5, [], null]) assert.deepEqual(oku(bozuk), {}, JSON.stringify(bozuk));
  for (const bozuk of [null, "x", {}, { ...satirOrnegi, gun: "dün" }, { ...satirOrnegi, ortalama: 5 }, { ...satirOrnegi, biten: -1 },
    { ...satirOrnegi, denk: "2" }, { ...satirOrnegi, beceri: 31 }]) {
    assert.deepEqual(oku({ "Bahar 2027": bozuk, "Yaz 2027": satirOrnegi }), { "Yaz 2027": satirOrnegi }, JSON.stringify(bozuk));
  }
  assert.deepEqual(oku({ "Bahar 1999": satirOrnegi, "Okuldan önce": satirOrnegi }), {});
  const kirli = { ...satirOrnegi, yabanci: 1, okullar: { a: "d1 abc def", b: "<img>", c: 7 } };
  assert.deepEqual(oku({ "Bahar 2027": kirli })["Bahar 2027"], { ...satirOrnegi, okullar: { a: "d1 abc def" } });
});

test("kapanış: dolu kayıt taşıma metniyle aynen geri gelir", () => {
  const okullar = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`program-${i}`, "d1 1abcdef 1abcdef"]));
  const kapananlar = Object.fromEntries(YOL.donemler.filter((d) => d.ders).map((d) => [d.ad, { ...satirOrnegi, okullar }]));
  const dolu = profil({ kapananlar });
  assert.deepEqual(H.tasiOku(H.tasiYaz(dolu), YOL), dolu);
});

test("kapanış: sayılar o anın sayıları; not uydurulmaz, sonucu beklenen ders sayılmaz", () => {
  const bos = kapanis(profil(), [hedefOkul()]);
  assert.deepEqual([bos.ortalama, bos.biten, bos.staj, bos.beceri], [null, 0, 0, 0]);
  const rota = { "Bahar 2027": ["ENGL 1013", "BUSN 1103"] };
  const bir = kapanis(profil({ rota, tamam: { "ENGL 1013": true }, notlar: { "ENGL 1013": "A" } }), [hedefOkul()]);
  assert.deepEqual([bir.ortalama, bir.biten], [null, 3]);      // harften ortalama üretilmez
  const kaldi = kapanis(profil({ rota, tamam: { "ENGL 1013": true }, notlar: { "ENGL 1013": "F" } }), [hedefOkul()]);
  assert.equal(kaldi.biten, 0);
  const kapali = program({ kimlik: "kapali", engel: "Vize vermiyor" });
  assert.deepEqual(Object.keys(kapanis(profil(), [hedefOkul(), kapali]).okullar), ["ornek-ms"]);
});

test("kapanış: kendi değişikliğin zorluk farkı olarak yazılır", () => {
  const once = kapanis(profil({ ortalama: 3.2 }), [hedefOkul()]);
  const sonra = kapanis(profil({ ortalama: 3.6 }), [hedefOkul()]);
  const fark = H.kapanisFarki(once, sonra);
  assert.deepEqual(fark.degisen, [{ kimlik: "ornek-ms", once: "zor", sonra: "güvenli" }]);
  assert.deepEqual([fark.ortalama, fark.veri, fark.ayni], [[3.2, 3.6], [], false]);
  assert.equal(H.kapanisFarki(sonra, sonra).ayni, true);
});

test("kapanış: okulun verisi değişince fark sana yazılmaz", () => {
  const pr = profil({ ortalama: 3.6 });
  const fark = H.kapanisFarki(kapanis(pr, [hedefOkul(3.5)]), kapanis(pr, [hedefOkul(3.9)]));
  assert.deepEqual([fark.degisen, fark.tamamlanan, fark.ayni], [[], [], true]);
  assert.deepEqual(fark.veri.map((f) => [f.once, f.sonra, f.zorlukVeriden]), [["güvenli", "zor", true]]);
});

test("kapanış: eksik zorunlu dersi senin kapatman ile okulun şartı kaldırması ayrılır", () => {
  const sartli = hedefOkul(3.5, { dersler: [{ konu: "programlama", zorunlu: true }] });
  const eksik = profil({ ortalama: 3.6, programlama: false });
  const planli = profil({ ortalama: 3.6, programlama: false, rota: { "Bahar 2028": ["CIS 3153"] } });
  assert.deepEqual(H.kapanisFarki(kapanis(eksik, [sartli]), kapanis(planli, [sartli])).tamamlanan, ["ornek-ms"]);
  const fark = H.kapanisFarki(kapanis(eksik, [sartli]), kapanis(eksik, [hedefOkul(3.5)]));
  assert.deepEqual(fark.tamamlanan, []);
  assert.deepEqual(fark.veri.map((f) => [f.dersVeriden, f.eksik]), [[true, false]]);
});

test("kapanış: listeye yeni giren program karşılaştırılmaz", () => {
  const pr = profil({ ortalama: 3.6 });
  const yeni = { ...hedefOkul(), kimlik: "yeni" };
  assert.equal(H.kapanisFarki(kapanis(pr, [hedefOkul()]), kapanis(pr, [hedefOkul(), yeni])).ayni, true);
});

test("kapanış: önce daha eski çeyrekle, yoksa kendi eski kaydıyla karşılaştırılır", () => {
  const k = { "Bahar 2027": { ...satirOrnegi, biten: 1 }, "Güz 2027": { ...satirOrnegi, biten: 2 } };
  assert.equal(H.oncekiKapanis(k, "Yaz 2027", YOL).ad, "Bahar 2027");
  assert.equal(H.oncekiKapanis(k, "Güz 2027", YOL).ad, "Bahar 2027");
  assert.equal(H.oncekiKapanis(k, "Bahar 2027", YOL).ad, "Bahar 2027");
  assert.equal(H.oncekiKapanis({}, "Bahar 2027", YOL), null);
});

test("kapanış: okul listesi yalnızca son iki kapanışta durur, sayılar hepsinde kalır", () => {
  let k = {};
  for (const ad of ["Bahar 2027", "Yaz 2027", "Güz 2027"]) k = H.kapanisEkle(k, ad, satirOrnegi, YOL);
  assert.deepEqual(Object.values(k).map((x) => Object.keys(x.okullar).length), [0, 1, 1]);
  assert.deepEqual(Object.values(k).map((x) => x.biten), [6, 6, 6]);
  assert.deepEqual(["Bahar 2027", "Yaz 2027", "Güz 2027"].map((ad) => H.sonrakiKapanis(k, ad, YOL)), ["Yaz 2027", "Güz 2027", null]);
});

// ------------------------------------------------------------------ yedek ve gelişim

const yedeklik = (ek = {}) => profil({ ortalama: 3.5, tamam: { "ENGL 1013": true }, yildiz: ["wfu-stats"],
  kapananlar: { "Bahar 2027": satirOrnegi }, ...ek });

test("yedek: dosyaya yazılan kayıt aynen geri gelir", () => {
  const kayit = H.yedekKaydi(yedeklik(), "2027-06-10");
  assert.deepEqual(H.yedekOku(H.tasiYaz(kayit), YOL), kayit);
  assert.equal(kayit.sonYedek.gun, "2027-06-10");
  assert.equal(H.yedekAdi("2027-06-10"), "master-portali-yedek-2027-06-10.txt");
});

test("yedek: boş, başka türden ve yarım dosyanın nedeni ayrı yazılır", () => {
  const metin = H.tasiYaz(yedeklik());
  for (const [bozuk, neden] of [["", /boş/], ["  \n", /boş/], ["merhaba", /yedeği değil/], ['{"ortalama":1}', /yedeği değil/],
    ["MP1:%%%", /bozuk/], [metin.slice(0, -6), /bozuk/]]) {
    assert.throws(() => H.yedekOku(bozuk, YOL), neden, bozuk);
  }
});

test("yedek: eski kayıtta sonYedek boş gelir, bozuğu atılır", () => {
  const eski = yedeklik();
  delete eski.sonYedek;
  assert.deepEqual(H.kayitOku(JSON.stringify(eski), YOL), { ...eski, sonYedek: null });
  const oku = (sonYedek) => H.kayitOku(JSON.stringify({ sonYedek }), YOL).sonYedek;
  for (const bozuk of ["x", 5, [], {}, { gun: "dün" }, { gun: 20270610 }, { gun: "2027-99-99" }]) assert.equal(oku(bozuk), null, JSON.stringify(bozuk));
  assert.deepEqual(oku({ gun: "2027-06-10", kapanislar: "x" }), { gun: "2027-06-10", kapanislar: [] });
  assert.deepEqual(oku({ gun: "2027-06-10", kapanislar: ["abc", 5, "<img>"] }), { gun: "2027-06-10", kapanislar: ["abc"] });
});

test("yedek: yalnızca yedekte olmayan kapanış yeni yedek ister", () => {
  assert.equal(H.yedekEski(profil()), false);
  assert.equal(H.yedekEski(yedeklik()), true);
  const alinan = H.yedekKaydi(yedeklik(), GUN_);
  assert.equal(H.yedekEski(alinan), false);
  const yaz = H.kapanisEkle(alinan.kapananlar, "Yaz 2027", satirOrnegi, YOL);
  assert.equal(H.yedekEski({ ...alinan, kapananlar: yaz }), true);                          // aynı gün kapatılsa da
  assert.equal(H.yedekEski({ ...alinan, kapananlar: {} }), false);                          // kapatmayı geri almak
  assert.equal(H.yedekEski({ ...alinan, kapananlar: { "Bahar 2027": { ...satirOrnegi, biten: 9 } } }), true);
});

test("yedek özeti: F alınan ders biten sayılmaz", () => {
  const p = yedeklik({ tamam: { "ENGL 1013": true, "MATH 2413": true }, notlar: { "MATH 2413": "F" } });
  assert.deepEqual(H.yedekOzeti(p), { ceyrek: 1, ders: 1, gun: null });
});

test("gelişim satırları: boş, tek ve aralıklı kapanış", () => {
  assert.deepEqual(H.gelisimSatirlari({}, YOL), []);
  assert.deepEqual(H.gelisimSatirlari({ "Yaz 2027": satirOrnegi }, YOL).map((s) => s.ad), ["Yaz 2027"]);
  const aralikli = H.gelisimSatirlari({ "Güz 2027": satirOrnegi, "Bahar 2027": satirOrnegi }, YOL);
  assert.deepEqual(aralikli.map((s) => [s.ad, s.kayit === null]), [["Bahar 2027", false], ["Yaz 2027", true], ["Güz 2027", false]]);
});

// ------------------------------------------------------------------ Bugün

const bugunde = (gun, pr = profil()) => H.bugunDurumu([], pr, GERCEK_YOL, gun);
const isAdlari = (gun, pr) => bugunde(gun, pr).isler.map((i) => i.anahtar);
const ornekKapanis = { gun: "2027-08-20", ortalama: null, biten: 0, staj: 0, beceri: 0, denk: 0, guvenli: 0, okullar: {} };
const OKUL_ONCESI = { "aleks-ilk": true, "aleks-calis": true, "uluslararasi-ofis": true, "danisman-gunu": true };

test("Bugün, okuldan önce: ilk üç yapılacak; bitince rota, rota dolunca iş yok", () => {
  assert.equal(bugunde("2026-12-28").durum, "okuldan-once");
  assert.deepEqual(isAdlari("2026-12-28"), ["is:aleks-ilk", "is:aleks-calis", "is:uluslararasi-ofis"]);
  assert.deepEqual(isAdlari("2026-12-28", profil({ adimlar: OKUL_ONCESI })), ["rota:Bahar 2027"]);
  const dolu = profil({ adimlar: OKUL_ONCESI, rota: { "Bahar 2027": ["MATH 2413", "ENGL 1013", "BUSN 1103"] } });
  assert.deepEqual(isAdlari("2026-12-28", dolu), []);
});

test("Bugün: ilk gün ve çeyrek ortası", () => {
  assert.deepEqual(isAdlari("2027-03-10"), ["is:ilk-ders", "is:yaz-kaydi", "is:guz-kaydi"]);
  assert.equal(isAdlari("2027-04-15", profil({ rota: { "Bahar 2027": ["ENGL 1013"] } }))[0], "dersler");
});

test("Bugün: bitmiş son çeyrek ilk iştir ve tek kapatma işi çıkar", () => {
  assert.equal(bugunde("2027-05-25").durum, "ara");
  assert.equal(isAdlari("2027-05-25")[0], "kapat:Bahar 2027");
  assert.deepEqual(isAdlari("2027-09-10").filter((a) => a.startsWith("kapat:")), ["kapat:Yaz 2027"]);
  assert.match(bugunde("2027-09-10").isler[0].neden, /Bahar 2027/);          // daha eski açık çeyreği de söyler
});

test("Bugün: sonrası kapatılan çeyrek iş olmaz, yedek gerekir", () => {
  const adlar = isAdlari("2027-09-10", profil({ kapananlar: { "Yaz 2027": ornekKapanis } }));
  assert.ok(!adlar.some((a) => a.startsWith("kapat:")));
  assert.ok(adlar.includes("yedek"));
});

test("Bugün: isteğe bağlı yaz, rotada ders yoksa kapatma istemez", () => {
  const kapananlar = { "Bahar 2028": ornekKapanis };
  assert.ok(!isAdlari("2028-08-20", profil({ kapananlar })).some((a) => a.startsWith("kapat:")));
  assert.equal(isAdlari("2028-08-20", profil({ kapananlar, rota: { "Yaz 2028": ["CIS 4493"] } }))[0], "kapat:Yaz 2028");
});

test("Bugün: mezuniyet ve takvim sonrası", () => {
  const mezun = bugunde("2031-04-01", profil({ adimlar: { mezuniyet: true } }));
  assert.equal(mezun.durum, "mezun");
  assert.ok(!mezun.isler.some((i) => /^(rota|ilerlet):/.test(i.anahtar)));
  const tamam = H.yedekKaydi(profil({ kapananlar: { "Bahar 2031": ornekKapanis } }), "2031-12-01");
  assert.equal(bugunde("2032-01-01", tamam).durum, "takvim-bitti");
  assert.deepEqual(isAdlari("2032-01-01", tamam), []);
});

test("Bugün: her tarihte en çok üç iş, aynı iş iki kez yok", () => {
  for (const gun of ["2026-11-01", "2026-12-28", "2027-03-10", "2027-08-20", "2028-07-01", "2029-07-01", "2030-09-15", "2031-04-01", "2033-01-01"]) {
    const adlar = isAdlari(gun);
    assert.ok(adlar.length <= 3, gun);
    assert.equal(new Set(adlar).size, adlar.length, gun);
  }
});

test("Bugün: günü geçen iş çıkmaz, yaklaşan öne geçer", () => {
  assert.equal(isAdlari("2027-03-01")[0], "is:danisman-gunu");
  assert.equal(isAdlari("2027-03-09")[0], "is:aleks-okul");
  for (const gun of ["2027-04-15", "2027-05-25", "2027-08-20"]) {
    assert.ok(!isAdlari(gun).some((a) => ["is:aleks-okul", "is:ilk-ders", "is:yaz-ders"].includes(a)), gun);
  }
});

test("Bugün: bir çeyreğin dersleri için iki ayrı iş çıkmaz", () => {
  const kapananlar = { "Yaz 2027": ornekKapanis };
  for (const gun of ["2027-09-08", "2027-09-09", "2027-09-10", "2027-10-10"]) {
    const adlar = isAdlari(gun, profil({ kapananlar, rota: { "Güz 2027": ["ENGL 1023"] } }));
    assert.ok(!(adlar.includes("dersler") && adlar.includes("rota:Güz 2027")), gun);
  }
});

test("Bugün: mezuniyet işaretlenince son çeyreği kapatmak ilk iş", () => {
  assert.equal(isAdlari("2031-02-25", profil({ adimlar: { mezuniyet: true } }))[0], "kapat:Kış 2030-31");
  assert.notEqual(isAdlari("2031-02-25")[0], "kapat:Kış 2030-31");
});

// ------------------------------------------------------------------ bilgi yazıları

test("okulun notu varsa giriş yolu aynı cümleyi yeniden yazmaz", () => {
  const p = program(sinifNotu(3.7), { ortalama: { en_az: null, not: "Okul en az ortalama şartı koymuyor", kaynak: null } });
  const sonuc = adim(p, profil(), "ortalama");
  assert.doesNotMatch(sonuc.ayrinti, /koymuyor|yazmıyor/);
  assert.match(sonuc.baslik, /şart değil/);
});

test("ALEKS işaretliyse ders gerekçesi ve uyarısı sonuca göre yazar", () => {
  const girildi = profil({ adimlar: { "aleks-okul": true } });
  assert.match(H.dersNedeni("MATH 2413", [], girildi, YOL), /ALEKS sonucun/);
  assert.match(H.dersNedeni("MATH 2413", [], profil(), YOL), /ALEKS'ten 76 ve üstü almana bağlı/);
  assert.match(R.dersUyarilari("MATH 1013", "Bahar 2027", profil(), YOL).join(" "), /Hedefin tutarsa/);
  assert.doesNotMatch(R.dersUyarilari("MATH 1013", "Bahar 2027", girildi, YOL).join(" "), /Hedefin tutarsa/);
});

// ------------------------------------------------------------------ sağlamlık

test("başvuru tarihi bilinmese de destek son tarihi adım olur", () => {
  const p = program({ liste: "garanti", destek: { etiket: "yazili", son_tarih: "2027-01-15" } });
  assert.match(adim(p, profil(), "destek:ornek-ms").zaman, /15 Ocak 2031/);
  assert.equal(adim(program({ destek: { etiket: "yazili", son_tarih: null } }), profil(), "destek:ornek-ms"), undefined);
});

test("okunamayan kayıt ayırt edilir; sağlam ve boş kayıt sayılmaz", () => {
  for (const bozuk of ["{", "[]", "7", "null", '{"a":']) assert.equal(H.kayitBozuk(bozuk, YOL), true, bozuk);
  for (const saglam of [null, undefined, "", "{}", JSON.stringify(H.bosProfil())]) {
    assert.equal(H.kayitBozuk(saglam, YOL), false, String(saglam));
  }
});

test("referans istemeyen okulda referans adımı ve sorusu yok", () => {
  const p = program({}, { referans: { sayi: 0, not: "Referans mektubu istenmiyor" } });
  assert.equal(adim(p, profil(), "referans:ornek-ms"), undefined);
  assert.doesNotMatch(JSON.stringify(H.girisYolu(p, profil(), YOL)), /referans mektubu/);
});
