/* ekranlar.js testleri: kredi, ücret, not, destek ve giriş yolu yazıları seni yanıltıyor mu?
   Çalıştırmak için portal klasöründe:  node --test testler/ekranlar.test.js   */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const H = require("../hesap.js");
const R = require("../rota.js");
const yol = require("../ayar/yol.json");

// ---------------------------------------------------------------- sahte sayfa
function oge(tag) {
  return {
    tag, attrs: {}, children: [], olaylar: {},
    get childNodes() { return this.children; },
    setAttribute(ad, deger) { this.attrs[ad] = String(deger); },
    addEventListener(ad, f) { this.olaylar[ad] = f; },
    append(...x) { this.children.push(...x); },
    replaceChildren(...x) { this.children = x; },
  };
}
globalThis.window = { Hesap: H, Rota: R };
globalThis.document = { createElement: oge, createElementNS: (ns, tag) => Object.assign(oge(tag), { namespaceURI: ns }) };
require("../ekranlar.js");
const Ekranlar = globalThis.window.Ekranlar;

const yazi = (n) => (typeof n === "object" ? n.children.map(yazi).join("") : String(n));
const bul = (n, kosul) => (typeof n !== "object" ? [] : [...(kosul(n) ? [n] : []), ...n.children.flatMap((c) => bul(c, kosul))]);
const sinifli = (n, ad) => bul(n, (x) => (x.attrs.class || "").split(" ").includes(ad));

// ---------------------------------------------------------------- örnek veri
const profil = (ek) => ({ ...H.bosProfil(), ...ek });

const program = ({ sartlar, ...ek } = {}) => ({
  kimlik: "deneme", okul: "Deneme Okulu", program: "Deneme Programı", sehir: "Örnek", ulke: "ABD", liste: "hedef",
  stem: true, kisi: null, engel: null, izin: ["ABD"], sinif: null, destek: null, bilgiler: {},
  sartlar: {
    kaynak: "https://ornek.edu", bakildi: "2026-12-27", dersler: [], ortalama: { en_az: null, not: null, kaynak: null },
    sinav: { durum: null, tur: null, en_az: null, not: null }, ingilizce: { toefl: null, ielts: null, muaf: true },
    referans: { sayi: null, not: null }, yazi: null, mulakat: null, is_deneyimi: null, staj: null,
    deneyim_onerilen: false, ozel: [], ...sartlar,
  },
  ...ek,
});

const uygulama = (p, programlar = [], genis = false) => ({
  profil: p, programlar, bugun: "2026-12-28", sonListe: "#okullar", genis: { matches: genis },
  portal: {
    yol, kurlar: null, guncellendi: "2026-12-27", stajlar: { liste: [], kapali: [], cpt: { kurallar: [], kaynaklar: [], bakildi: "2026-12-28" } },
    izin: { bakildi: "2026-12-27", belge_notlari: {}, ulkeler: { ABD: { ozet: "", kaynak: "https://ornek.edu", teklifler: [] } } },
  },
  gorunum: { acik: new Set(), acikDonemler: null, agirlikAcik: false, oneriAlani: "", deneme: {},
    hedef: { ulke: "", alan: "", ara: "", sira: "puan", ters: false }, garanti: { ulke: "", alan: "", ara: "" } },
  yildizlilar: () => [], ciz() {}, degistir() {}, isaretle() {}, yildizla() {},
});

const gerekenPaneli = (p) => sinifli(Ekranlar.yolHaritam(uygulama(p)), "rota-gerek")[0];

