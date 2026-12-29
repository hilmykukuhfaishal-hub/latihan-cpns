/* Halaman pembahasan soal — memakai data cadangan 109 soal dan (bila tersedia)
 * data live di ../../CPNS/contoh soal/. Tema mengikuti css/style.css. */
(function () {
  "use strict";

  var CATEGORIES = [
    { id: "twk", label: "TWK", name: "Tes Wawasan Kebangsaan", type: "PG", file: "TWK2" },
    { id: "tiu", label: "TIU", name: "Tes Intelegensi Umum", type: "PG", file: "TIU2" },
    { id: "tkp", label: "TKP", name: "Tes Karakteristik Pribadi", type: "TKP", file: "TKP2" }
  ];
  var CAT_INDEX = { twk: 0, tiu: 1, tkp: 2 };
  var catById = {};
  CATEGORIES.forEach(function (c) { catById[c.id] = c; });

  var BANKS = [
    { id: "skd1", label: "SKD 1", files: { twk: "SKD 1/TWK", tiu: "SKD 1/TIU", tkp: "SKD 1/TKP" } },
    { id: "skd2", label: "SKD 2", files: { twk: "SKD 2/TWK2", tiu: "SKD 2/TIU2", tkp: "SKD 2/TKP2" } }
  ];
  var bankById = {};
  var bankIndex = {};
  BANKS.forEach(function (bank, index) {
    bankById[bank.id] = bank;
    bankIndex[bank.id] = index;
  });

  var CPNS_SOURCE_BASES = (function () {
    var bases = [];
    var configured = window.CPNS_SOURCE_BASE ||
      (typeof new URLSearchParams === "function" ? new URLSearchParams(window.location.search).get("source") : "") ||
      "";
    if (configured) bases.push(String(configured).replace(/\/?$/, "/"));
    ["../../CPNS/contoh soal/", "../../contoh soal/", "../CPNS/contoh soal/", "../contoh soal/", "CPNS/contoh soal/", "/CPNS/contoh soal/"].forEach(function (base) {
      if (bases.indexOf(base) === -1) bases.push(base);
    });
    return bases;
  })();

  function fetchFirstJson(urls) {
    var index = 0;
    function next() {
      if (index >= urls.length) {
        return Promise.reject(new Error("Semua sumber referensi tidak dapat diakses"));
      }
      var url = urls[index++];
      return fetch(url, { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status + " - " + url);
        return r.json();
      }).catch(function () {
        return next();
      });
    }
    return next();
  }

  function fetchJsonAny(relativePath) {
    return fetchFirstJson(CPNS_SOURCE_BASES.map(function (base) {
      return base + relativePath;
    }));
  }

  var all = [];
  var byId = {};
  var state = {
    question: null,
    jawaban: null,
    tampil: true,
    modalFilter: "semua"
  };

  var pickerView = document.getElementById("pickerView");
  var detailView = document.getElementById("detailView");
  var detailContent = document.getElementById("detailContent");
  var detailError = document.getElementById("detailError");
  var pembahasanMeta = document.getElementById("pembahasanMeta");
  var soalTipe = document.getElementById("soalTipe");
  var soalText = document.getElementById("soalText");
  var pilihanList = document.getElementById("pilihanList");
  var jawabanAnda = document.getElementById("jawabanAnda");
  var skorBadge = document.getElementById("skorBadge");
  var soalImages = document.getElementById("soalImages");
  var kunciBadge = document.getElementById("kunciBadge");
  var pembahasanText = document.getElementById("pembahasanText");
  var pembahasanImages = document.getElementById("pembahasanImages");
  var btnPrev = document.getElementById("btnPrev");
  var btnNext = document.getElementById("btnNext");
  var btnSembunyikan = document.getElementById("btnSembunyikan");
  var btnDaftar = document.getElementById("btnDaftar");
  var btnKirimUlang = document.getElementById("btnKirimUlang");
  var btnSalin = document.getElementById("btnSalin");
  var btnTanyaAI = document.getElementById("btnTanyaAI");
  var modal = document.getElementById("daftarModal");
  var modalFilters = document.getElementById("modalFilters");
  var modalGrid = document.getElementById("modalGrid");
  var btnCloseDaftar = document.getElementById("btnCloseDaftar");

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function asArray(value) {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  }

  function letterFor(index) {
    return String.fromCharCode(65 + index);
  }

  function parseImages(value) {
    if (!value) return [];
    var items = Array.isArray(value) ? value : [value];
    var urls = [];
    items.forEach(function (item) {
      if (Array.isArray(item)) {
        parseImages(item).forEach(function (u) { urls.push(u); });
        return;
      }
      if (typeof item !== "string") return;
      var s = item.trim();
      if (!s) return;
      if (/^https?:\/\//i.test(s)) { urls.push(s); return; }
      if (s.charAt(0) === "[") {
        var found = s.match(/https?:\/\/[^\s'"\\]+/gi);
        if (found) found.forEach(function (u) { urls.push(u); });
      }
    });
    return urls.filter(function (u, i) { return urls.indexOf(u) === i; });
  }

  function hasImageOptions(q) {
    var letters = ["a", "b", "c", "d", "e"];
    return (q.pilihan || []).some(function (opt) {
      return letters.some(function (letter) {
        return String(opt).trim().toLowerCase() === "gambar " + letter;
      });
    });
  }

  function optionImages(q) {
    if (!hasImageOptions(q)) return [];
    return parseImages(q.gambar_pilihan || q.gambar);
  }

  function stemImages(q) {
    var stem = parseImages(q.gambar_soal);
    if (stem.length) return stem;
    if (hasImageOptions(q)) return [];
    return parseImages(q.gambar);
  }

  function optionImageMarkup(q, index) {
    var imgs = optionImages(q);
    if (!imgs[index]) return "";
    return '<img class="option-image" src="' + esc(imgs[index]) + '" alt="" loading="eager" onerror="this.remove()">';
  }

  function renderImages(container, urls, eager) {
    container.innerHTML = "";
    parseImages(urls).forEach(function (src) {
      var img = document.createElement("img");
      img.src = src;
      img.alt = "";
      img.loading = eager ? "eager" : "lazy";
      img.onerror = function () {
        if (img.parentNode) img.parentNode.removeChild(img);
      };
      container.appendChild(img);
    });
  }

  function normalize(q, catId, bankId) {
    var cat = catById[catId];
    var bank = bankById[bankId] || bankById.skd1;
    var correct = Number(q.jawaban_benar);
    var weights = Array.isArray(q.skor_opsi) ? q.skor_opsi.map(Number) : null;
    return {
      id: Number(q.id),
      kategori: catId,
      bank: bank.id,
      bankLabel: bank.label,
      key: bank.id + ":" + Number(q.id),
      catIndex: CAT_INDEX[catId],
      labelKategori: cat.label,
      namaKategori: cat.name,
      tipe: cat.type,
      pertanyaan: String(q.pertanyaan || ""),
      pilihan: asArray(q.pilihan).map(function (x) { return String(x); }),
      jawaban_benar: correct > 0 ? correct : 1,
      skor_opsi: weights,
      pembahasan: String(q.pembahasan || ""),
      gambar_soal: stemImages(q),
      gambar_pilihan: optionImages(q),
      gambar_pembahasan: parseImages(q.gambar_pembahasan)
    };
  }

  function sortAll() {
    all.sort(function (a, b) {
      return (bankIndex[a.bank] - bankIndex[b.bank]) ||
        (a.catIndex - b.catIndex) ||
        (a.id - b.id);
    });
    byId = {};
    all.forEach(function (q) { byId[q.key] = q; });
  }

  function buildFromSnapshot() {
    all = [];
    BANKS.forEach(function (bank) {
      CATEGORIES.forEach(function (c) {
        var snapshot = window.SOAL_SNAPSHOT || {};
        var source = (snapshot[bank.id] && snapshot[bank.id][c.id]) || [];
        source.forEach(function (q) { all.push(normalize(q, c.id, bank.id)); });
      });
    });
    sortAll();
  }

  function loadLive(catId, bankId) {
    var bank = bankById[bankId] || bankById.skd1;
    return fetchJsonAny(bank.files[catId] + ".json")
      .then(function (data) {
        return (data && data.data) || [];
      })
      .catch(function () {
        return null;
      });
  }

  function ensureSkd2TwkExtra() {
    var has = all.some(function (q) {
      return q.bank === "skd2" && q.kategori === "twk" && Number(q.id) === 8;
    });
    if (has) return;
    var snapshot = window.SOAL_SNAPSHOT || {};
    var source = (snapshot.skd2 && snapshot.skd2.twk) || [];
    var raw = source.find(function (q) { return Number(q.id) === 8; });
    if (raw) {
      all.push(normalize(raw, "twk", "skd2"));
      sortAll();
    }
  }

  function mergeLive() {
    var tasks = [];
    BANKS.forEach(function (bank) {
      CATEGORIES.forEach(function (c) {
        tasks.push(loadLive(c.id, bank.id).then(function (live) {
          if (!live || !live.length) return;
          var liveQuestions = live.map(function (q) { return normalize(q, c.id, bank.id); });
          all = all.filter(function (q) {
            return !(q.bank === bank.id && q.kategori === c.id);
          }).concat(liveQuestions);
          sortAll();
        }));
      });
    });
    return Promise.all(tasks).then(ensureSkd2TwkExtra);
  }

  function answerLetter(q) {
    var index = q.jawaban_benar - 1;
    if (q.kategori === "tkp" && q.skor_opsi) {
      var best = q.skor_opsi.indexOf(5);
      if (best >= 0) index = best;
    }
    return letterFor(index);
  }

  function chip(label, value) {
    return '<span class="pb-chip">' + esc(label) + ': <strong>' + esc(value) + "</strong></span>";
  }

  function renderMeta(q) {
    var status;
    if (state.jawaban == null) {
      status = "Belum dijawab";
    } else if (q.kategori === "tkp") {
      status = "Skor " + q.skor_opsi[state.jawaban - 1] + "/5";
    } else {
      status = state.jawaban === q.jawaban_benar ? "Benar +5" : "Salah +0";
    }

    var bits = [
      chip("Bank", q.bankLabel),
      chip("Tipe Soal", q.namaKategori),
      chip("Nomor Soal", q.id + (q.kategori === "tkp" ? " · TKP" : " · PG")),
      chip("Kategori", q.labelKategori),
      chip("Status jawaban", status)
    ];
    if (q.kategori === "tkp") bits.push(chip("Bobot", "1–5 per opsi"));
    pembahasanMeta.innerHTML = bits.join("");
  }

  function renderSoal(q) {
    var correctIndex = q.jawaban_benar - 1;
    var optImgs = optionImages(q);
    soalTipe.textContent = q.tipe;
    soalText.textContent = q.pertanyaan;

    var html = q.pilihan.map(function (text, i) {
      var isCorrect = state.tampil && i === correctIndex;
      var isWrong = state.tampil && state.jawaban === i + 1 && i !== correctIndex;
      var isChosen = state.jawaban === i + 1;
      var cls = "pilihan";
      if (isCorrect) cls += " is-correct";
      if (isWrong) cls += " is-wrong";
      if (isChosen) cls += " is-chosen";
      var tag = "";
      if (state.tampil) {
        if (isCorrect) tag = '<span class="pb-tag pb-tag-correct">Kunci</span>';
        else if (isWrong) tag = '<span class="pb-tag pb-tag-wrong">Salah</span>';
      }
      return '<div class="' + cls + '">' +
        '<span class="pilihan-letter">' + letterFor(i) + "</span>" +
        '<span class="pilihan-text">' + esc(text) + optionImageMarkup(q, i) + "</span>" +
        tag +
        "</div>";
    }).join("");

    if (q.kategori === "tkp" && q.skor_opsi) {
      html += '<div class="pb-weights">' +
        q.skor_opsi.map(function (weight, i) {
          var cls = "pb-weight";
          if (state.tampil) {
            if (state.jawaban === i + 1) cls += " is-your";
            if (i === correctIndex) cls += " is-best";
          }
          return '<span class="' + cls + '">' + letterFor(i) + " " + weight + "</span>";
        }).join("") +
        "</div>";
    }
    pilihanList.innerHTML = html;

    if (state.jawaban == null) {
      jawabanAnda.innerHTML = "<strong>Jawaban Anda:</strong> Belum dijawab";
    } else {
      var chosen = q.pilihan[state.jawaban - 1] || "";
      var extra = q.kategori === "tkp"
        ? ' <span class="muted">(skor ' + q.skor_opsi[state.jawaban - 1] + "/5)</span>"
        : ' <span class="muted">(' + (state.jawaban === q.jawaban_benar ? "benar" : "salah") + ")</span>";
      jawabanAnda.innerHTML = "<strong>Jawaban Anda:</strong> " + esc(chosen) + extra;
    }

    var score = "";
    var scoreClass = "skor-badge is-neutral";
    if (state.jawaban == null) {
      score = q.kategori === "tkp" ? "Skor 0/5 — belum dijawab" : "Belum dijawab — 0 poin";
    } else if (q.kategori === "tkp") {
      var weight = q.skor_opsi[state.jawaban - 1];
      score = "Skor " + weight + "/5";
      scoreClass = "skor-badge " + (weight === 5 ? "is-good" : (weight > 0 ? "is-neutral" : "is-bad"));
    } else {
      score = state.jawaban === q.jawaban_benar ? "Benar +5" : "Salah +0";
      scoreClass = "skor-badge " + (state.jawaban === q.jawaban_benar ? "is-good" : "is-bad");
    }
    skorBadge.className = scoreClass;
    skorBadge.textContent = score;

    renderImages(soalImages, q.gambar_soal, true);
  }

  function renderPembahasan(q) {
    var letter = letterFor(q.jawaban_benar - 1);
    kunciBadge.textContent = q.kategori === "tkp"
      ? "Opsi terbaik: " + letter
      : "Kunci: " + letter;
    pembahasanText.textContent = q.pembahasan || "Belum ada pembahasan untuk soal ini.";
    renderImages(pembahasanImages, q.gambar_pembahasan);
  }

  function setNav(button, target, label) {
    if (!target) {
      button.href = "#";
      button.setAttribute("aria-disabled", "true");
      button.style.pointerEvents = "none";
      button.style.opacity = "0.55";
      button.textContent = (button === btnPrev ? "← " : "") + label;
      return;
    }
    button.href = "?bank=" + encodeURIComponent(target.bank) + "&id=" + target.id + (state.tampil ? "" : "&tampil=0");
    button.removeAttribute("aria-disabled");
    button.style.pointerEvents = "auto";
    button.style.opacity = "1";
    button.textContent = (button === btnPrev ? "← " : "") + label + " (Soal " + target.id + ")" + (button === btnNext ? " →" : "");
  }

  function renderNav(q) {
    var list = all.filter(function (x) {
      return x.bank === q.bank && x.kategori === q.kategori;
    }).sort(function (a, b) { return a.id - b.id; });
    var index = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === q.id) { index = i; break; }
    }
    setNav(btnPrev, index > 0 ? list[index - 1] : null, "Sebelumnya");
    setNav(btnNext, index >= 0 && index < list.length - 1 ? list[index + 1] : null, "Selanjutnya");
  }

  function syncUrl(q) {
    var params = new URLSearchParams();
    params.set("bank", q.bank);
    params.set("id", String(q.id));
    if (state.jawaban != null) params.set("jawaban", String(state.jawaban));
    if (!state.tampil) params.set("tampil", "0");
    try {
      history.replaceState(null, "", "?" + params.toString());
    } catch (error) {
      // Mode file:// tertentu membatasi replaceState; halaman tetap berjalan.
    }
  }

  function showDetail(q) {
    state.question = q;
    pickerView.classList.add("hidden");
    detailView.classList.remove("hidden");
    detailError.classList.add("hidden");
    detailContent.classList.remove("hidden");
    detailView.classList.toggle("pb-hidden", !state.tampil);
    btnSembunyikan.textContent = state.tampil ? "Sembunyikan Pembahasan" : "Tampilkan Pembahasan";
    document.title = "Soal " + q.id + " — Pembahasan " + q.bankLabel;
    renderMeta(q);
    renderSoal(q);
    renderPembahasan(q);
    renderNav(q);
    syncUrl(q);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderQuestion(q, jawaban, tampil) {
    if (jawaban !== undefined) state.jawaban = jawaban;
    if (tampil !== undefined) state.tampil = tampil;
    showDetail(q);
  }

  function showPicker(message) {
    if (modal && !modal.hidden) closeDaftar();
    detailView.classList.add("hidden");
    pickerView.classList.remove("hidden");
    if (message) showToast(message);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function parseFilter(filter) {
    if (!filter || filter === "semua") return { bank: null, cat: null };
    var parts = String(filter).split(":");
    return { bank: parts[0] || null, cat: parts[1] || null };
  }

  function renderModalFilters() {
    var filters = [{ id: "semua", label: "Semua" }];
    BANKS.forEach(function (bank) {
      CATEGORIES.forEach(function (c) {
        filters.push({ id: bank.id + ":" + c.id, label: bank.label + " · " + c.label });
      });
    });
    modalFilters.innerHTML = filters.map(function (f) {
      return '<button class="pb-filter' + (state.modalFilter === f.id ? " is-active" : "") +
        '" data-filter="' + f.id + '">' + esc(f.label) + "</button>";
    }).join("");
  }

  function renderModalGrid() {
    var filter = parseFilter(state.modalFilter);
    var list = all.filter(function (q) {
      return (!filter.bank || q.bank === filter.bank) &&
        (!filter.cat || q.kategori === filter.cat);
    });
    if (!list.length) {
      modalGrid.innerHTML = '<div class="pb-placeholder">Tidak ada soal untuk filter ini.</div>';
      return;
    }
    modalGrid.innerHTML = list.map(function (q) {
      var current = state.question && q.key === state.question.key;
      return '<button class="pb-daftar-item' + (current ? " is-current" : "") + '" data-key="' + esc(q.key) + '">' +
        '<span class="num">' + q.id + '</span><span class="ans">' + answerLetter(q) + "</span>" +
        '<span class="cat">' + esc(q.bankLabel + " · " + q.labelKategori) +
        (q.kategori === "tkp" ? " · bobot 1–5" : " · PG") + "</span>" +
        "</button>";
    }).join("");
  }

  function openDaftar(bank, cat) {
    state.modalFilter = bank && cat ? bank + ":" + cat : (bank || "semua");
    renderModalFilters();
    renderModalGrid();
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeDaftar() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  var toastTimer = null;
  function showToast(message) {
    var toast = document.getElementById("pbToast");
    toast.textContent = message;
    toast.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove("is-show");
    }, 2800);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (error) {
        ok = false;
      }
      document.body.removeChild(area);
      if (ok) resolve();
      else reject(new Error("Gagal menyalin."));
    });
  }

  function buildText(q, includePembahasan) {
    var lines = ["Soal " + q.id + " — " + q.bankLabel + " · " + q.labelKategori, "", q.pertanyaan, ""];
    q.pilihan.forEach(function (text, i) {
      lines.push(letterFor(i) + ". " + text);
    });
    lines.push("", "Jawaban: " + answerLetter(q) + (q.kategori === "tkp" ? " (bobot 5)" : ""));
    if (includePembahasan) {
      lines.push("", "Pembahasan:", q.pembahasan || "Belum ada pembahasan.");
    }
    return lines.join("\n");
  }

  function bindEvents() {
    Array.prototype.forEach.call(document.querySelectorAll(".picker-card"), function (button) {
      button.addEventListener("click", function () {
        openDaftar(button.getAttribute("data-bank"), button.getAttribute("data-cat"));
      });
    });

    btnDaftar.addEventListener("click", function () {
      openDaftar(
        state.question ? state.question.bank : null,
        state.question ? state.question.kategori : null
      );
    });
    btnCloseDaftar.addEventListener("click", closeDaftar);
    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeDaftar();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !modal.hidden) closeDaftar();
    });

    modalFilters.addEventListener("click", function (event) {
      var button = event.target.closest ? event.target.closest(".pb-filter") : null;
      if (!button) return;
      state.modalFilter = button.getAttribute("data-filter");
      renderModalFilters();
      renderModalGrid();
    });

    modalGrid.addEventListener("click", function (event) {
      var button = event.target.closest ? event.target.closest(".pb-daftar-item") : null;
      if (!button) return;
      var q = byId[button.getAttribute("data-key")];
      if (!q) return;
      closeDaftar();
      renderQuestion(q, null, state.tampil);
    });

    btnSembunyikan.addEventListener("click", function () {
      if (!state.question) return;
      state.tampil = !state.tampil;
      detailView.classList.toggle("pb-hidden", !state.tampil);
      btnSembunyikan.textContent = state.tampil ? "Sembunyikan Pembahasan" : "Tampilkan Pembahasan";
      renderSoal(state.question);
      renderPembahasan(state.question);
      renderNav(state.question);
      syncUrl(state.question);
    });

    btnKirimUlang.addEventListener("click", function () {
      window.location.reload();
    });

    btnSalin.addEventListener("click", function () {
      if (!state.question) return;
      copyText(buildText(state.question, true))
        .then(function () { showToast("Soal dan pembahasan disalin."); })
        .catch(function () { showToast("Gagal menyalin. Salin manual dari halaman ini."); });
    });

    btnTanyaAI.addEventListener("click", function () {
      if (!state.question) return;
      copyText(buildText(state.question, false))
        .then(function () { showToast("Soal disalin. Tempel ke AI favorit Anda."); })
        .catch(function () { showToast("Gagal menyalin soal."); });
    });
  }

  function init() {
    buildFromSnapshot();
    bindEvents();

    var params = new URLSearchParams(window.location.search);
    var bankId = params.get("bank") || "skd1";
    if (!bankById[bankId]) bankId = "skd1";
    var id = Number(params.get("id") || params.get("no") || params.get("q") || 0);
    var jawaban = Number(params.get("jawaban") || 0);
    state.jawaban = jawaban >= 1 && jawaban <= 5 ? jawaban : null;
    state.tampil = params.get("tampil") !== "0";
    var questionKey = bankId + ":" + id;
    state.question = id && byId[questionKey] ? byId[questionKey] : null;

    if (state.question) {
      renderQuestion(state.question, state.jawaban, state.tampil);
    } else if (id) {
      showPicker("Soal tidak ditemukan. Pilih soal lain.");
    } else {
      showPicker("");
    }

    mergeLive().then(function () {
      if (!id) return;
      var fresh = byId[questionKey];
      if (fresh) {
        renderQuestion(fresh, state.jawaban, state.tampil);
      } else if (state.question) {
        showPicker("Soal tidak ditemukan. Pilih soal lain.");
      }
    }).catch(function () {
      // Snapshot cadangan sudah cukup; jangan tutup halaman jika fetch gagal.
    });
  }

  init();
})();