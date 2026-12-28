/* rota.js testleri: hangi dersler gerekiyor, öneriler kurallara uyuyor mu, senin seçtiğine dokunuyor mu?
   Çalıştırmak için portal klasöründe:  node --test testler/rota.test.js   */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = require("../rota.js");
const { bosProfil } = require("../hesap.js");

const YOL = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "ayar", "yol.json"), "utf8"));
const { dersler: DERSLER, donemler: DONEMLER, kurallar: KURALLAR } = YOL;
const SIRA = Object.fromEntries(DONEMLER.map((d, i) => [d.ad, i]));
const CEYREKLER = DONEMLER.filter((d) => d.ders);
const ISTENEN = new Set(Object.values(YOL.konular).flatMap((k) => k.dersler));

const profil = (fazla = {}) => ({ ...bosProfil(), ...fazla });
const isaretli = (kodlar) => Object.fromEntries(kodlar.map((kod) => [kod, true]));
const gruptakiler = (pr, grup) => Object.entries(R.gerekenler(pr, YOL)).filter(([, g]) => g === grup).map(([kod]) => kod);
const onerilen = (pr, donem, yol = YOL) => R.donemler(pr, yol).find((d) => d.ad === donem).oneriler.map((d) => d.kod);
const kredi = (kodlar) => kodlar.reduce((t, kod) => t + DERSLER[kod].kredi, 0);

/** ALEKS sonucu, minor ve programlama hedefinin bütün birleşimleri */
const HEDEFLER = YOL.yerlestirme.flatMap(({ id }) => [true, false].flatMap((minor) => [true, false].map((programlama) => ({ aleks: id, minor, programlama }))));

/** Bir rotadaki her dersin sırası: ön koşul, "birlikte" ve en az kredi kuralı tutuyor mu? Tutmayanları döndürür. */
function kuralDisi(pr) {
  const hazir = YOL.yerlestirme.find((b) => b.id === pr.aleks);
  const yer = Object.fromEntries(Object.entries(pr.rota).flatMap(([donem, kodlar]) => kodlar.map((kod) => [kod, SIRA[donem]])));
  for (const kod of Object.keys(pr.tamam)) yer[kod] = -1;
  const once = (i) => hazir.kredi + kredi(Object.keys(yer).filter((kod) => yer[kod] < i));
  const sorunlar = [];
  for (const [kod, i] of Object.entries(yer)) {
    if (i < 0) continue;
    const { onkosul = [], birlikte = [], en_az_kredi = 0 } = DERSLER[kod];
    if (!onkosul.every((s) => s.some((k) => hazir.sayilan.includes(k) || yer[k] < i))) sorunlar.push(`${kod}: ön koşul`);
    if (!birlikte.every((s) => s.some((k) => hazir.sayilan.includes(k) || yer[k] <= i))) sorunlar.push(`${kod}: birlikte`);
    if (once(i) < en_az_kredi) sorunlar.push(`${kod}: ${en_az_kredi} kredi, oysa ${once(i)}`);
  }
  return sorunlar;
}

/** Bütün önerileri kabul eden biri: profilin rotasına önerilenleri de koyar. */
function hepsiniKabulEt(pr, yol = YOL) {
  const rota = Object.fromEntries(R.donemler(pr, yol).filter((d) => d.ders)
    .map((d) => [d.ad, [...d.dersler, ...d.oneriler].map((ders) => ders.kod)]).filter(([, kodlar]) => kodlar.length));
  return { ...pr, rota };
}

// ------------------------------------------------------------------ gerekenler

test("gereken dersler: bölümün 27 dersi, 24 kredilik minor, iki programlama dersi ve seçmeliler", () => {
  const pr = profil();
  assert.equal(gruptakiler(pr, "bolum").length, 27);
  assert.deepEqual(gruptakiler(pr, "minor"), ["MATH 2413", "MATH 2423", "MATH 2433", "MATH 2443", "MATH 3083", "STAT 4053", "MATH 4053", "MATH 3153"]);
  assert.deepEqual(gruptakiler(pr, "programlama"), ["CIS 3153", "CIS 3233"]);
  assert.deepEqual(gruptakiler(pr, "secmeli").sort(), ["ECON 3803", "ECON 4523", "ECON 4853", "FEN1", "FEN2", "FINC 4143", "HUM1", "HUM2", "SANAT"]);
  assert.deepEqual(gruptakiler(pr, "serbest"), []);          // minor'la 120 kredi zaten geçiliyor
  assert.deepEqual(gruptakiler(pr, "baslangic"), []);        // ALEKS 76: doğrudan Calculus I
});