// ---------------------------------------------------------------- 1
test("1: biten, rotadaki ve ALEKS kredisi ayrı yazılır", () => {
  const metin = yazi(gerekenPaneli(profil({ tamam: { "BUSN 1103": true }, rota: { "Bahar 2027": ["ENGL 1013"] } })));
  assert.match(metin, /Bitirdiğin derslerden 3 kredin var/);
  assert.match(metin, /henüz bitirmediğin derslerden 3 kredi var/);
  assert.match(metin, /ALEKS kredisi, Hedeflerim'de seçtiğin sonuca/);
  assert.doesNotMatch(metin, /Şu an/);
});

test("1: ALEKS kredisi gelmiyorsa ALEKS cümlesi yazılmaz", () => {
  assert.doesNotMatch(yazi(gerekenPaneli(profil({ aleks: "0" }))), /ALEKS kredisi/);
});

test("1: boş ve bozuk kayıtla ekran çizilir", () => {
  for (const metin of [null, "{bozuk", "[]", '{"rota":5,"tamam":"x","aleks":7}']) {
    assert.ok(gerekenPaneli(H.kayitOku(metin, yol)));
  }
});

// ---------------------------------------------------------------- 2
test("2: biten ama rotada olmayan ders 'rotanda' sayılmaz", () => {
  const panel = gerekenPaneli(profil({ tamam: { "BUSN 1103": true } }));
  const ozet = bul(panel, (x) => x.tag === "summary").map(yazi).find((m) => m.startsWith("Bölüm dersleri"));
  assert.match(ozet, /dersten 1'i tamam/);
  assert.doesNotMatch(ozet, /rotanda/);
});

// ---------------------------------------------------------------- 3
test("3: hedef kartında ve tabloda ücret 'bilinmiyor'", () => {
  const kartli = yazi(Ekranlar.okullar(uygulama(profil(), [program()]), "hedef"));
  assert.match(kartli, /ücret bilinmiyor/);
  assert.doesNotMatch(kartli, /ücret yok/);
  const tablolu = Ekranlar.okullar(uygulama(profil(), [program()], true), "hedef");
  assert.ok(bul(tablolu, (x) => x.tag === "td").some((td) => yazi(td) === "bilinmiyor"));
});

const destekli = (bilgiler = {}) => program({ liste: "garanti", bilgiler,
  destek: { etiket: "sinirli", kapsam: "Örnek destek", saat: null, uluslararasi: "sor", son_tarih: null, kaynak: "https://destek.ornek.edu" } });
const destekKutusu = (p) => sinifli(Ekranlar.ayrinti(uygulama(profil(), [p]), p.kimlik), "destek")[0];

test("3: destek kutusunda bilinmeyen ücret 'bilinmiyor', kaynak ve tarih uydurulmaz", () => {
  const metin = yazi(destekKutusu(destekli()));
  assert.match(metin, /Destekle okul ücretibilinmiyor/);
  assert.doesNotMatch(metin, /Ücretin kaynağı/);
  assert.strictEqual(metin.match(/Son kontrol/g).length, 1);      // yalnızca desteğin kendi kaynağı
});

// ---------------------------------------------------------------- 4
test("4: en az not yoksa sınıfın notu şart gibi yazılmaz", () => {
  for (const [tur, ad] of [["ortanca", "ortancası"], ["ortalama", "ortalaması"]]) {
    const p = program({ sinif: { ortalama: 3.9, tur } });
    const adim = H.girisYolu(p, profil(), yol).find((a) => a.id === "ortalama");
    assert.ok(adim.baslik.includes(ad));
    assert.match(adim.baslik, /şart değil/);
    assert.doesNotMatch(adim.baslik, /ve üstü/);
    assert.match(adim.ayrinti, /şart değil/);
    assert.strictEqual(adim.zorunlu, null);
  }
});

test("4: okulun en az notu ile sınıfın notu karışmaz", () => {
  const baslik = (en_az, ortalama) => H.girisYolu(program({ sartlar: { ortalama: { en_az, not: null, kaynak: null } }, sinif: { ortalama, tur: "ortalama" } }), profil(), yol)
    .find((a) => a.id === "ortalama").baslik;
  assert.strictEqual(baslik(3, 3.6), "Not ortalaman: en az 3,0, sınıfınki 3,6");
  assert.strictEqual(baslik(3, null), "Not ortalaman: 3,0 ve üstü");
});

// ---------------------------------------------------------------- 5
test("5: ücretin kendi kaynağı, tarihi ve uyarısı görünür", () => {
  for (const [durum, uyari] of [["kontrol", "kontrol et"], ["eski", "eski"]]) {
    const kutu = destekKutusu(destekli({ cepten: { deger: "0 USD", yil: "2026-27", kaynak: "https://ucret.ornek.edu",
      bakildi: "2026-11-05", durum, neden: "Sayfa açılmadı" } }));
    assert.ok(sinifli(kutu, "hap").some((h) => yazi(h) === uyari));
    assert.match(yazi(kutu), /Ücretin kaynağı: ucret\.ornek\.edu/);
    assert.match(yazi(kutu), /Son kontrol: 5 Kasım 2026/);
  }
});

// ---------------------------------------------------------------- 6
const sinavli = program({ sartlar: { sinav: { durum: "zorunlu", tur: "GRE", en_az: 160, not: null } } });
const stajli = program({ sartlar: { staj: 1, is_deneyimi: "Staj tercih ediliyor" } });

test("6: GRE ya da stajdan tamam olan adım tıklanamaz ve nedeni yazar", () => {
  for (const [p, ek, id, neden] of [
    [sinavli, { gre: 165 }, "sinav", /GRE notundan \(165\)/],
    [stajli, { stajlar: [{ alan: "veri", ay: 3, ad: "" }] }, `deneyim:${stajli.kimlik}`, /staj sayısından \(1\)/],
  ]) {
    const ekran = Ekranlar.ayrinti(uygulama(profil(ek), [p]), p.kimlik);
    const [durak] = bul(ekran, (x) => x.attrs["data-anahtar"] === `adim:${id}`);
    assert.strictEqual(durak.tag, "span");
    assert.strictEqual(durak.olaylar.change, undefined);
    assert.match(yazi(ekran), neden);
  }
});

test("6: GRE girilmemişse adım eskisi gibi işaretlenir; eski 'tamam' kaydı açılır", () => {
  for (const p of [profil(), profil({ adimlar: { sinav: true } })]) {
    const ekran = Ekranlar.ayrinti(uygulama(p, [sinavli]), sinavli.kimlik);
    const [durak] = bul(ekran, (x) => x.attrs["data-anahtar"] === "adim:sinav");
    assert.strictEqual(durak.tag, "input");
  }
});

// ---------------------------------------------------------------- 7
const listede = (p, kod) => R.secilebilirler(p, yol).find((g) => g.dersler.some((d) => d.kod === kod))?.ad;

test("7: biten ama rotada olmayan ders listede çıkar, eklenince işareti ve notu kalır", () => {
  const once = profil({ tamam: { "ENGL 1013": true }, notlar: { "ENGL 1013": "A" } });
  assert.strictEqual(listede(once, "ENGL 1013"), "Bitirdiklerin");
  const sonra = R.rotayaKoy(once, "ENGL 1013", "Bahar 2027", yol);
  assert.deepStrictEqual(sonra.rota["Bahar 2027"], ["ENGL 1013"]);
  assert.strictEqual(sonra.tamam["ENGL 1013"], true);
  assert.strictEqual(sonra.notlar["ENGL 1013"], "A");
  assert.strictEqual(listede(sonra, "ENGL 1013"), undefined);
});

test("7: biten 'listede olmayan ders' de eklenebilir, boş satır yine sunulur", () => {
  const p = profil({ tamam: { EK1: true } });
  assert.strictEqual(listede(p, "EK1"), "Bitirdiklerin");
  assert.ok(listede(p, "EK2"));
});

// ---------------------------------------------------------------- beceriler
const beceri = (ad, ek = {}) => ({ ad, seviye: "orta", kanit: "yok", not: "", ...ek });
const beceriPaneli = (u) => bul(Ekranlar.profilim(u), (x) => x.tag === "section" && x.children.some((c) => c.tag === "h2" && yazi(c) === "Becerilerim"))[0];
const adli = (n, ad) => bul(n, (x) => x.attrs["data-anahtar"] === ad)[0];
const degisen = (beceriler) => {
  const u = uygulama(profil({ beceriler }));
  u.degistir = (yeni) => { u.profil = { ...u.profil, ...yeni }; };
  u.bildir = (_, geriAl) => { u.geriAl = geriAl; };
  return u;
};

test("beceri paneli Stajlarım'ın hemen altında, ders kuralı yazılı", () => {
  const u = uygulama(profil());
  const basliklar = bul(Ekranlar.profilim(u), (x) => x.tag === "h2").map(yazi);
  assert.strictEqual(basliklar.indexOf("Becerilerim"), basliklar.indexOf("Stajlarım") + 1);
  assert.match(yazi(beceriPaneli(u)), /dersin yerine sayılmaz/);
});

test("beceri silinir ve geri alınır", () => {
  const u = degisen([beceri("Excel"), beceri("SQL")]);
  const sil = adli(beceriPaneli(u), "beceri-sil:excel");
  sil.olaylar.click({ currentTarget: sil });
  assert.deepStrictEqual(u.profil.beceriler.map((b) => b.ad), ["SQL"]);
  u.geriAl();
  assert.deepStrictEqual(u.profil.beceriler.map((b) => b.ad), ["Excel", "SQL"]);
});

test("düzenlerken başka becerinin adı yazılırsa kaydedilmez ve nedeni söylenir", () => {
  const u = degisen([beceri("Excel"), beceri("SQL")]);
  u.gorunum.beceriDuzenle = "sql";
  const panel = beceriPaneli(u);
  for (const [alan, deger] of [["secim", "diger"], ["kendi", "EXCEL"], ["seviye", "orta"], ["kanit", "yok"], ["not", ""]]) {
    adli(panel, `beceri-${alan}:sql`).value = deger;      // sahte sayfada değer elle konur
  }
  const kaydet = adli(panel, "beceri-kaydet:sql");
  kaydet.olaylar.click({ currentTarget: kaydet });
  assert.deepStrictEqual(u.profil.beceriler.map((b) => b.ad), ["Excel", "SQL"]);
  assert.ok(bul(panel, (x) => x.attrs.role === "alert").some((x) => /zaten/.test(x.textContent || "")));
});

test("30 beceride ekleme formu kalkar", () => {
  const panel = beceriPaneli(uygulama(profil({ beceriler: Array.from({ length: 30 }, (_, i) => beceri(`Beceri ${i}`)) })));
  assert.strictEqual(adli(panel, "beceri-kaydet:+"), undefined);
  assert.match(yazi(panel), /30 beceriye ulaştın/);
});

// ---------------------------------------------------------------- çeyrek kapatma
const kapatan = (ek = {}, programlar = [program()]) => {
  const u = uygulama(profil(ek), programlar);
  u.bugun = "2027-06-10";      // Bahar 2027 ve Yaz 2027 başlamış
  u.degistir = (yeni) => { u.profil = { ...u.profil, ...yeni }; };
  u.bildir = (_, geriAl) => { u.geriAl = geriAl; };
  return u;
};
const dugmeBul = (n, ad) => bul(n, (x) => x.attrs["data-anahtar"] === ad)[0];
const ekran = (u, ad = "Bahar 2027") => Ekranlar.ceyrekKapat(u, ad);
const bas = (u, anahtar, ad) => dugmeBul(ekran(u, ad), anahtar).olaylar.click({});

test("kapatma düğmesi yalnızca başlamış ders çeyreğinde", () => {
  const dugmeler = (bugun) => {
    const u = uygulama(profil());
    u.bugun = bugun;
    return bul(Ekranlar.yolHaritam(u), (x) => (x.attrs["data-anahtar"] || "").startsWith("kapat:")).map((x) => x.attrs.href);
  };
  assert.deepStrictEqual(dugmeler("2026-12-28"), []);
  assert.deepStrictEqual(dugmeler("2027-03-09"), ["#ceyrek/Bahar%202027"]);
});

test("bilinmeyen ya da başlamamış çeyrek adresi ekranı bozmaz", () => {
  for (const ad of ["", "yok", "__proto__", "Okuldan önce", "Güz 2031"]) {
    assert.match(yazi(ekran(kapatan(), ad)), /Böyle bir çeyrek yok/, ad);
  }
  assert.match(yazi(ekran(kapatan(), "Güz 2029")), /daha başlamadı/);
});

test("rotası boş çeyrek kapatılır", () => {
  const u = kapatan();
  assert.match(yazi(ekran(u)), /rotasında ders yok/);
  bas(u, "ceyrek-kapat");
  assert.strictEqual(u.profil.kapananlar["Bahar 2027"].biten, 0);
});

test("notu eksik ders 'sonucu bekleniyor', çeyrek yine kapanır, not sonradan girilir", () => {
  const u = kapatan({ rota: { "Bahar 2027": ["ENGL 1013"] } });
  assert.match(yazi(ekran(u)), /sonucu bekleniyor/);
  bas(u, "ceyrek-kapat");
  assert.strictEqual(u.profil.kapananlar["Bahar 2027"].biten, 0);
  const sec = (harf) => dugmeBul(ekran(u), "kapanis-harf:ENGL 1013").olaylar.change({ target: { value: harf } });
  sec("F");
  assert.strictEqual(R.dersBitti(u.profil, "ENGL 1013"), false);
  assert.match(yazi(ekran(u)), /bitmiş sayılmıyor/);
  sec("B");
  assert.strictEqual(R.dersBitti(u.profil, "ENGL 1013"), true);
  assert.strictEqual(u.profil.kapananlar["Bahar 2027"].biten, 0);      // saklanan sayı kendiliğinden değişmez
  bas(u, "ceyrek-kapat");
  assert.strictEqual(u.profil.kapananlar["Bahar 2027"].biten, 3);
  sec("");
  assert.ok(!("ENGL 1013" in u.profil.tamam) && !("ENGL 1013" in u.profil.notlar));
});

test("aynı çeyrek iki kez kapanınca tek kayıt kalır, öbürü değişmez, 'hiçbir şey değişmedi' yazar", () => {
  const u = kapatan();
  bas(u, "ceyrek-kapat");
  bas(u, "ceyrek-kapat");
  assert.match(yazi(ekran(u)), /bir önceki kapatışınla/);
  assert.match(yazi(ekran(u)), /Hiçbir şey değişmedi/);
  const bahar = u.profil.kapananlar["Bahar 2027"];
  bas(u, "ceyrek-kapat", "Yaz 2027");
  bas(u, "ceyrek-kapat", "Yaz 2027");
  assert.deepStrictEqual(Object.keys(u.profil.kapananlar), ["Bahar 2027", "Yaz 2027"]);
  assert.strictEqual(u.profil.kapananlar["Bahar 2027"], bahar);
});

test("kapatma geri alınır: hem alttaki bildirimden hem düğmeden", () => {
  const u = kapatan();
  bas(u, "ceyrek-kapat");
  u.geriAl();
  assert.deepStrictEqual(u.profil.kapananlar, {});
  assert.doesNotMatch(yazi(ekran(u)), /Ne değişti/);
  bas(u, "ceyrek-kapat");
  bas(u, "ceyrek-kapat", "Yaz 2027");
  bas(u, "ceyrek-geri-al", "Yaz 2027");
  assert.deepStrictEqual(Object.keys(u.profil.kapananlar), ["Bahar 2027"]);
});

test("ilk kapanış ekranın açılışıyla, sonraki kapanış önceki çeyrekle karşılaştırılır", () => {
  const u = kapatan();
  ekran(u);                                         // açılış anı
  u.degistir({ ortalama: 3.5 });
  bas(u, "ceyrek-kapat");
  assert.match(yazi(ekran(u)), /ilk açtığın andaki/);
  assert.match(yazi(ekran(u)), /girilmedi → 3,5/);
  u.degistir({ ortalama: 3.6 });
  bas(u, "ceyrek-kapat", "Yaz 2027");
  assert.match(yazi(ekran(u, "Yaz 2027")), /Bahar 2027 kapanışınla/);
  assert.match(yazi(ekran(u, "Yaz 2027")), /3,5 → 3,6/);
});

test("sonraki çeyrek kapandıysa eskisi yeniden kapatılamaz, geç not yine girilir", () => {
  const u = kapatan({ rota: { "Bahar 2027": ["ENGL 1013"] } });
  bas(u, "ceyrek-kapat", "Yaz 2027");
  for (const kapali of [false, true]) {              // Bahar hiç kapanmamışken de, kapanmışken de
    if (kapali) u.profil.kapananlar["Bahar 2027"] = u.profil.kapananlar["Yaz 2027"];
    assert.strictEqual(dugmeBul(ekran(u), "ceyrek-kapat"), undefined);
    assert.strictEqual(dugmeBul(ekran(u), "ceyrek-geri-al"), undefined);
    assert.match(yazi(ekran(u)), /Sonra Yaz 2027 çeyreğini kapattın/);
  }
  dugmeBul(ekran(u), "kapanis-harf:ENGL 1013").olaylar.change({ target: { value: "A" } });
  assert.strictEqual(R.dersBitti(u.profil, "ENGL 1013"), true);
  assert.match(yazi(Ekranlar.yolHaritam(u)), /Geç gelen notu gir/);
});

test("okulun bilgisi de değiştiyse özet nedeni ayıramadığını söyler", () => {
  const u = kapatan({ ortalama: 3.6 });
  bas(u, "ceyrek-kapat");
  const [p] = u.programlar;
  u.profil.kapananlar["Bahar 2027"].okullar[p.kimlik] = "z0 baska baska";
  bas(u, "ceyrek-kapat");
  const metin = yazi(ekran(u));
  assert.match(metin, /ayıramadım/);
  assert.match(metin, /Okulun bilgisi de değişti/);
  assert.doesNotMatch(metin, /Hiçbir şey değişmedi/);
});

// ---------------------------------------------------------------- yedek

/** İndirme düğmesine basar; tarayıcının indirme parçaları sahtesiyle değiştirilir. */
function indir(agac) {
  const asil = { sure: globalThis.setTimeout, ac: URL.createObjectURL, kapat: URL.revokeObjectURL };
  const sonuc = {};
  globalThis.setTimeout = (f) => f();
  URL.createObjectURL = (blob) => { sonuc.blob = blob; return "blob:deneme"; };
  URL.revokeObjectURL = () => {};
  document.body = { append: (bag) => { sonuc.bag = bag; bag.click = () => {}; bag.remove = () => {}; } };
  try {
    dugmeBul(agac, "yedek-indir").olaylar.click({});
  } finally {
    Object.assign(globalThis, { setTimeout: asil.sure });
    Object.assign(URL, { createObjectURL: asil.ac, revokeObjectURL: asil.kapat });
  }
  return sonuc;
}

const dosyaSec = (u, metin, boyut = metin.length) => {
  const girdi = dugmeBul(Ekranlar.profilim(u), "yedek-dosya");
  girdi.files = [{ size: boyut, text: () => Promise.resolve(metin) }];
  return girdi.olaylar.change();
};

test("yedek indirilir: adında yalnızca portal ve tarih, içi taşıma metni", async () => {
  const u = kapatan({ ortalama: 3.5 });
  const { blob, bag } = indir(Ekranlar.profilim(u));
  assert.strictEqual(bag.attrs.download, "master-portali-yedek-2027-06-10.txt");
  assert.deepStrictEqual(H.tasiOku(await blob.text(), yol), u.profil);
  const metin = yazi(Ekranlar.profilim(u));
  assert.match(metin, /10 Haziran 2027 günü indirdin/);
  assert.doesNotMatch(metin, /güvende/);
});

test("geri yükleme onaydan önce kayda dokunmaz, sonra geri alınır", async () => {
  const u = kapatan({ ortalama: 2.5 });
  const once = u.profil;
  const dosyadaki = H.yedekKaydi(profil({ tamam: { "ENGL 1013": true } }), "2027-06-01");
  await dosyaSec(u, H.tasiYaz(dosyadaki));
  assert.strictEqual(u.profil, once);
  const metin = yazi(Ekranlar.profilim(u));
  assert.match(metin, /0 kapanan çeyrek, 1 biten ders/);
  assert.match(metin, /1 Haziran 2027/);
  assert.match(metin, /üzerine/);
  dugmeBul(Ekranlar.profilim(u), "yedek-yukle").olaylar.click({});
  assert.deepStrictEqual(u.profil, dosyadaki);
  indir(Ekranlar.profilim(u));                       // indirmek geri alma düğmesini kaldırmaz
  dugmeBul(Ekranlar.profilim(u), "yedek-geri").olaylar.click({});
  assert.deepStrictEqual(u.profil, once);
});

test("bozuk, boş, büyük ve başka türden dosya kayda dokunmaz, nedeni yazar", async () => {
  const u = kapatan({ ortalama: 2.5 });
  const once = u.profil;
  for (const [metin, boyut, neden] of [["", 0, /Dosya boş/], ["resim", 5, /yedeği değil/], ["MP1:%%%", 7, /bozuk/],
    ["x", H.YEDEK_SINIRI + 1, /çok büyük/]]) {
    await dosyaSec(u, metin, boyut);
    const agac = Ekranlar.profilim(u);
    assert.match(yazi(agac), neden);
    assert.strictEqual(dugmeBul(agac, "yedek-yukle"), undefined);
    assert.strictEqual(u.profil, once);
  }
});

test("kapatınca yedek önerilir, zorunlu değil; indirince öneri kalkar", () => {
  const u = kapatan();
  bas(u, "ceyrek-kapat");
  assert.match(yazi(ekran(u)), /Zorunlu değil/);
  assert.match(yazi(ekran(u)), /Bir yedek indirmeni öneririm/);
  indir(ekran(u));
  assert.doesNotMatch(yazi(ekran(u)), /indirmeni öneririm/);
  assert.match(yazi(ekran(u)), /Ne değişti/);
});

// ---------------------------------------------------------------- Gelişimim
const kapanisSatiri = (ek = {}) => ({ gun: "2027-06-01", ortalama: 3, biten: 6, staj: 0, beceri: 1, denk: 2, guvenli: 3, okullar: {}, ...ek });
const gelisim = (kapananlar, ek = {}) => Ekranlar.gelisimim(uygulama(profil({ kapananlar, ...ek })));
const cizimSatirlari = (agac) => bul(sinifli(agac, "gidis")[0], (x) => x.tag === "li");

test("Gelişimim boşken ilk kapanış tarihini takvimden yazar", () => {
  const agac = gelisim({});
  assert.match(yazi(agac), /9 Mart 2027/);
  assert.strictEqual(sinifli(agac, "gidis").length, 0);
});

test("Gelişimim: aradaki çeyrek 'kapatılmadı', boş ortalama çizilmez", () => {
  const agac = gelisim({ "Bahar 2027": kapanisSatiri({ ortalama: null }), "Güz 2027": kapanisSatiri() });
  const satirlar = cizimSatirlari(agac);
  assert.deepStrictEqual(satirlar.map(yazi), ["Bahar 2027girilmedi", "Yaz 2027kapatılmadı", "Güz 20273,0"]);
  assert.deepStrictEqual(satirlar.map((li) => bul(li, (x) => x.tag === "rect").length), [0, 0, 1]);
  assert.strictEqual(bul(agac, (x) => x.tag === "table").length, 1);
});

test("Gelişimim tek kayıtta çizilir ve yalnızca kapananları okur", () => {
  const kapananlar = { "Bahar 2027": kapanisSatiri() };
  const agac = gelisim(kapananlar);
  assert.strictEqual(cizimSatirlari(agac).length, 1);
  assert.strictEqual(yazi(gelisim(kapananlar, { ortalama: 2, tamam: { "ENGL 1013": true }, beceriler: [] })), yazi(agac));
  assert.doesNotMatch(yazi(agac), /başarı|kabul/i);
});

// ---------------------------------------------------------------- Bugün
test("Bugün: okuldan önce sıradaki çeyrek, Değişenler ve Gelişimim bağlantısı", () => {
  const agac = Ekranlar.bugun(uygulama(profil()));
  assert.match(yazi(agac), /Okul henüz başlamadı/);
  assert.match(yazi(agac), /9 Mart 2027/);
  const adresler = bul(agac, (x) => x.tag === "a").map((x) => x.attrs.href);
  assert.ok(adresler.includes("#degisenler") && adresler.includes("#gelisimim"));
  assert.ok(bul(agac, (x) => x.tag === "a").every((x) => x.attrs["data-anahtar"]));
});

test("Bugün: kesin tarihi olmayan çeyrek 'yaklaşık' yazar", () => {
  const u = uygulama(profil());
  u.bugun = "2030-09-15";
  assert.match(yazi(Ekranlar.bugun(u)), /yaklaşık Eylül 2030/);
});

// ---------------------------------------------------------------- bilgi yazıları
const yeniBilgi = (deger, durum = "tamam") => ({ deger, yil: "2027", kaynak: "https://ornek.edu", bakildi: "2026-12-27", durum, neden: "Sayfa açılmadı" });
const yeniAyrinti = (p, u = uygulama(profil(), [p])) => Ekranlar.ayrinti(u, p.kimlik);

test("Sayılar: bilinmeyen ücret, işe girme ve maaşın adı doğru", () => {
  const metin = yazi(yeniAyrinti(program()));
  assert.match(metin, /Okul ücretibilinmiyor/);
  assert.match(metin, /İşe girmeaçıklanmamış/);
  assert.match(metin, /Maaşaçıklanmamış/);
});

test("ALEKS: sınav işaretlenince hedef, sonuç olarak yazılır", () => {
  const once = yazi(Ekranlar.yolHaritam(uygulama(profil())));
  assert.match(once, /ALEKS hedefin/);
  assert.match(once, /o sonucu alırsan/);
  const sonra = yazi(Ekranlar.yolHaritam(uygulama(profil({ adimlar: { "aleks-okul": true } }))));
  assert.match(sonra, /ALEKS sonucundan \(76 ve üstü\) 3 kredi daha geliyor/);
  assert.doesNotMatch(sonra, /o sonucu alırsan|ALEKS hedefi/);
});

test("en az not şartı olmadığı cümlesi okul ayrıntısında bir kez", () => {
  const p = program({
    sinif: { kaynaklar: ["https://ornek.edu"], yil: "2026", bakildi: "2026-12-27", ortalama: 3.7, tur: "ortalama" },
    sartlar: { ortalama: { en_az: null, not: "Okul en az ortalama şartı koymuyor", kaynak: null } },
  });
  assert.strictEqual(yazi(yeniAyrinti(p)).match(/en az (not yazmıyor|ortalama şartı koymuyor)/g).length, 1);
});

test("kontrol ve eski değer kartta, tabloda ve öneride işaretli; geçmiş tarih senin yılınla", () => {
  const p = program({ siralama: "QS finans", bilgiler: { prestij: yeniBilgi("30"), ucret: yeniBilgi("50000 USD", "kontrol"),
    ise_girme: yeniBilgi("92 / 6 ay", "eski"), son_tarih: yeniBilgi("2026-12-01") } });
  for (const genis of [false, true]) {
    const agac = Ekranlar.okullar(uygulama(profil(), [p], genis), "hedef");
    assert.strictEqual(sinifli(agac, "isaret").length, 2);
    assert.match(yazi(agac), /finans/);
    assert.match(yazi(agac), /6 ay içinde/);
    assert.match(yazi(agac), /1 Aralık 2030/);
    assert.match(yazi(agac), /tahmin/);
    assert.match(yazi(agac), /Yıl ve kaynak için programa dokun/);
    assert.doesNotMatch(yazi(agac), /geçti/);
  }
  assert.strictEqual(sinifli(Ekranlar.profilim(uygulama(profil(), [p])), "isaret").length, 1);      // öneri kartında ücret
});

test("telefonda sıralama kutusu seçili sıralamayı doğru gösterir", () => {
  for (const sira of ["son_tarih", "okul"]) {
    const u = uygulama(profil(), [program()]);
    u.gorunum.hedef.sira = sira;
    const kutu = dugmeBul(Ekranlar.okullar(u, "hedef"), "hedef:sira");
    assert.deepStrictEqual(kutu.children.filter((o) => "selected" in o.attrs).map((o) => o.attrs.value), [sira]);
  }
});

test("ülke ve çalışma izni ağırlığı dört sabit puanı yazar", () => {
  const u = uygulama(profil(), [program()]);
  u.gorunum.agirlikAcik = true;
  const metin = yazi(Ekranlar.okullar(u, "hedef"));
  assert.match(metin, /Ülke ve çalışma izni/);
  assert.match(metin, /100.*70.*60.*30/);
});

test("kur tarihi, kur kaynağı ve maaş verisinin okunduğu gün görünür", () => {
  const p = program({ bilgiler: { ucret: yeniBilgi("20000 EUR") }, abd_maasi: { deger: 80000, alan: "5213", okul: 1 } });
  const u = uygulama(profil(), [p]);
  Object.assign(u.portal, { kurlar: { tarih: "2026-12-24", EUR: 1, USD: 1.07 }, kur_kaynagi: "https://www.ecb.europa.eu/kur",
    okundu: { abd_maaslari: "2026-12-20" } });
  const metin = yazi(yeniAyrinti(p, u));
  assert.match(metin, /24 Aralık 2026 tarihli kurla/);
  assert.match(metin, /ecb\.europa\.eu/);
  assert.match(metin, /Verinin okunduğu gün: 20 Aralık 2026/);
});

test("Değişenler: eski değer ve boş kontrol listesi doğru anlatılır", () => {
  const u = uygulama(profil(), [program({ bilgiler: { ucret: yeniBilgi("50000 USD", "eski") } })]);
  Object.assign(u.portal, { degisenler: [], abd_kurallari: [] });
  const metin = yazi(Ekranlar.degisenler(u));
  assert.match(metin, /13 aydır yenilenmemiş/);
  assert.match(metin, /Kontrol bekleyen bilgi yok/);
  assert.doesNotMatch(metin, /bütün bilgiler yerindeydi|Elle girilmiş/);
});

// ---------------------------------------------------------------- form ve sağlamlık
const canliUygulama = (ek = {}) => {
  const u = uygulama(profil(ek));
  u.degistir = (yeni) => { u.profil = { ...u.profil, ...yeni }; };
  u.bildir = (_, geriAl) => { u.geriAl = geriAl; };
  return u;
};
const metinGetir = (u, metin) => {
  const agac = Ekranlar.profilim(u);
  dugmeBul(agac, "tasi-metin").value = metin;
  dugmeBul(agac, "tasi-getir").olaylar.click({});
  return Ekranlar.profilim(u);
};

test("Getir onay ister; onaydan sonra geri alma sayfada durur", () => {
  const u = canliUygulama({ ortalama: 2.5 });
  const once = u.profil;
  const gelen = profil({ tamam: { "ENGL 1013": true } });
  const agac = metinGetir(u, H.tasiYaz(gelen));
  assert.strictEqual(u.profil, once);
  assert.match(yazi(agac), /Metinde ne var/);
  assert.match(yazi(agac), /0 kapanan çeyrek, 1 biten ders/);
  dugmeBul(agac, "tasi-yukle").olaylar.click({});
  assert.deepStrictEqual(u.profil, gelen);
  dugmeBul(Ekranlar.profilim(u), "tasi-geri").olaylar.click({});
  assert.deepStrictEqual(u.profil, once);
});

test("Getir: Vazgeç ve bozuk metin kayda dokunmaz", () => {
  const u = canliUygulama({ ortalama: 2.5 });
  const once = u.profil;
  dugmeBul(metinGetir(u, H.tasiYaz(profil())), "tasi-vazgec").olaylar.click({});
  assert.strictEqual(dugmeBul(Ekranlar.profilim(u), "tasi-yukle"), undefined);
  assert.strictEqual(dugmeBul(metinGetir(u, "merhaba"), "tasi-yukle"), undefined);
  assert.strictEqual(u.profil, once);
});

test("hedef ortalama Temizle ile girilmemişe döner", () => {
  const u = canliUygulama({ hedef: 3.6 });
  dugmeBul(Ekranlar.profilim(u), "hedef-temizle").olaylar.click({});
  assert.strictEqual(u.profil.hedef, null);
  assert.strictEqual(dugmeBul(Ekranlar.profilim(u), "hedef-temizle"), undefined);
});

test("Şöyle olursa: sınırın altındaki not ve GRE için kaydırıcı aşağı iner", () => {
  const agac = Ekranlar.soyleOlursa(uygulama(profil({ ortalama: 2.1, gre: 138 })));
  assert.strictEqual(dugmeBul(agac, "dene:gre").attrs.min, "138");
  assert.ok(Number(dugmeBul(agac, "dene:ortalama").attrs.min) <= 2.1);
  assert.strictEqual(dugmeBul(Ekranlar.soyleOlursa(uygulama(profil())), "dene:gre").attrs.min, "145");
});

test("Yol haritam: GRE'den tamam olan iş işaretlenemez ve nedeni yazar", () => {
  const u = uygulama(profil({ gre: 160 }));
  u.gorunum.acikDonemler = new Set(["Bahar 2030", "Yaz 2030"]);
  const agac = Ekranlar.yolHaritam(u);
  for (const id of ["sinav-calis", "sinav"]) {
    const kutu = dugmeBul(agac, `is:${id}`);
    assert.ok("checked" in kutu.attrs && "disabled" in kutu.attrs, id);
  }
  assert.match(yazi(agac), /GRE notundan \(160\)/);
});

test("bütün ağırlıklar 0 ise 'puan yok' yerine nedeni yazar", () => {
  const sayi = (deger) => ({ deger, yil: "2027", kaynak: "https://ornek.edu", bakildi: "2026-12-27", durum: "tamam" });
  const p = program({ bilgiler: { prestij: sayi("30"), ucret: sayi("50000 USD") } });
  const agac = Ekranlar.okullar(uygulama(profil({ agirlik: { ise_girme: 0, prestij: 0, uygunluk: 0, ucret: 0 } }), [p]), "hedef");
  assert.match(yazi(agac), /ağırlıklar 0/);
  assert.match(yazi(agac), /Bütün ağırlıklar 0 olduğu için/);
  assert.doesNotMatch(yazi(agac), /puan yok/);
});

test("Bugün'den gelindiyse geri bağlantısı Bugün'e döner", () => {
  const adres = (agac, anahtar) => dugmeBul(agac, anahtar).attrs.href;
  const u = kapatan();
  assert.strictEqual(adres(Ekranlar.gelisimim(u), "gelisim-geri"), "#profilim");
  assert.strictEqual(adres(ekran(u), "kapanis-geri"), "#yol");
  u.gorunum.donus = { "gelisimim/": true, "ceyrek/Bahar 2027": true };
  assert.strictEqual(adres(Ekranlar.gelisimim(u), "gelisim-geri"), "#bugun");
  assert.strictEqual(adres(ekran(u), "kapanis-geri"), "#bugun");
});

test("başvuru turu tahminin yanında, bilinmeyen tarih 'bilinmiyor'; ALEKS'te sayılan sonuç işin altında yazar", () => {
  const p = program({ bilgiler: { son_tarih: { ...yeniBilgi("2027-01-13"), yil: "2027 girişi, 2. tur" } } });
  for (const genis of [false, true]) {
    assert.match(yazi(Ekranlar.okullar(uygulama(profil(), [p], genis), "hedef")), /13 Ocak 2031.*tahmin, 2\. tur/);
    assert.match(yazi(Ekranlar.okullar(uygulama(profil(), [program()], genis), "hedef")), /bilinmiyor/);
  }
  const u = uygulama(profil({ adimlar: { "aleks-okul": true } }));
  u.gorunum.acikDonemler = new Set(["Bahar 2027"]);
  assert.match(yazi(Ekranlar.yolHaritam(u)), /Sayılan sonuç: 76 ve üstü/);
});

test("Diğer listesi: puan ve sıra yazmadan çizilir, ücrete göre sıralanır", () => {
  const p = program({ liste: "diger", sehir: "Raleigh, Kuzey Karolina", bilgiler: { ucret: yeniBilgi("50000 USD") } });
  delete p.destek;
  for (const genis of [false, true]) {
    const u = uygulama(profil(), [p], genis);
    u.gorunum.diger = { ulke: "", alan: "", ara: "", sira: "okul", ters: false };
    const metin = yazi(Ekranlar.okullar(u, "diger"));
    assert.match(metin, /50\.000\s\$/);
    assert.match(metin, /Raleigh/);
    assert.doesNotMatch(metin, /puan yok|QS sırası yok|İşe girme/);
    assert.ok(yazi(yeniAyrinti(p, u)).length > 0);
  }
});

test("bakılmamış bilgi 'bulunamadı' diye yazılmaz", () => {
  const metin = yazi(yeniAyrinti(program({ bakilmadi: ["ise_girme", "maas", "sinif"] })));
  assert.match(metin, /İşe girmehenüz araştırılmadı/);
  assert.match(metin, /Maaşhenüz araştırılmadı/);
  assert.match(metin, /Sınıf bilgisi henüz araştırılmadı/);
  assert.doesNotMatch(metin, /açıklanmamış|sınıf bilgisi bulunamadı/);
});

test("Yazın bölümü: her listeden yalnızca yazın başlayanlar, üstünde F-1 kuralı", () => {
  const baslangic = { ay: 6, yazi: "24 Haziran", not: "2027 girişi", kaynak: "https://ornek.edu", bakildi: "2026-12-28" };
  const yazlik = program({ kimlik: "yazlik", okul: "Yazlık", baslangic });
  const guzluk = program({ kimlik: "guzluk", okul: "Güzlük" });
  for (const genis of [false, true]) {
    const u = uygulama(profil(), [yazlik, guzluk], genis);
    u.portal = { ...u.portal, izin: { ...u.portal.izin, f1_gecis: require("../ayar/izin.json").f1_gecis } };
    u.gorunum.yaz = { ulke: "", alan: "", ara: "", sira: "baslangic", ters: false };
    const metin = yazi(Ekranlar.okullar(u, "yaz"));
    assert.match(metin, /5 ay içinde/);
    assert.match(metin, /60 gün/);
    assert.match(metin, /24 Haziran/);
    assert.doesNotMatch(metin, /Güzlük/);
    assert.match(yazi(yeniAyrinti(yazlik, u)), /Başlangıç24 Haziran/);
  }
});

test("Ülkeler bölümü: tutan ölçüte göre sıralar, maaşa göre de sıralanır, emin olunmayanı söyler", () => {
  const u = uygulama();
  u.portal = { ...u.portal, izin: require("../ayar/izin.json") };
  const metin = yazi(Ekranlar.okullar(u, "ulkeler"));
  const yer = (ad, m) => m.indexOf(`${ad}5 ölçütten`);
  assert.ok(yer("Kanada", metin) > 0);
  assert.ok(yer("Kanada", metin) < yer("Almanya", metin));
  assert.ok(yer("Almanya", metin) < yer("ABD", metin));
  assert.ok(yer("Danimarka", metin) < yer("İtalya", metin));      // ölçüt sayısı eşit, maaşı yüksek olan önce
  assert.match(metin, /kendin teyit et/);
  assert.match(metin, /yeni mezun maaşı değildir/);
  assert.match(metin, /Yalnızca mezuniyet iznine bakılan ülkeler.*İsveç: İş aramak için 1 yıla kadar/);
  assert.equal(yer("İsveç", metin), -1);                          // karşılaştırması yok, sıralamaya girmez
  assert.doesNotMatch(metin, /undefined|NaN|\[object/);
  u.gorunum.ulkeSirasi = "maas";
  const maasli = yazi(Ekranlar.okullar(u, "ulkeler"));
  assert.ok(yer("İsviçre", maasli) < yer("ABD", maasli) && yer("ABD", maasli) < yer("Kanada", maasli));
});

test("Program sayfası neye yeniden bakmak gerektiğini ve neyin eksik olduğunu söyler", () => {
  const bilgi = (deger, durum = "tamam") => ({ deger, yil: "2027 girişi", kaynak: "https://ornek.edu", bakildi: "2026-12-27", durum });
  const tam = { ucret: bilgi("50000 USD"), son_tarih: bilgi("2027-03-01") };
  assert.doesNotMatch(yazi(yeniAyrinti(program({ bilgiler: tam }))), /Yeniden kontrol et|Eksik bilgi/);
  assert.match(yazi(yeniAyrinti(program({ bilgiler: {} }))), /Eksik bilgi: ücret ve son başvuru günü/);
  assert.match(yazi(yeniAyrinti(program({ bilgiler: { ...tam, son_tarih: bilgi("2026-03-01") } }))), /Yeniden kontrol et: yazan son başvuru günü geçti/);
  assert.match(yazi(yeniAyrinti(program({ bilgiler: { ...tam, ucret: bilgi("50000 USD", "eski") } }))), /bazı sayılar eski/);
  const eski = program({ bilgiler: tam, sartlar: { bakildi: "2025-01-01" } });
  assert.match(yazi(yeniAyrinti(eski)), /13 aydan uzun süre önce/);
  assert.match(yazi(Ekranlar.okullar(uygulama(profil(), [eski]), "hedef")), /şartlar eski, yeniden bak/);
});

test("Karşılaştırma: iki programdan azsa yol gösterir, en çok dördünü yan yana koyar", () => {
  const adlar = ["Bir", "İki", "Üç", "Dört", "Beş"];
  const liste = adlar.map((okul, i) => program({ kimlik: `p${i}`, okul, bilgiler: i ? {} : {
    ucret: { deger: "50000 USD", durum: "tamam" }, maas: { deger: "90000 USD ortalama", yil: "2025 mezunları", durum: "tamam" } } }));
  const u = uygulama(profil(), liste);
  assert.match(yazi(Ekranlar.karsilastir(u)), /En az iki program yıldızla/);
  u.yildizlilar = () => liste;
  const ilk = Ekranlar.karsilastir(u);
  assert.match(yazi(ilk), /50\.000/);
  assert.match(yazi(ilk), /ortalama, 2025 mezunları/);
  assert.doesNotMatch(yazi(ilk), /≈/);      // dolar maaş çevrilmiş gibi görünmesin
  assert.match(yazi(ilk), /bilinmiyor/);
  assert.doesNotMatch(yazi(ilk), /undefined|NaN|\[object/);
  const cipleri = () => bul(Ekranlar.karsilastir(u), (x) => (x.attrs["data-anahtar"] || "").startsWith("karsi:"));
  assert.equal(cipleri().filter((c) => c.attrs["aria-pressed"] === "true").length, 3);
  u.gorunum.karsi = ["p0", "p1", "p2", "p3"];
  assert.ok("disabled" in cipleri()[4].attrs);
  u.gorunum.karsi = ["p0", "silinmis"];
  assert.match(yazi(Ekranlar.karsilastir(u)), /en az iki program seç/);
});

test("Stajlar: sınıfa göre süzer, takip edileni üste alır, kapalıları ayrı yazar", () => {
  const staj = (ek) => ({ kimlik: "a", kurum: "Kurum A", ad: "Yaz stajı", alan: "veri", siniflar: [3], kimler: "3. sınıf", yer: "Teksas", ucret: null,
    basvuru: "Eylül 2026'da açıldı", aylar: [9, 10], uluslararasi: "acik", uluslararasi_not: "CPT ile olur", beklenen: null,
    kaynak: "https://ornek.com", bakildi: "2026-12-28", ...ek });
  const u = uygulama(profil({ basvurular: { b: "ilgi" } }));
  u.portal.stajlar = { cpt: { kurallar: ["Kural"], kaynaklar: ["https://ornek.edu"], bakildi: "2026-12-28" },
    liste: [staj(), staj({ kimlik: "b", kurum: "Kurum B", siniflar: [1, 2] })],
    kapali: [{ ad: "Kapalı Kurum", neden: "Vatandaşlık istiyor", kaynak: "https://ornek.gov", bakildi: "2026-12-28" }] };
  const metin = yazi(Ekranlar.stajlar(u));
  assert.ok(metin.indexOf("Kurum B") < metin.indexOf("Kurum A"));
  assert.match(metin, /Sana kapalı olanlar \(1\)/);
  assert.doesNotMatch(metin, /undefined|NaN|\[object/);
  u.gorunum.stajSinifi = 3;
  assert.doesNotMatch(yazi(Ekranlar.stajlar(u)), /Kurum B/);
  // Başvuru ayı gelince Bugün'de çıkar; başvurduktan sonra çıkmaz.
  u.bugun = "2027-10-05";
  assert.match(yazi(Ekranlar.bugun(u)), /Staj başvurusu zamanı.*Kurum B/s);
  u.profil = profil({ basvurular: { b: "basvurdum" } });
  assert.doesNotMatch(yazi(Ekranlar.bugun(u)), /Staj başvurusu zamanı/);
});

test("Staj takibi kayıttan okunur, bozuk olan atılır", () => {
  const oku = (basvurular) => H.kayitOku(JSON.stringify({ basvurular }), yol).basvurular;
  assert.deepEqual(oku({ a: "mulakat", b: "uydurma", "Kötü Ad": "ilgi" }), { a: "mulakat" });
  assert.deepEqual(oku("bozuk"), {});
  assert.deepEqual(H.tasiOku(H.tasiYaz(profil({ basvurular: { a: "teklif" } })), yol).basvurular, { a: "teklif" });
});
