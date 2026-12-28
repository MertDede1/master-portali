/* Master portalını çalıştıran dosya: cihazdaki kayıtlar, adresler, sekmeler ve uyarılar.
   Ekranların nasıl göründüğü ekranlar.js'te, puan ve giriş yolu hesapları hesap.js'te, ders önerileri rota.js'te.

   Bütün kişisel kayıtlar (ortalama, ders rotası, işaretler, yıldızlar) tek bir yerde, tarayıcının
   localStorage'ında durur. Hiçbir yere gönderilmez.                                       */
(function () {
  "use strict";
  const { PORTAL, Hesap: H, Ekranlar } = window;
  const KAYIT = "master-portali";
  const GUN = 24 * 60 * 60 * 1000;
  const bul = (kimlik) => document.getElementById(kimlik);

  if (!PORTAL) {
    bul("ekran").textContent = location.protocol.startsWith("http")
      ? "Portalın bilgileri yüklenemedi. Kayıtların silinmedi. İnternet bağlantını kontrol edip sayfayı yenile; yine olmazsa biraz sonra yeniden dene."
      : "Portalın bilgileri yüklenemedi. Kayıtların silinmedi. \"Portalı güncelle\" dosyasına çift tıklayıp bu sayfayı yeniden aç.";
    return;
  }

  // ---------------------------------------------------------------- kayıtlar

  let kayitTutuluyor = true;

  function kayitGetir() {
    try {
      return localStorage.getItem(KAYIT);
    } catch {                       // tarayıcı kayıt tutmaya izin vermiyor
      kayitTutuluyor = false;
      return null;
    }
  }

  const BOZUK = "master-portali-bozuk";   // okunamayan kayıt burada saklanır
  let ayrilamayan = null;                 // kopyası alınamayan okunamayan metin
  let silinecek = false;                  // "Eski metni sil" bir kez basıldı mı

  function bozuguAyir(metin) {
    if (!H.kayitBozuk(metin, PORTAL.yol)) return;
    try {
      const eski = localStorage.getItem(BOZUK);
      if (!eski?.includes(metin)) localStorage.setItem(BOZUK, eski ? `${eski}\n\n${metin}` : metin);
      ayrilamayan = null;
    } catch {
      ayrilamayan = metin;
    }
  }

  function bozukOku() {
    if (ayrilamayan !== null) return ayrilamayan;
    try {
      return localStorage.getItem(BOZUK);
    } catch {
      return null;
    }
  }

  /** Uyarının içi: açıklama, kopyalanacak metin ve iki adımlı silme. */
  function bozukParcalari(metin) {
    const alan = document.createElement("textarea");
    alan.rows = 3;
    alan.readOnly = true;
    alan.setAttribute("aria-label", "Okunamayan kayıt metni");
    alan.textContent = metin;
    alan.addEventListener("focus", () => alan.select());
    const yenile = () => {
      uyarilariCiz();
      bul("uyarilar").querySelector('[data-anahtar="bozuk-sil"]')?.focus();
    };
    const sil = () => {
      if (silinecek) {
        try {
          localStorage.removeItem(BOZUK);
          ayrilamayan = null;
          kayitSakla();
          u.bildir("Eski metin silindi.");
        } catch {
          u.bildir("Silinemedi.");
        }
      }
      silinecek = !silinecek;
      yenile();
    };
    const kopyala = async () => u.bildir(await Ekranlar.panoyaKopyala(alan) ? "Metin kopyalandı." : "Metin seçildi. Kopyala deyip bir yere yapıştır.");
    return [ayrilamayan === null
      ? "Bu cihazdaki kaydın okunamadı. Eski metin ayrıca saklanıyor. Kopyalayıp güvenli bir yere yapıştır; içinde notun da olabilir."
      : "Bu cihazdaki kaydın okunamadı ve kopyasını saklayamadım. Üstüne yazmamak için değişikliklerin kaydedilmiyor. Metni kopyala.",
    alan, Ekranlar.dugme("Metni kopyala", kopyala), " ",
    Ekranlar.dugme(silinecek ? "Evet, kalıcı olarak sil" : "Eski metni sil", sil, { "data-anahtar": "bozuk-sil" }), " ",
    ...(silinecek ? [Ekranlar.dugme("Vazgeç", () => { silinecek = false; yenile(); })] : [])];
  }

  function kayitSakla() {
    if (ayrilamayan !== null) bozuguAyir(ayrilamayan);
    if (ayrilamayan !== null) {           // kopyası yokken eski metnin üstüne yazma
      kayitTutuluyor = false;
      return;
    }
    try {
      localStorage.setItem(KAYIT, JSON.stringify(u.profil));
      kayitTutuluyor = true;
    } catch {
      kayitTutuluyor = false;
    }
  }

  function bugun() {
    const t = new Date();
    return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map((s) => String(s).padStart(2, "0")).join("-");
  }

  /** Site GitHub'daysa projenin adresi; bilgisayardan açıldıysa null. */
  function depoAdresi() {
    const kullanici = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
    const proje = location.pathname.split("/")[1];
    return kullanici && proje ? `https://github.com/${kullanici}/${proje}` : null;
  }

  PORTAL.yol.bugun = bugun();       // rota.js başlamış çeyreğe ders önermesin

  const ilkKayit = kayitGetir();
  bozuguAyir(ilkKayit);             // ilk değişiklikten önce

  // ---------------------------------------------------------------- uygulama

  /* Ekranlara verilen tek nesne. Her şey buradan okunur, buradan değiştirilir. */
  const u = {
    portal: PORTAL,
    programlar: PORTAL.programlar,
    profil: H.kayitOku(ilkKayit, PORTAL.yol),
    bugun: PORTAL.yol.bugun,
    depo: depoAdresi(),
    genis: window.matchMedia("(min-width: 900px)"),
    sonListe: "#okullar",
    gorunum: {                      // sayfa kapanınca unutulan seçimler
      hedef: { ulke: "", alan: "", ara: "", sira: "puan", ters: false },
      garanti: { ulke: "", alan: "", ara: "" },
      diger: { ulke: "", alan: "", ara: "", sira: "okul", ters: false },
      yaz: { ulke: "", alan: "", ara: "", sira: "baslangic", ters: false },
      agirlikAcik: false, ulkeSirasi: "kolaylik", acikDonemler: null, acik: new Set(), oneriAlani: "", deneme: {}, donus: {},
    },

    /** Yıldızlı programlar. Listeden çıkmış bir program kayıtta kalsa da burada görünmez. */
    yildizlilar: () => u.profil.yildiz.map((k) => u.programlar.find((p) => p.kimlik === k)).filter(Boolean),

    degistir(yeni) {
      u.profil = { ...u.profil, ...yeni };
      kayitSakla();
      bul("bildirim").hidden = true;       // eski "Geri al" bu değişikliği de silmesin
      if (basili) cizimBekliyor = true;
      else ciz();
    },

    isaretle: (id) => u.degistir(H.isaretle(u.profil, id, PORTAL.yol)),

    yildizla(p) {
      const once = u.profil.yildiz;
      const vardi = once.includes(p.kimlik);
      u.degistir({ yildiz: vardi ? once.filter((k) => k !== p.kimlik) : [...once, p.kimlik] });
      if (vardi) u.bildir(`${p.okul} istediklerinden çıktı.`, () => u.degistir({ yildiz: once }));
    },

    /** Altta kısa bir yazı gösterir; geriAl verilirse yanına düğmesini koyar. */
    bildir(yazi, geriAl) {
      const kutu = bul("bildirim");
      const kapat = () => { kutu.hidden = true; };
      kutu.replaceChildren(yazi);
      if (geriAl) kutu.append(Ekranlar.dugme("Geri al", () => { kapat(); geriAl(); }));
      kutu.hidden = false;
      clearTimeout(u.bildir.sure);
      u.bildir.sure = setTimeout(kapat, 7000);
    },

    ciz,
  };

  // ---------------------------------------------------------------- adres ve çizim

  /** "#okul/mit-mban" -> { ekran: "okul", alt: "mit-mban" } */
  function adresOku() {
    let parcalar = [];
    try {
      parcalar = decodeURIComponent(location.hash.slice(1)).split("/");
    } catch { /* bozuk adres: ilk ekran açılır */ }
    const [ekran, alt = ""] = parcalar;
    if (["okul", "profilim", "gelisimim", "yol", "ceyrek", "deneme", "degisenler", "karsilastir", "stajlar"].includes(ekran)) return { ekran, alt };
    if (ekran === "okullar") return { ekran, alt: ["garanti", "diger", "yaz", "ulkeler", "istediklerim"].includes(alt) ? alt : "hedef" };
    return { ekran: "bugun", alt: "" };      // boş ya da bilinmeyen adres
  }

  const kaydirma = {};              // her ekran kaldığı yerden açılsın diye
  let acikEkran = null;

  function ciz() {
    cizimBekliyor = false;
    const { ekran, alt } = adresOku();
    const { anahtar: odak, yedek } = document.activeElement?.dataset || {};
    const cizilen = {
      bugun: () => Ekranlar.bugun(u),
      okullar: () => Ekranlar.okullar(u, alt),
      okul: () => Ekranlar.ayrinti(u, alt),
      karsilastir: () => Ekranlar.karsilastir(u),
      stajlar: () => Ekranlar.stajlar(u),
      profilim: () => Ekranlar.profilim(u),
      gelisimim: () => Ekranlar.gelisimim(u),
      yol: () => Ekranlar.yolHaritam(u),
      ceyrek: () => Ekranlar.ceyrekKapat(u, alt),
      deneme: () => Ekranlar.soyleOlursa(u),
      degisenler: () => Ekranlar.degisenler(u),
    }[ekran]();
    bul("ekran").replaceChildren(cizilen);
    document.title = `${cizilen.querySelector("h1")?.textContent || "Master portalı"} | Master portalı`;
    // Ekran yeniden çizilince klavye odağı aynı düğmede kalsın; düğme gittiyse yedeğine geçsin.
    const dugmesi = (ad) => (ad ? bul("ekran").querySelector(`[data-anahtar="${CSS.escape(ad)}"]`) : null);
    (dugmesi(odak) || dugmesi(yedek))?.focus({ preventScroll: true });
    uyarilariCiz();
  }

  function ekraniAc() {
    const { ekran, alt } = adresOku();
    if (ekran === "okullar") u.sonListe = `#okullar/${alt}`;
    if (ekran === "karsilastir") u.sonListe = "#karsilastir";
    for (const sekme of document.querySelectorAll("[data-sekme]")) {
      if (sekme.dataset.sekme === ({ okul: "okullar", karsilastir: "okullar", stajlar: "profilim", ceyrek: "yol", gelisimim: "profilim", degisenler: "bugun" }[ekran] || ekran)) sekme.setAttribute("aria-current", "page");
      else sekme.removeAttribute("aria-current");
    }
    const ilk = acikEkran === null;
    const onceki = acikEkran?.split("/")[0];
    const yer = `${ekran}/${alt}`;
    // Bugün'den açılan ekranın geri bağlantısı Bugün'e döner. Okul ayrıntısından geri gelince bu unutulmaz.
    if (onceki !== "okul") u.gorunum.donus[yer] = onceki === "bugun";
    acikEkran = null;               // çizerken oluşan kaydırma kaydedilmesin
    u.gorunum.yedekAdayi = u.gorunum.tasimaAdayi = null;    // onaylamadığın yedek ya da metin ekran değişince unutulur
    ciz();
    window.scrollTo(0, ekran === "okul" || ekran === "ceyrek" ? 0 : kaydirma[yer] || 0);
    if (yer === "profilim/yedek") document.querySelector(".yedek").scrollIntoView();      // Bugün'deki yedek işi buraya getirir
    acikEkran = yer;
    if (!ilk) bul("ekran").focus({ preventScroll: true });
  }

  /* Kutuya yazıp başka bir düğmeye basınca önce kutu kaydedilir. Ekran o anda yeniden çizilirse basılan düğme
     ortadan kalkar ve tıklama boşa gider. O yüzden çizim, fare ya da Tab tuşu bırakılana kadar bekler. */
  let basili = false;
  let listeAcik = false;            // basılan yer bir seçim listesiyse seçim yapılana kadar da beklenir
  let cizimBekliyor = false;

  function bas(olay) {
    basili = true;
    listeAcik = Boolean(olay.type === "mousedown" && olay.target.closest?.("select"));
  }

  function birak() {
    setTimeout(() => {              // önce tıklama işlensin
      if (listeAcik) return;
      basili = false;
      if (cizimBekliyor) ciz();
    });
  }

  window.addEventListener("mousedown", bas, true);
  window.addEventListener("mouseup", birak, true);
  window.addEventListener("dragend", birak, true);
  window.addEventListener("keyup", birak, true);
  window.addEventListener("keydown", (olay) => {
    if (olay.key === "Tab") bas(olay);
    else if (!olay.target.matches?.("select")) basili = listeAcik = false;
  }, true);
  window.addEventListener("click", (olay) => { if (!olay.target.closest("select")) basili = listeAcik = false; }, true);
  window.addEventListener("change", (olay) => { if (olay.target.matches("select")) basili = listeAcik = false; }, true);

  // ---------------------------------------------------------------- uyarılar

  function uyarilariCiz() {
    const uyarilar = [];
    const gecen = Math.floor((new Date(u.bugun) - new Date(PORTAL.guncellendi)) / GUN);
    if (!kayitTutuluyor) {
      uyarilar.push(["Tarayıcın bu sayfanın kayıt tutmasına izin vermiyor. İşaretlediklerin sayfa kapanınca silinir."]);
    }
    const bozuk = bozukOku();
    if (bozuk) uyarilar.push(bozukParcalari(bozuk));
    if (gecen > 14) {
      const son = `Son güncelleme ${H.tarihYaz(PORTAL.guncellendi)}.`;
      uyarilar.push(u.depo
        ? [`Otomatik güncelleme durmuş. ${son} `, Ekranlar.dis(`${u.depo}/actions`, "GitHub'da yeniden aç")]
        : location.protocol.startsWith("http")
          ? [`Buradaki bilgiler ${gecen} gündür yenilenmedi. ${son} Başvurmadan önce ücret ve tarihleri okulun sayfasından doğrula.`]
          : [`Bu kopya ${gecen} gündür yenilenmedi. ${son} "Portalı güncelle" dosyasına çift tıkla.`]);
    }
    const safari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
    const uygulamaGibi = navigator.standalone || window.matchMedia("(display-mode: standalone)").matches;
    const kayitVar = u.profil.yildiz.length || Object.keys(u.profil.rota).length || u.profil.stajlar.length || u.profil.beceriler.length
      || Object.keys(u.profil.tamam).length || Object.keys(u.profil.kapananlar).length || H.gecerliNot(u.profil);
    if (safari && !uygulamaGibi && kayitVar && u.depo && !u.profil.adimlar["ana-ekran-uyarisi"]) {
      uyarilar.push(["Safari, uzun süre açmadığın sitelerin kayıtlarını silebiliyor. Paylaş'a dokunup Ana Ekrana Ekle'yi seç, "
        + "sonra kayıtlarını Profilim'deki Kayıtlarımı taşı ile oraya geçir. ",
      Ekranlar.dugme("Anladım", () => u.isaretle("ana-ekran-uyarisi"))]);
    }
    bul("uyarilar").replaceChildren(...uyarilar.map((parcalar) => {
      const kutu = document.createElement("p");
      kutu.className = "uyari";
      kutu.append(...parcalar);
      return kutu;
    }));
  }

  // ---------------------------------------------------------------- başlangıç

  if (location.protocol.startsWith("http")) {      // dosyadan açılınca tarayıcı bunu okuyamaz
    const bag = document.createElement("link");
    bag.rel = "manifest";
    bag.href = "manifest.webmanifest";
    document.head.append(bag);
  }
  bul("guncellendi").textContent = `Son güncelleme: ${H.tarihYaz(PORTAL.guncellendi)}.`;
  history.scrollRestoration = "manual";
  window.addEventListener("hashchange", ekraniAc);
  window.addEventListener("scroll", () => { if (acikEkran) kaydirma[acikEkran] = window.scrollY; }, { passive: true });
  window.addEventListener("storage", (olay) => {   // başka sekmede değişen kayıt burada da görünsün
    if (olay.key !== KAYIT) return;
    bozuguAyir(olay.newValue);
    u.profil = H.kayitOku(olay.newValue, PORTAL.yol);
    bul("bildirim").hidden = true;
    ciz();
  });
  u.genis.addEventListener("change", ciz);
  ekraniAc();
})();