test("ALEKS sonucuna göre başlangıç dersleri", () => {
  const baslangic = (aleks, minor) => gruptakiler(profil({ aleks, minor }), "baslangic");
  assert.deepEqual(baslangic("61", true), ["MATH 1233"]);
  assert.deepEqual(baslangic("46", true), ["MATH 1013", "MATH 1233"]);
  assert.deepEqual(baslangic("0", true), ["MATH 1023", "MATH 1013", "MATH 1233"]);
  assert.deepEqual(baslangic("76", false), []);
  assert.deepEqual(baslangic("46", false), ["MATH 1023"]);   // minor yoksa bölüme bu yetiyor
  assert.deepEqual(baslangic("0", false), ["MATH 1023"]);
});

test("her hedefle mezuniyet kredisi doluyor; minor yoksa serbest seçmeli giriyor", () => {
  for (const hedef of HEDEFLER) {
    const pr = profil(hedef);
    const toplam = YOL.yerlestirme.find((b) => b.id === hedef.aleks).kredi + kredi(Object.keys(R.gerekenler(pr, YOL)));
    assert.ok(toplam >= KURALLAR.mezuniyet_kredisi, `${JSON.stringify(hedef)}: ${toplam}`);
    assert.equal(R.toplamKredi(pr, YOL).toplam, toplam);
  }
  assert.ok(gruptakiler(profil({ minor: false }), "serbest").length > 0);
});

test("kendi seçtiğin seçmeli, önerilenin yerine geçer", () => {
  const ekonomi = (rota) => Object.keys(R.gerekenler(profil({ rota }), YOL)).filter((kod) => DERSLER[kod].grup === "ECON");
  assert.deepEqual(ekonomi({}), ["ECON 4523", "ECON 3803"]);
  assert.deepEqual(ekonomi({ "Güz 2028": ["ECON 3993"] }), ["ECON 4523", "ECON 3993"]);
  assert.deepEqual(ekonomi({ "Güz 2028": ["ECON 3993", "ECON 4063"] }), ["ECON 3993", "ECON 4063"]);
  assert.deepEqual(ekonomi({ "Güz 2028": ["ECON1", "ECON 3993"] }).sort(), ["ECON 3993", "ECON1"]);
});

test("fazladan alınan ekonomi ya da finans dersi işletme seçmelisine sayılır", () => {
  const isletme = (rota) => gruptakiler(profil({ programlama: false, rota }), "secmeli").filter((kod) => DERSLER[kod].grup === "ISL");
  assert.deepEqual(isletme({}), ["ISL1", "ISL2"]);
  assert.deepEqual(isletme({ "Güz 2029": ["ECON 3993", "ECON 4063", "ECON 4523"] }), ["ISL1"]);
  assert.deepEqual(isletme({ "Güz 2029": ["ECON 3993", "ECON 4063", "ECON 4523"], "Kış 2029-30": ["FINC 3193", "FINC 4143"] }), []);
  assert.deepEqual(isletme({ "Güz 2028": ["CIS 3203"] }), ["CIS 3203", "ISL1"]);
});

test("seçtiğin matematik dersi minor listesinin sonundakinin yerine geçer, kurallar bozulmaz", () => {
  const minor = (kodlar) => gruptakiler(profil({ rota: { "Bahar 2029": kodlar } }), "minor");
  assert.ok(!minor(["MATH 2453"]).includes("MATH 3153"));
  for (const kodlar of [["MATH 2453"], ["MATH 3113"], ["MATH 2453", "MATH 3113"], ["MATH 3073", "MATH 4823"], ["MATH 2453", "MATH 3073", "MATH 4823"]]) {
    const liste = minor(kodlar);
    assert.equal(kredi(liste), KURALLAR.minor_kredisi, kodlar.join());
    assert.ok(kredi(liste.filter((kod) => Number(kod.slice(5)) > 3000)) >= KURALLAR.minor_ust_duzey, kodlar.join());
    for (const kod of ["MATH 2413", "MATH 2423", ...kodlar]) assert.ok(liste.includes(kod), `${kodlar.join()} ile ${kod}`);
  }
});

