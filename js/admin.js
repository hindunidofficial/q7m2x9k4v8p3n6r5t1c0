(() => {
  "use strict";

  const CONFIG_URL = "../data/forms.json";
  const STORAGE_KEY = `ujianFormsDraft:v1:${window.location.pathname}`;
  const $ = (id) => document.getElementById(id);

  const editor = $("formEditor");
  const titleInput = $("formTitle");
  const idInput = $("formId");
  const urlInput = $("formUrl");
  const cropInput = $("formCrop");
  const activeInput = $("formActive");
  const listElement = $("formsList");
  const errorElement = $("editorError");
  const toastElement = $("toast");

  let forms = [];
  let editingId = null;
  let sourceIsDraft = false;
  let toastTimer = null;

  function notify(message) {
    toastElement.textContent = message;
    toastElement.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastElement.classList.remove("visible"), 2800);
  }

  function setSourceLabel() {
    const badge = $("sourceBadge");
    badge.textContent = sourceIsDraft ? "Draf lokal" : "Versi GitHub";
    badge.classList.toggle("draft", sourceIsDraft);
    $("formCount").textContent = `${forms.length} formulir`;
  }

  function slugify(value) {
    return value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60);
  }

  function validId(value) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  }

  function validFormUrl(value) {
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

  function normalizeForms(data) {
    if (!data || !Array.isArray(data.forms)) {
      throw new Error('Format JSON tidak sesuai. Pastikan terdapat properti "forms" berupa array.');
    }

    const seen = new Set();
    return data.forms.map((item, index) => {
      if (!item || typeof item !== "object") {
        throw new Error(`Data formulir nomor ${index + 1} tidak valid.`);
      }
      const normalized = {
        id: String(item.id || "").trim(),
        title: String(item.title || "").trim(),
        url: String(item.url || "").trim(),
        crop: Number.isFinite(Number(item.crop)) ? Math.min(800, Math.max(0, Math.round(Number(item.crop)))) : 120,
        active: item.active !== false
      };
      if (!validId(normalized.id)) throw new Error(`ID formulir nomor ${index + 1} tidak valid: ${normalized.id || "(kosong)"}.`);
      if (!normalized.title) throw new Error(`Nama formulir nomor ${index + 1} masih kosong.`);
      if (!validFormUrl(normalized.url)) throw new Error(`URL formulir nomor ${index + 1} bukan URL Google Forms viewform yang valid.`);
      if (seen.has(normalized.id)) throw new Error(`ID duplikat ditemukan: ${normalized.id}.`);
      seen.add(normalized.id);
      return normalized;
    });
  }

  function saveDraft() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, forms }));
      sourceIsDraft = true;
      setSourceLabel();
    } catch (error) {
      console.error("Tidak bisa menyimpan draf:", error);
      notify("Draf tidak dapat disimpan di browser ini. Silakan export JSON.");
    }
  }

  async function loadPublishedConfig() {
    const response = await fetch(CONFIG_URL, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    forms = normalizeForms(data);
    sourceIsDraft = false;
  }

  async function initialize() {
    try {
      const savedDraft = localStorage.getItem(STORAGE_KEY);
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          forms = normalizeForms(parsed);
          sourceIsDraft = true;
        } catch (error) {
          console.warn("Draf lokal diabaikan karena tidak valid:", error);
          localStorage.removeItem(STORAGE_KEY);
          await loadPublishedConfig();
        }
      } else {
        await loadPublishedConfig();
      }
    } catch (error) {
      console.error("Gagal memuat konfigurasi:", error);
      forms = [];
      sourceIsDraft = false;
      notify("Gagal membaca forms.json. Periksa file data/forms.json di repository.");
    }
    renderList();
    setSourceLabel();
  }

  function clearEditor() {
    editingId = null;
    editor.reset();
    cropInput.value = "120";
    activeInput.checked = true;
    $("editorHeading").textContent = "Tambah formulir";
    $("saveFormButton").textContent = "Tambah formulir";
    $("cancelEditButton").hidden = true;
    errorElement.hidden = true;
    errorElement.textContent = "";
  }

  function showError(message) {
    errorElement.textContent = message;
    errorElement.hidden = false;
  }

  function makeActionButton(label, className, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `button button-small ${className}`;
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  function renderList() {
    listElement.replaceChildren();
    $("formCount").textContent = `${forms.length} formulir`;

    if (forms.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Belum ada formulir. Tambahkan Google Forms melalui formulir di sebelah kiri.";
      listElement.append(empty);
      return;
    }

    forms.forEach((form) => {
      const card = document.createElement("article");
      card.className = "form-item";

      const top = document.createElement("div");
      top.className = "form-item-top";

      const info = document.createElement("div");
      const heading = document.createElement("h3");
      heading.textContent = form.title;
      const meta = document.createElement("p");
      meta.className = "form-meta";
      meta.textContent = `ID: ${form.id} · Potong: ${form.crop}px`;
      info.append(heading, meta);

      const status = document.createElement("span");
      status.className = `item-status${form.active ? "" : " inactive"}`;
      status.textContent = form.active ? "Aktif" : "Nonaktif";
      top.append(info, status);

      const actions = document.createElement("div");
      actions.className = "form-item-actions";
      actions.append(
        makeActionButton("Edit", "button-secondary", () => beginEdit(form.id)),
        makeActionButton("Salin URL", "button-secondary", () => copyParticipantUrl(form.id)),
        makeActionButton("Hapus", "button-danger", () => removeForm(form.id))
      );

      card.append(top, actions);
      listElement.append(card);
    });
  }

  function beginEdit(id) {
    const form = forms.find((item) => item.id === id);
    if (!form) return;
    editingId = id;
    titleInput.value = form.title;
    idInput.value = form.id;
    urlInput.value = form.url;
    cropInput.value = String(form.crop);
    activeInput.checked = form.active;
    $("editorHeading").textContent = "Edit formulir";
    $("saveFormButton").textContent = "Simpan perubahan";
    $("cancelEditButton").hidden = false;
    errorElement.hidden = true;
    titleInput.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function removeForm(id) {
    const form = forms.find((item) => item.id === id);
    if (!form || !window.confirm(`Hapus "${form.title}" dari konfigurasi?`)) return;
    forms = forms.filter((item) => item.id !== id);
    if (editingId === id) clearEditor();
    saveDraft();
    renderList();
    notify("Formulir dihapus dari draf. Export JSON untuk menerbitkan perubahan.");
  }

  async function copyText(value) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) throw new Error("Clipboard tidak tersedia");
  }

  async function copyParticipantUrl(id) {
    const baseUrl = new URL("../", window.location.href);
    baseUrl.searchParams.set("id", id);
    try {
      await copyText(baseUrl.toString());
      notify("URL peserta berhasil disalin.");
    } catch {
      notify(`URL peserta: ${baseUrl.toString()}`);
    }
  }

  function exportJson() {
    const payload = {
      version: 1,
      forms: forms.map(({ id, title, url, crop, active }) => ({ id, title, url, crop, active }))
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "forms.json";
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
    notify("forms.json berhasil diekspor. Unggah untuk mengganti data/forms.json di GitHub.");
  }

  async function importJson(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      forms = normalizeForms(parsed);
      saveDraft();
      clearEditor();
      renderList();
      notify("Konfigurasi berhasil diimpor sebagai draf lokal.");
    } catch (error) {
      showError(error.message || "File JSON tidak dapat dibaca.");
      notify("Import gagal. Periksa format file JSON.");
    }
  }

  titleInput.addEventListener("input", () => {
    if (!editingId && !idInput.dataset.touched) idInput.value = slugify(titleInput.value);
  });
  idInput.addEventListener("input", () => { idInput.dataset.touched = "true"; });
  $("resetFormButton").addEventListener("click", () => {
    window.setTimeout(() => {
      editingId = null;
      $("editorHeading").textContent = "Tambah formulir";
      $("saveFormButton").textContent = "Tambah formulir";
      $("cancelEditButton").hidden = true;
      idInput.dataset.touched = "";
      errorElement.hidden = true;
    }, 0);
  });
  $("cancelEditButton").addEventListener("click", clearEditor);

  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    errorElement.hidden = true;

    const item = {
      id: idInput.value.trim(),
      title: titleInput.value.trim(),
      url: urlInput.value.trim(),
      crop: Number(cropInput.value),
      active: activeInput.checked
    };

    if (!item.title) return showError("Nama ujian wajib diisi.");
    if (!validId(item.id)) return showError("ID harus berisi huruf kecil, angka, dan tanda hubung. Contoh: ujian-matematika.");
    if (forms.some((form) => form.id === item.id && form.id !== editingId)) return showError("ID tersebut sudah digunakan. Pilih ID yang berbeda.");
    if (!validFormUrl(item.url)) return showError("Masukkan URL responden Google Forms dari forms.gle/ atau docs.google.com/forms/. Jangan gunakan URL editor /edit.");
    if (!Number.isInteger(item.crop) || item.crop < 0 || item.crop > 800) return showError("Nilai potong harus berupa bilangan bulat antara 0 sampai 800 px.");

    if (editingId) {
      forms = forms.map((form) => form.id === editingId ? item : form);
      notify("Perubahan disimpan sebagai draf lokal.");
    } else {
      forms.push(item);
      notify("Formulir ditambahkan ke draf lokal.");
    }

    saveDraft();
    clearEditor();
    idInput.dataset.touched = "";
    renderList();
  });

  $("exportButton").addEventListener("click", exportJson);
  $("importButton").addEventListener("click", () => $("importInput").click());
  $("importInput").addEventListener("change", (event) => {
    importJson(event.target.files && event.target.files[0]);
    event.target.value = "";
  });
  $("reloadButton").addEventListener("click", async () => {
    if (sourceIsDraft && !window.confirm("Buang draf lokal dan muat ulang konfigurasi yang saat ini ada di GitHub?")) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      await loadPublishedConfig();
      clearEditor();
      renderList();
      setSourceLabel();
      notify("Konfigurasi versi GitHub berhasil dimuat ulang.");
    } catch (error) {
      notify("Gagal memuat versi GitHub. Draf lokal tidak diubah.");
      console.error(error);
    }
  });

  initialize();
})();
