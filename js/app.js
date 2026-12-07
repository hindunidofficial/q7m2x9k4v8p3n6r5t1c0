(() => {
  "use strict";

  const app = document.getElementById("app");

  function showMessage(title, detail) {
    app.replaceChildren();
    const section = document.createElement("section");
    section.className = "message-card";

    const eyebrow = document.createElement("p");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = "HALAMAN UJIAN";

    const heading = document.createElement("h1");
    heading.textContent = title;

    const paragraph = document.createElement("p");
    paragraph.textContent = detail;

    section.append(eyebrow, heading, paragraph);
    app.append(section);
  }

  function isValidGoogleFormsUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:") return false;

      const isShortLink = url.hostname === "forms.gle" &&
        /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
      const isStandardLink = url.hostname === "docs.google.com" &&
        url.pathname.includes("/forms/") &&
        !url.pathname.endsWith("/edit");

      return isShortLink || isStandardLink;
    } catch {
      return false;
    }
  }

  async function start() {
    const formId = new URLSearchParams(window.location.search).get("id");
    if (!formId) {
      showMessage("Formulir tidak ditemukan", "Alamat ini belum memiliki ID ujian. Periksa kembali tautan yang diberikan panitia.");
      return;
    }

    let config;
    try {
      const response = await fetch("./data/forms.json", { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      config = await response.json();
    } catch (error) {
      console.error("Gagal memuat forms.json:", error);
      showMessage("Formulir belum dapat dimuat", "Konfigurasi ujian tidak bisa diakses. Silakan hubungi panitia.");
      return;
    }

    const forms = Array.isArray(config.forms) ? config.forms : [];
    const form = forms.find((item) => item && item.id === formId);

    if (!form || form.active === false) {
      showMessage("Ujian tidak tersedia", "Formulir tidak ditemukan atau sedang dinonaktifkan. Silakan hubungi panitia.");
      return;
    }

    if (!isValidGoogleFormsUrl(form.url)) {
      showMessage("Tautan formulir tidak valid", "Panitia perlu memeriksa konfigurasi Google Forms untuk ujian ini.");
      return;
    }

    const crop = Number.isFinite(Number(form.crop))
      ? Math.min(800, Math.max(0, Math.round(Number(form.crop))))
      : 120;

    const formUrl = new URL(form.url);
    // URL docs.google.com dapat langsung diberi mode embed.
    // forms.gle adalah short link yang akan mengalihkan iframe ke URL formulir;
    // biarkan URL pendek tetap utuh agar parameter/identitas redirect Google tidak berubah.
    if (formUrl.hostname === "docs.google.com") {
      formUrl.searchParams.set("embedded", "true");
    }

    document.title = typeof form.title === "string" && form.title.trim()
      ? form.title.trim()
      : "Ujian";

    app.replaceChildren();
    const iframe = document.createElement("iframe");
    iframe.className = "exam-frame";
    iframe.title = document.title;
    iframe.src = formUrl.toString();
    iframe.allow = "fullscreen";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.style.setProperty("--crop", `${crop}px`);
    app.append(iframe);
  }

  start();
})();