test("seçtiğin dersin eksik ön koşulu gerekenlere eklenir", () => {
  const pr = profil({ minor: false, rota: { "Bahar 2030": ["MATH 4823"] } });
  assert.deepEqual(gruptakiler(pr, "onkosul"), ["MATH 2413", "MATH 2423", "MATH 2433", "MATH 2443", "MATH 3073"]);
});

test("fazladan koyduğun ders silinmez, serbest sayılır", () => {
  const pr = profil({ rota: { "Yaz 2028": ["CIS 4493", "EK1"] } });
  assert.deepEqual(gruptakiler(pr, "serbest"), ["CIS 4493", "EK1"]);
});

// ------------------------------------------------------------------ öneriler

test("ALEKS'ten 76 alınca bahar Calculus I ile, ilk yaz Calculus II ile başlıyor", () => {
  assert.deepEqual(onerilen(profil(), "Bahar 2027"), ["MATH 2413", "ENGL 1013", "BUSN 1103", "FYE 1001"]);
  assert.deepEqual(onerilen(profil(), "Yaz 2027"), ["MATH 2423", "ENGL 1023", "CIS 1253"]);
  assert.equal(onerilen(profil({ aleks: "61" }), "Bahar 2027")[0], "MATH 1233");
  assert.equal(onerilen(profil({ aleks: "46" }), "Bahar 2027")[0], "MATH 1013");
  assert.equal(onerilen(profil({ aleks: "0" }), "Bahar 2027")[0], "MATH 1023");
});

test("bütün önerileri kabul eden biri hangi hedefle olursa olsun kurallara uygun mezun oluyor", () => {
  for (const hedef of HEDEFLER) {
    const ad = JSON.stringify(hedef);
    const pr = hepsiniKabulEt(profil(hedef));
    const hepsi = Object.values(pr.rota).flat();
    assert.equal(new Set(hepsi).size, hepsi.length, ad);
    assert.deepEqual(kuralDisi(pr), [], ad);
    assert.deepEqual(R.oneriler(profil(hedef), YOL).sigmayan, [], ad);
    assert.deepEqual(R.donemler(pr, YOL).flatMap((d) => d.oneriler), [], ad);          // her şey seçildi, önerecek bir şey kalmadı
    assert.deepEqual(R.donemler(pr, YOL).flatMap((d) => [...d.notlar, ...d.dersler.flatMap((x) => x.uyarilar)]), [], ad);
    assert.ok(R.toplamKredi(pr, YOL).rotada >= KURALLAR.mezuniyet_kredisi, ad);

    const dolu = CEYREKLER.filter((d) => pr.rota[d.ad]);
    for (const d of CEYREKLER) {
      const kodlar = pr.rota[d.ad] || [];
      if (d.istege_bagli) { assert.deepEqual(kodlar, [], `${ad} ${d.ad}`); continue; }
      assert.ok(kredi(kodlar) <= KURALLAR.en_cok_kredi, `${ad} ${d.ad}: ${kredi(kodlar)}`);
      if (d !== dolu.at(-1) && SIRA[d.ad] < SIRA[dolu.at(-1).ad]) assert.ok(kredi(kodlar) >= KURALLAR.tam_zamanli, `${ad} ${d.ad}: ${kredi(kodlar)}`);
      assert.ok(kodlar.filter((kod) => DERSLER[kod].kredi > 1).length <= (d.en_cok_ders ?? 4), `${ad} ${d.ad}`);
      assert.ok(kodlar.filter((kod) => /^(MATH|STAT|QA) /.test(kod)).length <= 2, `${ad} ${d.ad}: ${kodlar}`);
    }
    // Masterların istediği dersler başvurudan önce bitiyor
    for (const kod of hepsi.filter((k) => ISTENEN.has(k))) {
      const donem = Object.keys(pr.rota).find((d) => pr.rota[d].includes(kod));
      assert.ok(SIRA[donem] <= SIRA[KURALLAR.basvurudan_once], `${ad}: ${kod} ${donem}`);
    }
  }
});

test("seçtiğin ders yerinden oynamaz, öneriler ona göre değişir", () => {
  const pr = profil({ rota: { "Güz 2027": ["MATH 2423"], "Bahar 2027": ["ECON 2013"] } });
  const { zaman } = R.oneriler(pr, YOL);
  assert.ok(!("MATH 2423" in zaman) && !("ECON 2013" in zaman));
  assert.ok(SIRA[zaman["MATH 2413"]] < SIRA["Güz 2027"]);
  assert.ok(SIRA[zaman["MATH 2433"]] > SIRA["Güz 2027"]);
  assert.equal(onerilen(pr, "Bahar 2027").filter((kod) => DERSLER[kod].kredi > 1).length, 2);      // üçüncü ders seninki
  assert.deepEqual(kuralDisi(hepsiniKabulEt(pr)), []);
});

test("rastgele seçilmiş rotalarda da hiçbir gereken ders kaybolmaz, öneriler kural çiğnemez", () => {
  let tohum = 7;
  const rastgele = (n) => { tohum = (tohum * 48271) % 2147483647; return tohum % n; };
  for (let deneme = 0; deneme < 300; deneme += 1) {
    const rota = {};
    const kalan = Object.keys(DERSLER);
    for (let i = rastgele(16); i > 0; i -= 1) {
      const donem = CEYREKLER[rastgele(CEYREKLER.length)].ad;
      (rota[donem] ||= []).push(...kalan.splice(rastgele(kalan.length), 1));
    }
    const bitmis = Array.from({ length: rastgele(5) }, () => kalan.splice(rastgele(kalan.length), 1)[0]);
    const secilen = Object.values(rota).flat();
    const rotadaBiten = secilen.filter(() => rastgele(4) === 0);
    const pr = profil({ ...HEDEFLER[rastgele(HEDEFLER.length)], rota, tamam: isaretli([...bitmis, ...rotadaBiten]) });
    const { zaman, sigmayan } = R.oneriler(pr, YOL);
    const gerekli = Object.keys(R.gerekenler(pr, YOL));
    assert.deepEqual([...secilen, ...bitmis, ...Object.keys(zaman), ...sigmayan].sort(), [...gerekli].sort(), `deneme ${deneme}`);
    const sorunlular = new Set(kuralDisi(pr).map((s) => s.split(":")[0]));
    const kabul = hepsiniKabulEt(pr);
    for (const sorun of kuralDisi(kabul)) {
      const kod = sorun.split(":")[0];
      assert.ok(sorunlular.has(kod) || secilen.includes(kod), `deneme ${deneme}: ${sorun}`);       // sorun yalnızca senin koyduğunda olabilir
    }
    for (const d of R.donemler(pr, YOL)) if (d.oneriler.length) assert.ok(d.ders && !d.istege_bagli, d.ad);
  }
});

test("başlamış çeyreğe ve isteğe bağlı yaza ders önerilmez, kalanlar ileriye dağılır", () => {
  const yol = { ...YOL, bugun: "2027-06-20" };
  const pr = profil({ rota: { "Bahar 2027": ["MATH 2413", "ENGL 1013", "BUSN 1103", "FYE 1001"] }, tamam: isaretli(["MATH 2413", "ENGL 1013", "BUSN 1103", "FYE 1001"]) });
  assert.deepEqual(onerilen(pr, "Yaz 2027", yol), []);
  assert.deepEqual(onerilen(pr, "Yaz 2028", yol), []);
  assert.equal(onerilen(pr, "Güz 2027", yol)[0], "MATH 2423");
  assert.deepEqual(onerilen(pr, "Yaz 2027", { ...YOL, bugun: "2027-06-02" }), ["MATH 2423", "ENGL 1023", "CIS 1253"]);     // dersler ertesi gün başlıyor
});

test("çeyreklere sığmayan ders gizlenmez", () => {
  const gec = { ...YOL, bugun: "2030-09-05" };       // geriye yalnızca son çeyrek kalmış
  const { zaman, sigmayan } = R.oneriler(profil(), gec);
  assert.ok(Object.keys(zaman).length > 0 && sigmayan.length > 20);
  assert.ok(Object.values(zaman).every((donem) => donem === "Kış 2030-31"));
});

test("F alınan ders, çeyreği geçince yeniden önerilir", () => {
  const pr = profil({ rota: { "Bahar 2027": ["MATH 2413"] }, tamam: { "MATH 2413": true }, notlar: { "MATH 2413": "F" } });
  assert.equal(R.oneriler(pr, { ...YOL, bugun: "2027-08-01" }).zaman["MATH 2413"], "Güz 2027");
  const tasinmis = R.rotayaKoy(pr, "MATH 2413", "Güz 2027", YOL);
  assert.ok(!("MATH 2413" in R.oneriler(tasinmis, { ...YOL, bugun: "2027-08-01" }).zaman));
  assert.equal(R.oneriler(tasinmis, { ...YOL, bugun: "2027-08-01" }).zaman["MATH 2423"], "Kış 2027-28");
});

// ------------------------------------------------------------------ uyarılar

const uyarilar = (pr, donem, kod, yol = YOL) => R.donemler(pr, yol).find((d) => d.ad === donem).dersler.find((d) => d.kod === kod).uyarilar.join(" ");
const notlar = (pr, donem) => R.donemler(pr, YOL).find((d) => d.ad === donem).notlar.join(" ");

test("ön koşulu eksik ya da geç kalan derste uyarı çıkar, tamam olunca kalkar", () => {
  assert.match(uyarilar(profil({ rota: { "Yaz 2027": ["MATH 2423"] } }), "Yaz 2027", "MATH 2423"), /Önce MATH 2413 gerekiyor, rotanda yok/);
  const ters = profil({ rota: { "Yaz 2027": ["MATH 2423"], "Güz 2027": ["MATH 2413"] } });
  assert.match(uyarilar(ters, "Yaz 2027", "MATH 2423"), /Önce MATH 2413 gerekiyor.*Güz 2027/);
  assert.equal(uyarilar(profil({ rota: { "Bahar 2027": ["MATH 2413"], "Yaz 2027": ["MATH 2423"] } }), "Yaz 2027", "MATH 2423"), "");
  assert.equal(uyarilar(profil({ rota: { "Yaz 2027": ["MATH 2423"] }, tamam: isaretli(["MATH 2413"]) }), "Yaz 2027", "MATH 2423"), "");
  const bitmis = { ...ters, tamam: isaretli(["MATH 2423"]) };
  assert.match(uyarilar(bitmis, "Yaz 2027", "MATH 2423"), /^Bu dersi bitirdin/);                  // çeyrek daha başlamadı
  assert.equal(uyarilar(bitmis, "Yaz 2027", "MATH 2423", { ...YOL, bugun: "2027-06-20" }), "");     // başlamış çeyrekte uyarı yok
});

test("Calculus I için ALEKS sonucu ya da Precalculus aranır", () => {
  const rota = { "Bahar 2027": ["MATH 2413"] };
  assert.equal(uyarilar(profil({ rota }), "Bahar 2027", "MATH 2413"), "");
  assert.match(uyarilar(profil({ rota, aleks: "61" }), "Bahar 2027", "MATH 2413"), /MATH 1233 ya da MATH 2403 ya da ALEKS'ten 76/);
  assert.match(uyarilar(profil({ rota: { "Bahar 2027": ["MATH 1013"] } }), "Bahar 2027", "MATH 1013"), /ALEKS'ten.*kredisi geliyor/);
});

test("kredi şartı ve birlikte alınan ders", () => {
  assert.match(uyarilar(profil({ rota: { "Bahar 2027": ["MKTG 3003"] } }), "Bahar 2027", "MKTG 3003"), /60 kredi/);
  assert.equal(uyarilar(profil({ rota: { "Bahar 2030": ["MKTG 3003"] } }), "Bahar 2030", "MKTG 3003"), "");      // o güne kadarki öneriler de sayılır
  assert.match(uyarilar(profil({ rota: { "Bahar 2027": ["COMM 1013"], "Yaz 2027": ["FYE 1001"] } }), "Bahar 2027", "COMM 1013"), /FYE 1001/);
  assert.equal(uyarilar(profil({ rota: { "Bahar 2027": ["COMM 1013", "FYE 1001"] } }), "Bahar 2027", "COMM 1013"), "");
});

test("F alınan derste, çeyreği geçmişse taşıma uyarısı", () => {
  const pr = profil({ rota: { "Bahar 2027": ["MATH 2413"] }, tamam: { "MATH 2413": true }, notlar: { "MATH 2413": "F" } });
  assert.match(uyarilar(pr, "Bahar 2027", "MATH 2413", { ...YOL, bugun: "2027-06-20" }), /F aldın/);
  assert.equal(uyarilar({ ...pr, notlar: {} }, "Bahar 2027", "MATH 2413", { ...YOL, bugun: "2027-06-20" }), "");
});

test("çeyrek notları: 12 krediden fazlası onay ister, 8'den azı tam zamanlı sayılmaz", () => {
  const bes = ["MATH 2413", "ENGL 1013", "BUSN 1103", "CIS 1253", "ECON 2013"];
  assert.match(notlar(profil({ rota: { "Güz 2027": bes } }), "Güz 2027"), /12 kredi.*onay/);
  assert.equal(notlar(profil({ rota: { "Güz 2027": bes.slice(1) } }), "Güz 2027"), "");
  assert.match(notlar(profil({ rota: { "Güz 2027": bes.slice(3) } }), "Güz 2027"), /en az 8 kredi/);
  assert.equal(notlar(profil({ rota: { "Yaz 2028": bes.slice(4) } }), "Yaz 2028"), "");          // isteğe bağlı yaz
  assert.equal(notlar(profil(), "Güz 2027"), "");                                                 // daha seçmedin
});

// ------------------------------------------------------------------ rotayı değiştirmek

test("dersi çeyreğe koymak, taşımak, çıkarmak", () => {
  const bir = R.rotayaKoy(profil(), "MATH 2413", "Bahar 2027", YOL);
  assert.deepEqual(bir.rota, { "Bahar 2027": ["MATH 2413"] });
  const iki = R.rotayaKoy(R.rotayaKoy(bir, "ENGL 1013", "Bahar 2027", YOL), "MATH 2413", "Güz 2027", YOL);
  assert.deepEqual(iki.rota, { "Bahar 2027": ["ENGL 1013"], "Güz 2027": ["MATH 2413"] });
  assert.deepEqual(R.rotayaKoy(iki, "ENGL 1013", null, YOL).rota, { "Güz 2027": ["MATH 2413"] });
  assert.deepEqual(bir.rota, { "Bahar 2027": ["MATH 2413"] });          // eldeki profil değişmez
  assert.equal(R.rotayaKoy(bir, "MATH 2413", "Bahar 2027", YOL), bir);  // aynı yere koymak bir şey değiştirmez
});

test("adını senin yazdığın, bitmemiş ders çıkarılınca adı ve kredisi de silinir", () => {
  const pr = profil({ rota: { "Güz 2028": ["EK1", "MATH 2433"] }, dersAdi: { EK1: "HIST 1013, World History" }, ekKredi: { EK1: 2 },
    tamam: isaretli(["MATH 2433"]), notlar: { "MATH 2433": "B" } });
  const [ek] = R.donemler(pr, YOL).find((d) => d.ad === "Güz 2028").dersler;
  assert.deepEqual([ek.baslik, ek.kisa, ek.kredi], ["HIST 1013, World History", "HIST 1013", 2]);
  const sonra = R.rotayaKoy(R.rotayaKoy(pr, "EK1", null, YOL), "MATH 2433", null, YOL);
  assert.deepEqual([sonra.rota, sonra.dersAdi, sonra.ekKredi], [{}, {}, {}]);
  assert.deepEqual([sonra.tamam, sonra.notlar], [{ "MATH 2433": true }, { "MATH 2433": "B" }]);      // gerçek dersin notu kalır
});

test("seçim listesi: rotandakiler yok, bitenler ayrı grupta, listede olmayan ders için tek satır var", () => {
  const pr = profil({ rota: { "Bahar 2027": ["MATH 2413", "EK1"] }, tamam: isaretli(["ENGL 1013"]) });
  const gruplar = R.secilebilirler(pr, YOL);
  const hepsi = gruplar.flatMap((g) => g.dersler.map((d) => d.kod));
  assert.equal(new Set(hepsi).size, hepsi.length);
  for (const olmayan of ["MATH 2413", "EK1", "EK3"]) assert.ok(!hepsi.includes(olmayan), olmayan);
  for (const olan of ["EK2", "MATH 2453", "CIS 3203", "ECON 4063", "ISL1"]) assert.ok(hepsi.includes(olan), olan);
  assert.deepEqual(gruplar.find((g) => g.ad === "Bitirdiklerin").dersler.map((d) => d.kod), ["ENGL 1013"]);
  assert.equal(gruplar[0].ad, "Alman gerekenler");
  assert.ok(gruplar[0].dersler.some((d) => d.kod === "MATH 2423"));
  for (const kod of Object.keys(DERSLER)) if (!hepsi.includes(kod)) assert.ok(kod === "MATH 2413" || kod.startsWith("EK"), kod);
});

test("bozuk rota kaydı ayıklanır", () => {
  const ayikla = (ham) => R.rotaAyikla(ham, YOL);
  assert.deepEqual(ayikla({}), { aleks: "76", rota: {}, dersAdi: {}, ekKredi: {} });
  assert.deepEqual(ayikla({ aleks: "99", rota: [], dersAdi: 5, ekKredi: null }), ayikla({}));
  assert.deepEqual(ayikla({ aleks: "constructor", rota: { __proto__: ["MATH 2413"], "Okuldan önce": ["MATH 2413"], "Bahar 1999": ["MATH 2413"] } }), ayikla({}));
  const okunan = ayikla({ aleks: "46", rota: { "Güz 2027": ["MATH 2413", "YOK 1", 5, "MATH 2413", "constructor"], "Bahar 2027": ["MATH 2413", "HUM1"] },
    dersAdi: { HUM1: "x".repeat(200), "MATH 2413": "Uydurma", HUM2: "  ", FEN1: 7 }, ekKredi: { EK1: 4, EK2: 9, EK3: "3", HUM1: 2 } });
  assert.deepEqual(okunan.rota, { "Bahar 2027": ["MATH 2413", "HUM1"] });      // aynı ders iki kez: ilk çeyrekteki kalır
  assert.equal(okunan.aleks, "46");
  assert.deepEqual([Object.keys(okunan.dersAdi), okunan.dersAdi.HUM1.length], [["HUM1"], 60]);
  assert.deepEqual(okunan.ekKredi, { EK1: 4 });
});

// ------------------------------------------------------------------ çeyrekler

test("çeyrekler: seçtiklerin, kredisi, önerilenler ve yapılacaklar bir arada", () => {
  const pr = profil({ rota: { "Bahar 2027": ["ENGL 1013", "MATH 2413"] }, tamam: isaretli(["ENGL 1013"]), staj: 1 });
  const donemler = R.donemler(pr, YOL);
  assert.deepEqual(donemler.map((d) => d.ad), DONEMLER.map((d) => d.ad));
  const bahar = donemler[1];
  assert.deepEqual(bahar.dersler.map((d) => [d.kod, d.bitti]), [["ENGL 1013", true], ["MATH 2413", false]]);        // koyduğun sırayla
  assert.equal(bahar.kredi, 6);
  assert.deepEqual(bahar.oneriler.map((d) => d.kod), ["BUSN 1103", "FYE 1001"]);
  assert.deepEqual([donemler[0].dersler, donemler[0].oneriler], [[], []]);
  const isler = donemler.flatMap((d) => d.isler.map((i) => i.id));
  assert.ok(isler.includes("danisman-gunu") && isler.includes("staj-2029") && !isler.includes("staj-2030"));
  assert.ok(!R.donemler(profil({ minor: false }), YOL).some((d) => d.isler.some((i) => i.id === "minor")));
});

test("MBA dersi seçeneği ortalaman 3,2'nin altındaysa görünmez", () => {
  const varMi = (ortalama) => R.donemler(profil({ ortalama }), YOL).some((d) => d.isler.some((i) => i.id === "mba-ders"));
  assert.deepEqual([varMi(null), varMi(3.2), varMi(3.1)], [true, true, false]);
});

test("içinde bulunulan dönem", () => {
  assert.equal(R.simdikiDonem(YOL, "2026-11-01"), null);
  assert.equal(R.simdikiDonem(YOL, "2026-12-27"), "Okuldan önce");
  assert.equal(R.simdikiDonem(YOL, "2027-03-10"), "Bahar 2027");
  assert.equal(R.simdikiDonem(YOL, "2027-07-15"), "Yaz 2027");
  assert.equal(R.simdikiDonem(YOL, "2028-01-02"), "Kış 2027-28");
  assert.equal(R.simdikiDonem(YOL, "2029-07-01"), "Yaz 2029");
});

test("kredi toplamı: ALEKS'ten gelen bir kez sayılır", () => {
  const { toplam, rotada, biten } = R.toplamKredi(profil({ rota: { "Bahar 2027": ["MATH 2413"] }, tamam: isaretli(["ENGL 1013"]) }), YOL);
  assert.deepEqual([rotada, biten], [9, 6]);           // ALEKS 3, Calculus I 3, ENGL 1013 3
  assert.ok(toplam >= 120);
  assert.equal(R.toplamKredi(profil({ tamam: isaretli(["MATH 1013"]) }), YOL).biten, 3);
});

test("bitirdiğin seçmeli rotadan çıkınca adı ve notu durur", () => {
  const pr = profil({ rota: { "Bahar 2027": ["EK1"] }, dersAdi: { EK1: "HIST 1013" }, tamam: isaretli(["EK1"]), notlar: { EK1: "A" } });
  const sonra = R.rotayaKoy(pr, "EK1", null, YOL);
  assert.deepEqual(sonra.rota, {});
  assert.deepEqual([sonra.dersAdi, sonra.tamam, sonra.notlar], [{ EK1: "HIST 1013" }, { EK1: true }, { EK1: "A" }]);
});

// ------------------------------------------------------------------ sınav işleri

test("GRE notu girilince sınav işleri kendiliğinden tamam, silinince açılır; kayda yazılmaz", () => {
  const sinavIsi = (pr, id) => R.donemler(pr, YOL).flatMap((d) => d.isler).find((i) => i.id === id);
  const notlu = profil({ gre: 160 });
  for (const id of ["sinav-calis", "sinav"]) {
    assert.equal(sinavIsi(notlu, id).bitti, true, id);
    assert.match(sinavIsi(notlu, id).kendiliginden, /160/, id);
    assert.equal(sinavIsi(profil(), id).bitti, false, id);
  }
  assert.deepEqual(notlu.adimlar, {});
  assert.equal(sinavIsi(profil({ adimlar: { sinav: true } }), "sinav").bitti, true);      // eski işaret durur
});

test("önerilen rota kış 2030-31'de bitiyor, isteğe bağlı çeyreklere ders konmuyor", () => {
  const { zaman, sigmayan } = R.oneriler(profil(), YOL);
  assert.deepEqual(sigmayan, []);
  const kullanilan = new Set(Object.values(zaman));
  assert.ok(kullanilan.has("Kış 2030-31"));
  for (const d of YOL.donemler.filter((x) => x.istege_bagli)) assert.ok(!kullanilan.has(d.ad), d.ad);
  for (const ad of kullanilan) {
    const kredi = Object.keys(zaman).filter((k) => zaman[k] === ad).reduce((t, k) => t + YOL.dersler[k].kredi, 0);
    assert.ok(kredi >= YOL.kurallar.tam_zamanli && kredi <= YOL.kurallar.en_cok_kredi, `${ad}: ${kredi}`);
  }
});
