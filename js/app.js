/* Latihan CPNS Versi 2 — logika aplikasi
 * - Memuat 5 konfigurasi quiz dari quizzes/*.json (fallback: js/quiz-configs.fallback.js)
  * - Memuat bank soal dari ../../CPNS/contoh soal/*.json (fallback: js/soal.fallback.js)
  * - Latihan 5 soal per sesi, nomor soal 1–5, timer, auto-save, review + pembahasan.
  * - SKD 2: ujian penuh 110 soal (30 TWK, 35 TIU, 45 TKP) dalam 100 menit.
   * - SKD 1/SKD 2: latihan 5 soal per jenis + ujian penuh; gabungan 220 soal.
   */
  (function () {
    "use strict";

    var CONFIGS_FALLBACK = window.QUIZ_CONFIGS_FALLBACK || [];
    var SOAL_SNAPSHOT = window.SOAL_SNAPSHOT || {};
    var QUIZ_IDS = ["twk-1", "tiu-1", "tkp-1", "tkp-2", "skd-2", "skd-1-latihan", "skd-2-latihan", "skd-1", "gabungan-skd"];

    var LS = {
      attempt: function (id) { return "latihanCpnsV2.attempt." + id; },
      best: "latihanCpnsV2.best",
      history: "latihanCpnsV2.history"
    };

    var state = {
      configs: [],
      bank: { twk: [], tiu: [], tkp: [] },
      bankSkd1: { twk: [], tiu: [], tkp: [] },
      bankSkd2: { twk: [], tiu: [], tkp: [] },
      bankGabungan: { twk: [], tiu: [], tkp: [] },
      extraBank: { twk: [] },
      quiz: null,
    questions: [],
    answers: [],
    current: 0,
    deadline: 0,
    startedAt: 0,
    timerId: null,
    submitted: false,
    view: "home"
  };

  // ============ UTIL ============
  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function nl2br(value) {
    return escapeHtml(value).replace(/\r?\n/g, "<br>");
  }

  function letterFor(index) {
    return String.fromCharCode(65 + (index % 26));
  }

  function shuffle(array) {
    var arr = array.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j;
      if (window.crypto && window.crypto.getRandomValues) {
        var buf = new Uint32Array(1);
        window.crypto.getRandomValues(buf);
        j = buf[0] % (i + 1);
      } else {
        j = Math.floor(Math.random() * (i + 1));
      }
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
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
    return '<img class="option-image" src="' + escapeHtml(imgs[index]) + '" alt="" loading="eager" onerror="this.remove()">';
  }

  function formatTime(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function formatDuration(seconds) {
    var s = Math.max(0, Math.floor(seconds));
    if (s < 60) return s + " detik";
    var m = Math.floor(s / 60);
    var r = s % 60;
    if (m < 60) return r > 0 ? m + " menit " + r + " detik" : m + " menit";
    var h = Math.floor(m / 60);
    m = m % 60;
    return r > 0 ? h + " jam " + m + " menit " + r + " detik" : h + " jam " + m + " menit";
  }

  function isValidQuestion(q) {
    return !!q
      && typeof q.pertanyaan === "string" && q.pertanyaan.trim().length > 0
      && Array.isArray(q.pilihan) && q.pilihan.length >= 2
      && q.jawaban_benar !== undefined && q.jawaban_benar !== null && q.jawaban_benar !== "";
  }

  function correctIndex(q) {
    var n = Number(q.jawaban_benar);
    if (!isFinite(n)) return -1;
    n = Math.floor(n) - 1; // data 1-based
    return (n >= 0 && n < q.pilihan.length) ? n : -1;
  }

  // ============ STORAGE ============
  function getAttempt(id) {
    try {
      var raw = localStorage.getItem(LS.attempt(id));
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function saveAttempt() {
    if (!state.quiz) return;
    var data = {
      quizId: state.quiz.id,
      nama: state.quiz.nama,
      kategori: state.quiz.kategori,
      questionIds: state.questions.map(function (q) { return q.id; }),
      answers: state.answers.slice(),
      current: state.current,
      deadline: state.deadline,
      startedAt: state.startedAt || Date.now()
    };
    try { localStorage.setItem(LS.attempt(state.quiz.id), JSON.stringify(data)); } catch (e) {}
  }

  function removeAttempt(id) {
    try { localStorage.removeItem(LS.attempt(id)); } catch (e) {}
  }

  function getBest(id) {
    try {
      var all = JSON.parse(localStorage.getItem(LS.best) || "{}");
      return all && all[id] ? all[id] : null;
    } catch (e) { return null; }
  }

  function saveBest(result) {
    try {
      var all = JSON.parse(localStorage.getItem(LS.best) || "{}") || {};
      var prev = all[state.quiz.id];
      if (!prev || result.score > prev.score) {
        all[state.quiz.id] = {
          score: result.score,
          max: result.max,
          correct: result.correctCount,
          total: result.results.length,
          date: Date.now()
        };
        localStorage.setItem(LS.best, JSON.stringify(all));
      }
    } catch (e) {}
  }

  function saveHistory(result) {
    if (!state.quiz) return;
    try {
      var all = JSON.parse(localStorage.getItem(LS.history) || "[]");
      if (!Array.isArray(all)) all = [];
      all.push({
        id: state.quiz.id,
        nama: state.quiz.nama,
        kategori: state.quiz.kategori,
        bank: state.quiz.bank || "",
        score: result.score,
        max: result.max,
        correct: result.correctCount,
        wrong: result.wrongCount,
        total: result.results.length,
        duration: result.duration || 0,
        timeUp: !!result.timeUp,
        date: Date.now()
      });
      if (all.length > 500) all = all.slice(-500);
      localStorage.setItem(LS.history, JSON.stringify(all));
    } catch (e) {}
  }

  // ============ LOADING ============
  function fetchJson(url) {
    return fetch(url, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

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

  function loadConfigs() {
      var files = QUIZ_IDS.map(function (id) { return "quizzes/" + id + ".json"; });
      return Promise.all(files.map(fetchJson)).then(function (loaded) {
        if (loaded.length === QUIZ_IDS.length && loaded.every(function (c) { return c && c.id && c.kategori; })) return loaded;
        throw new Error("Konfigurasi tidak lengkap");
      }).catch(function () {
        return CONFIGS_FALLBACK.slice();
      });
    }

    function prefixQuestions(list, prefix) {
          return (list || []).filter(isValidQuestion).map(function (q) {
            var copy = {};
            Object.keys(q).forEach(function (k) { copy[k] = q[k]; });
            copy.id = prefix + q.id;
            copy.sourceId = q.id;
            return copy;
          });
        }

        function makeBankSkd2(newData, extra) {
          var twk = (newData.twk || []).slice();
          (extra.twk || []).forEach(function (q) {
            if (!twk.some(function (x) { return String(x.id) === String(q.id); })) {
              var pos = twk.findIndex(function (x) { return Number(x.id) > Number(q.id); });
              twk.splice(pos === -1 ? twk.length : pos, 0, q);
            }
          });
          twk.sort(function (a, b) { return Number(a.id) - Number(b.id); });
          return {
            twk: prefixQuestions(twk, "2-"),
            tiu: prefixQuestions(newData.tiu || [], "2-"),
            tkp: prefixQuestions(newData.tkp || [], "2-")
          };
        }

        function makeBankSkd1(oldData) {
          return {
            twk: prefixQuestions(oldData.twk || [], "1-"),
            tiu: prefixQuestions(oldData.tiu || [], "1-"),
            tkp: prefixQuestions(oldData.tkp || [], "1-")
          };
        }

        function makeCombined(bank1, bank2) {
          return {
            twk: bank1.twk.concat(bank2.twk),
            tiu: bank1.tiu.concat(bank2.tiu),
            tkp: bank1.tkp.concat(bank2.tkp)
          };
        }

        function snapshotBank(name) {
          var s = SOAL_SNAPSHOT[name];
          if (s && (s.twk || s.tiu || s.tkp)) return s;
          return null;
        }

        function loadBank() {
          var names = { twk: "SKD 2/TWK2", tiu: "SKD 2/TIU2", tkp: "SKD 2/TKP2" };
          var names1 = { twk: "SKD 1/TWK", tiu: "SKD 1/TIU", tkp: "SKD 1/TKP" };
          var cats = ["twk", "tiu", "tkp"];
          var extraPromise = fetchJsonAny("SKD 1/TWK.json")
            .then(function (d) {
              var found = (d && d.data || []).filter(function (q) { return Number(q.id) === 8; });
              return { twk: found.slice(0, 1) };
            })
            .catch(function () { return { twk: [] }; });
          var oldPromise = Promise.all(cats.map(function (c) {
            return fetchJsonAny(names1[c] + ".json");
          }));

          return Promise.all(
            cats.map(function (c) { return fetchJsonAny(names[c] + ".json"); })
              .concat([extraPromise, oldPromise])
          ).then(function (loaded) {
            if (loaded.length !== 7) throw new Error("Data soal tidak lengkap");
            var newData = { twk: loaded[0].data, tiu: loaded[1].data, tkp: loaded[2].data };
                    var extra = loaded[3] && loaded[3].twk ? loaded[3].twk : [];
                    var oldLoaded = Array.isArray(loaded[4]) ? loaded[4] : [];
                    var oldData = {
                      twk: oldLoaded[0] && oldLoaded[0].data ? oldLoaded[0].data : [],
                      tiu: oldLoaded[1] && oldLoaded[1].data ? oldLoaded[1].data : [],
                      tkp: oldLoaded[2] && oldLoaded[2].data ? oldLoaded[2].data : []
                    };
            var bankSkd2 = makeBankSkd2(newData, { twk: extra });
            var bankSkd1 = makeBankSkd1(oldData);
            return {
              bank: bankSkd2,
              bankSkd1: bankSkd1,
              bankGabungan: makeCombined(bankSkd1, bankSkd2),
              extra: { twk: extra }
            };
          }).catch(function () {
            var snap2 = snapshotBank("skd2");
                        var extraSnap = (SOAL_SNAPSHOT.extra && SOAL_SNAPSHOT.extra.twk) || [];
                        var bankSkd2 = snap2
                          ? makeBankSkd2(snap2, { twk: [] })
                          : makeBankSkd2(
                              { twk: SOAL_SNAPSHOT.twk || [], tiu: SOAL_SNAPSHOT.tiu || [], tkp: SOAL_SNAPSHOT.tkp || [] },
                              { twk: extraSnap }
                            );
            var bankSkd1 = snapshotBank("skd1") || { twk: [], tiu: [], tkp: [] };
            bankSkd1 = {
              twk: prefixQuestions(bankSkd1.twk || [], "1-"),
              tiu: prefixQuestions(bankSkd1.tiu || [], "1-"),
              tkp: prefixQuestions(bankSkd1.tkp || [], "1-")
            };
            return {
              bank: bankSkd2,
              bankSkd1: bankSkd1,
              bankGabungan: makeCombined(bankSkd1, bankSkd2),
              extra: { twk: extraSnap }
            };
          });
        }

  // ============ VIEW ============
  function showView(name) {
    state.view = name;
    $$(".view").forEach(function (v) { v.classList.add("hidden"); });
    $("#view-" + name).classList.remove("hidden");
    if (name === "home") renderHome();
        if (name === "stats" && window.renderStats) window.renderStats();
        window.scrollTo({ top: 0, behavior: "auto" });
  }

  function toast(message) {
    var t = $("#toast");
    if (!t) return;
    t.textContent = message;
    t.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { t.classList.remove("show"); }, 3400);
  }

  // ============ BERANDA ============
  function cardHTML(config) {
      var best = getBest(config.id);
      var attempt = getAttempt(config.id);
      var random = !!config.acak_setiap_buka;
      var cta = random ? "Mulai soal baru" : (attempt ? "Lanjutkan sesi" : "Mulai quiz");
      var btn = random ? "Acak ulang" : (attempt ? "Lanjutkan" : "Mulai");
      return '' +
        '<article class="quiz-card" style="--c:' + config.warna + ';--c-soft:' + config.warna_soft + '">' +
          '<div class="quiz-card-top">' +
            '<div class="quiz-icon" aria-hidden="true">' + config.icon + '</div>' +
            '<span class="quiz-best' + (best ? '' : ' is-empty') + '">' +
              (best ? "Best " + best.score + "/" + best.max : "Belum dikerjakan") +
            '</span>' +
          '</div>' +
          '<h3>' + escapeHtml(config.nama) + '</h3>' +
          '<p class="quiz-desc">' + escapeHtml(config.deskripsi) + '</p>' +
          '<div class="quiz-meta">' +
            '<span>' + config.jumlah_soal + ' soal' + (config.komposisi ? ' penuh' : ' acak') + '</span>' +
            '<span>' + config.waktu_menit + ' menit</span>' +
            '<span>Maks ' + config.maks_poin + ' poin</span>' +
            '<span class="bobot">' + (config.skor_max ? "Bobot " + config.skor_min + "–" + config.skor_max + "/soal" : config.poin_per_jawaban + " poin/soal") + '</span>' +
          '</div>' +
          '<div class="quiz-card-footer">' +
            '<span class="quiz-cta">' + cta +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>' +
            '</span>' +
            '<button type="button" class="btn btn-primary btn-sm quiz-start" data-id="' + config.id + '">' + btn + '</button>' +
          '</div>' +
        '</article>';
    }

  function renderHome() {
    var grid = $("#quizGrid");
    if (!state.configs.length) {
      grid.innerHTML = '<div class="quiz-skeleton">Konfigurasi quiz tidak ditemukan.</div>';
      return;
    }

    var total = 0;
        ["twk", "tiu", "tkp"].forEach(function (k) {
          total += (state.bankSkd1[k] || []).filter(isValidQuestion).length;
          total += (state.bankSkd2[k] || []).filter(isValidQuestion).length;
        });
        var stats = $$(".hero-stats strong");
        if (stats[0]) stats[0].textContent = String(total);

    grid.innerHTML = state.configs.map(cardHTML).join("");

    // Badge sesi berjalan + banner lanjutkan
    var active = null;
    state.configs.forEach(function (c) {
          if (c.acak_setiap_buka) return;
          var a = getAttempt(c.id);
      if (!a) return;
      if (!active) active = { config: c, attempt: a };
      var btn = grid.querySelector('.quiz-start[data-id="' + c.id + '"]');
      if (btn) btn.textContent = "Lanjutkan";
      var footer = btn && btn.closest(".quiz-card-footer");
      if (footer && !footer.querySelector(".quiz-resume")) {
        var span = document.createElement("span");
        span.className = "quiz-resume";
        span.textContent = "Sesi berjalan";
        footer.insertBefore(span, btn);
      }
    });

    var banner = $("#resumeBanner");
    if (active) {
      banner.classList.remove("hidden");
      var answered = active.attempt.answers.filter(function (x) { return x !== null && x !== undefined; }).length;
      var remaining = Math.max(0, Math.floor(((active.attempt.deadline || Date.now()) - Date.now()) / 1000));
      $("#resumeDetail").textContent =
        active.config.nama + " · " + answered + "/" + active.config.jumlah_soal + " terisi · sisa " + formatTime(remaining);
      $("#btnResume").onclick = function () { startQuiz(active.config, { resume: true }); };
      $("#btnDiscardResume").onclick = function () {
        removeAttempt(active.config.id);
        renderHome();
        toast("Sesi latihan dibuang.");
      };
    } else {
      banner.classList.add("hidden");
    }
  }

  // ============ QUIZ ============
  function bankForConfig(config) {
        if (config.bank === "skd-1") return state.bankSkd1;
        if (config.bank === "gabungan") return state.bankGabungan;
        if (config.bank === "skd-2" || !config.bank) return state.bankSkd2;
        return state.bank;
      }

      function poolForConfig(config) {
        var bank = bankForConfig(config);
        if (config.komposisi) {
          var all = [];
          Object.keys(config.komposisi).forEach(function (cat) {
            all = all.concat((bank[cat] || []).filter(isValidQuestion));
          });
          return all;
        }
        return (bank[config.kategori] || []).filter(isValidQuestion);
      }

      function buildQuestions(config, jumlah) {
        var fixedOrder = !config.acak_setiap_buka && !!config.komposisi && Number(config.jumlah_soal) >= 110;
        if (config.komposisi) {
          var picked = [];
          var cats = ["twk", "tiu", "tkp"].filter(function (c) {
            return Object.prototype.hasOwnProperty.call(config.komposisi, c);
          }).concat(Object.keys(config.komposisi).filter(function (c) {
            return ["twk", "tiu", "tkp"].indexOf(c) < 0;
          }));
          cats.forEach(function (cat) {
            var need = Number(config.komposisi[cat]) || 0;
            var pool = (bankForConfig(config)[cat] || []).filter(isValidQuestion);
            picked = picked.concat(fixedOrder ? pool.slice(0, need) : shuffle(pool).slice(0, need));
          });
          return picked.slice(0, jumlah).map(function (q, i) {
            return {
              id: q.id,
              sourceId: q.sourceId !== undefined ? q.sourceId : q.id,
              nomor: i + 1,
              kategori: q.kategori || config.kategori,
              pertanyaan: q.pertanyaan,
              pilihan: q.pilihan,
              jawaban_benar: q.jawaban_benar,
              skor_opsi: q.skor_opsi || null,
              pembahasan: q.pembahasan || "",
              gambar_soal: stemImages(q),
              gambar_pilihan: optionImages(q),
              gambar_pembahasan: q.gambar_pembahasan || []
            };
          });
        }
        var pool = (bankForConfig(config)[config.kategori] || []).filter(isValidQuestion);
        return (fixedOrder ? pool.slice(0, jumlah) : shuffle(pool).slice(0, jumlah)).map(function (q, i) {
          return {
            id: q.id,
            sourceId: q.sourceId !== undefined ? q.sourceId : q.id,
            nomor: i + 1,
            kategori: q.kategori || config.kategori,
            pertanyaan: q.pertanyaan,
            pilihan: q.pilihan,
            jawaban_benar: q.jawaban_benar,
            skor_opsi: q.skor_opsi || null,
            pembahasan: q.pembahasan || "",
            gambar_soal: stemImages(q),
            gambar_pilihan: optionImages(q),
            gambar_pembahasan: q.gambar_pembahasan || []
          };
        });
      }

  function startQuiz(config, opts) {
      opts = opts || {};
      if (config.acak_setiap_buka && !opts.resume) removeAttempt(config.id);
      var resume = opts.resume && config;

    if (resume) {
      var a = getAttempt(config.id);
            if (a && a.quizId === config.id && Array.isArray(a.questionIds) && a.questionIds.length) {
              var pool = poolForConfig(config);
        var byId = {};
        pool.forEach(function (q) { byId[String(q.id)] = q; });
        var restored = a.questionIds.map(function (id) { return byId[String(id)] || null; }).filter(Boolean);
        if (restored.length === a.questionIds.length && restored.length > 0) {
          state.quiz = config;
          state.questions = restored.map(function (q, i) {
            return {
              id: q.id, sourceId: q.id, nomor: i + 1, kategori: q.kategori || config.kategori,
              pertanyaan: q.pertanyaan, pilihan: q.pilihan, jawaban_benar: q.jawaban_benar,
              skor_opsi: q.skor_opsi || null,
              pembahasan: q.pembahasan || "", gambar_soal: stemImages(q), gambar_pilihan: optionImages(q),
              gambar_pembahasan: q.gambar_pembahasan || []
            };
          });
          state.answers = a.answers.slice(0, state.questions.length);
          while (state.answers.length < state.questions.length) state.answers.push(null);
          state.current = Math.min(Number(a.current) || 0, state.questions.length - 1);
          state.deadline = Number(a.deadline) || (Date.now() + config.waktu_menit * 60000);
          state.startedAt = a.startedAt || Date.now();
          state.submitted = false;
          saveAttempt();
          showView("quiz");
          renderQuiz();
          startTimer();
          if (Date.now() >= state.deadline) { submitQuiz({ timeUp: true }); return; }
          toast("Sesi dilanjutkan.");
          return;
        }
      }
      removeAttempt(config.id);
    }

    var questions = buildQuestions(config, config.jumlah_soal);
        if (questions.length !== config.jumlah_soal) {
          toast("Bank soal tidak cukup untuk " + config.nama + ": " + questions.length + " dari " + config.jumlah_soal + " soal.");
          return;
        }

    state.quiz = config;
    state.questions = questions;
    state.answers = new Array(questions.length).fill(null);
    state.current = 0;
    state.deadline = Date.now() + config.waktu_menit * 60000;
    state.startedAt = Date.now();
    state.submitted = false;
    saveAttempt();

    showView("quiz");
    renderQuiz();
    startTimer();
    toast("Quiz dimulai. Semoga berhasil!");
  }

  function renderQuiz() {
    var c = state.quiz;
    if (!c) return;
    $("#quizKategori").textContent = c.label_kategori || String(c.kategori).toUpperCase();
    $("#quizNama").textContent = c.nama;
    $("#timer").textContent = formatTime(Math.max(0, (state.deadline - Date.now()) / 1000));
    renderQuestion();
    renderQuestionNav();
    updateProgress();
    updateSidebarSummary();
    updateFooterButtons();
  }

  function renderQuestion() {
    var q = state.questions[state.current];
    if (!q) return;

    $("#questionNo").textContent = "Soal " + q.nomor + " dari " + state.questions.length;
    $("#questionSourceNo").textContent = "No. asli: " + (q.sourceId !== undefined ? q.sourceId : q.id);

    $("#questionText").innerHTML = nl2br(q.pertanyaan);

    var imgs = stemImages(q);
    var imgBox = $("#questionImages");
    if (imgs.length) {
      imgBox.innerHTML = imgs.map(function (u) {
        return '<img src="' + escapeHtml(u) + '" alt="" loading="eager" onerror="this.style.display=\'none\'">';
      }).join("");
      imgBox.classList.remove("hidden");
    } else {
      imgBox.innerHTML = "";
      imgBox.classList.add("hidden");
    }

    var chosen = state.answers[state.current];
    $("#optionsList").innerHTML = q.pilihan.map(function (opt, i) {
      var isSelected = chosen === i;
      return '' +
        '<button type="button" class="option' + (isSelected ? ' selected' : '') + '" data-option="' + i + '" aria-pressed="' + (isSelected ? "true" : "false") + '">' +
          '<span class="option-letter">' + letterFor(i) + '</span>' +
          '<span class="option-text">' + nl2br(opt) + optionImageMarkup(q, i) + '</span>' +
        '</button>';
    }).join("");

    updateFooterButtons();
  }

  function renderQuestionNav() {
      var filled = state.answers.filter(function (x) { return x !== null && x !== undefined; }).length;
      var nav = $("#questionNav");
      nav.classList.toggle("is-large", state.questions.length > 20);
      nav.innerHTML = state.questions.map(function (q, i) {
      var cls = "qnav-btn";
      if (state.answers[i] !== null && state.answers[i] !== undefined) cls += " is-answered";
      if (i === state.current) cls += " is-current";
      return '<button type="button" class="' + cls + '" data-q="' + i + '" aria-label="Soal ' + q.nomor + '">' + q.nomor + '</button>';
    }).join("");
    $("#sidebarCount").textContent = filled + "/" + state.questions.length;
  }

  function updateProgress() {
    var filled = state.answers.filter(function (x) { return x !== null && x !== undefined; }).length;
    var pct = (filled / state.questions.length) * 100;
    $("#progressBar").style.width = pct + "%";
    $("#progressLabel").textContent = "Soal " + (state.current + 1) + " dari " + state.questions.length;
    $("#progressAnswered").textContent = filled + " jawaban terisi";
  }

  function updateSidebarSummary() {
    var filled = state.answers.filter(function (x) { return x !== null && x !== undefined; }).length;
    var remaining = Math.max(0, Math.floor((state.deadline - Date.now()) / 1000));
    $("#sidebarSummary").innerHTML =
      "<strong>" + filled + "</strong> dari " + state.questions.length + " soal sudah dijawab.<br>" +
      "Sisa waktu: <strong>" + formatTime(remaining) + "</strong><br>" +
      "Poin maksimum: <strong>" + state.quiz.maks_poin + "</strong>";
  }

  function updateFooterButtons() {
    $("#btnPrev").disabled = state.current === 0;
    $("#btnPrev").textContent = "← Sebelumnya";
    $("#btnNext").textContent = state.current === state.questions.length - 1 ? "Akhiri ujian →" : "Lanjut →";
    var endRow = document.getElementById("endExamRow");
    if (endRow) endRow.hidden = state.current !== state.questions.length - 1;
  }

  function syncSelectionUI() {
    var chosen = state.answers[state.current];
    $$("#optionsList .option").forEach(function (btn, i) {
      var isSelected = chosen === i;
      btn.classList.toggle("selected", isSelected);
      btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
    });
    renderQuestionNav();
    updateProgress();
    updateSidebarSummary();
  }

  function selectOption(index) {
    if (state.submitted) return;
    if (index < 0 || index >= state.questions[state.current].pilihan.length) return;
    state.answers[state.current] = index;
    saveAttempt();
    syncSelectionUI();
  }

  function goTo(index, scroll) {
    if (index < 0 || index >= state.questions.length) return;
    state.current = index;
    saveAttempt();
    renderQuestion();
    renderQuestionNav();
    updateProgress();
    updateSidebarSummary();
    updateFooterButtons();
    if (scroll) {
      $("#questionCard").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function nextQuestion() {
    if (state.current < state.questions.length - 1) {
      goTo(state.current + 1, true);
    } else {
      submitQuiz();
    }
  }

  function prevQuestion() {
    if (state.current > 0) goTo(state.current - 1, true);
  }

  // ============ PENILAIAN & HASIL ============
  function submitQuiz(opts) {
    if (state.submitted || !state.quiz) return;
    opts = opts || {};
    state.submitted = true;
    stopTimer();

    function pointsFor(q, chosen) {
      if (q.kategori === "tkp" && Array.isArray(q.skor_opsi) && q.skor_opsi.length === q.pilihan.length) {
        return chosen === null || chosen === undefined ? 0 : q.skor_opsi[chosen];
      }
      var correct = correctIndex(q);
      return chosen === correct && correct >= 0 ? state.quiz.poin_per_jawaban : 0;
    }

    var results = state.questions.map(function (q, i) {
      var chosen = state.answers[i];
      var correct = correctIndex(q);
      var points = pointsFor(q, chosen);
      var isCorrect = points === (q.kategori === "tkp" ? 5 : state.quiz.poin_per_jawaban);
      var isPartial = q.kategori === "tkp" && points > 0 && points < 5;
      return {
        q: q,
        index: i,
        chosen: chosen,
        correct: correct,
        isCorrect: isCorrect,
        isPartial: isPartial,
        points: points
      };
    });

    var score = results.reduce(function (sum, r) { return sum + r.points; }, 0);
    var max = state.quiz.maks_poin;
    var correctCount = results.filter(function (r) { return r.isCorrect; }).length;
    var wrongCount = results.length - correctCount;
    var pct = max > 0 ? Math.round((score / max) * 100) : 0;
    var duration = Math.max(0, Math.floor((Date.now() - (state.startedAt || Date.now())) / 1000));

    saveBest({ score: score, max: max, correctCount: correctCount, results: results });
        saveHistory({
          score: score,
          max: max,
          correctCount: correctCount,
          wrongCount: wrongCount,
          results: results,
          duration: duration,
          timeUp: !!opts.timeUp
        });
        removeAttempt(state.quiz.id);

    renderResult({
      results: results,
      score: score,
      max: max,
      correctCount: correctCount,
      wrongCount: wrongCount,
      pct: pct,
      duration: duration,
      timeUp: !!opts.timeUp
    });

    showView("result");
    if (pct >= 80) confetti();
    toast(opts.timeUp
      ? "Waktu habis. Skor akhir: " + score + "/" + max + "."
      : "Quiz selesai. Skor: " + score + "/" + max + ".");
  }

  function ringColor(pct) {
    if (pct >= 80) return "#059669";
    if (pct >= 50) return "#d97706";
    return "#dc2626";
  }

  function renderResult(data) {
      var c = state.quiz;
      $("#resultKategori").textContent = c.label_kategori || String(c.kategori).toUpperCase();
      $("#resultNama").textContent = c.nama;
      var isMixed = !!(c.komposisi);
      var isTkp = c.kategori === "tkp" || isMixed;
      $(".result-stats div:nth-child(1) span").textContent = isTkp ? "Opsi nilai 5" : "Benar";
      $(".result-stats div:nth-child(2) span").textContent = isTkp ? "Di bawah 5" : "Salah / kosong";
    $("#statCorrect").textContent = data.correctCount;
    $("#statWrong").textContent = data.wrongCount;
    $("#statMax").textContent = data.max;

    var scoreEl = $("#scoreValue");
    scoreEl.textContent = String(data.score);
    var ring = $("#scoreRing");
    ring.style.setProperty("--p", data.pct);
    ring.style.setProperty("--ring-color", ringColor(data.pct));
    ring.classList.remove("pop");
    void ring.offsetWidth;
    ring.classList.add("pop");

    var pct = data.pct;
    var message;
    if (pct === 100) message = "Semua jawaban tepat. Nilai sempurna untuk latihan ini — pertahankan fokus Anda.";
    else if (pct >= 80) message = "Luar biasa. Penguasaan materi ini sudah kuat; lanjutkan ke materi berikutnya.";
    else if (pct >= 60) message = "Bagus. Ada beberapa hal yang perlu diperdalam, terutama pada soal yang salah.";
    else if (pct >= 40) message = "Cukup. Latihan ulang fokus pada kesalahan yang paling sering muncul.";
    else message = "Belum optimal. Ulangi quiz ini dengan waktu membaca lebih panjang.";

    $("#resultMessage").textContent = message;
    $("#reviewMeta").textContent =
          data.results.length + " soal · " + c.waktu_menit + " menit · " +
          (isMixed
            ? "campuran TWK/TIU/TKP · bobot TKP 1–5"
            : (c.kategori === "tkp" ? "bobot 1–5 per opsi" : c.poin_per_jawaban + " poin/soal")) +
          " · durasi " + formatDuration(data.duration);

$("#reviewList").innerHTML = data.results.map(reviewCardHTML).join("");
    renderStatusList(data.results);
    $$("#reviewFilter button").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-review-filter") === "all"); });
    $$("#reviewList .review-card").forEach(function (card) { card.classList.remove("is-filtered-out"); });
  }

  function renderStatusList(results) {
    var host = $("#reviewStatusList");
    if (!host) return;
    host.innerHTML = results.map(function (r, i) {
      var cls = r.isCorrect ? "is-correct" : (r.isPartial ? "is-partial" : (r.chosen === null ? "is-unanswered" : "is-wrong"));
      var label = "Soal " + (r.q.nomor || (i + 1));
      if (r.q.kategori === "tkp") label += " · " + r.points + "/5";
      return '<button type="button" class="status-chip ' + cls + '" data-index="' + i + '">' + label + '</button>';
    }).join("");
  }

  function optionReasonMap(q) {
    var text = q.pembahasan || "";
    var re = /(?:Pilihan|Opsi)\s+([A-E])/gi;
    var marks = [];
    var m;
    while ((m = re.exec(text)) !== null) {
      marks.push({ letter: m[1].toUpperCase(), start: m.index, end: re.lastIndex });
    }
    var map = {};
    marks.forEach(function (item, idx) {
      var start = item.end;
      var end = idx + 1 < marks.length ? marks[idx + 1].start : text.length;
      var reason = text.slice(start, end).replace(/^\s*[.:\-–]\s*/, "").replace(/\s+/g, " ").trim();
      reason = reason.replace(/\s*(?:sehingga\s+)?mendapat\s+skor\s*\d+\s*\.?/gi, "").replace(/[.,]\s*$/, "").trim();
      map[item.letter] = reason;
    });
    return map;
  }

  function tkpOptionReviewHTML(q, chosen, correct, reasons) {
    if (q.kategori !== "tkp" || !Array.isArray(q.skor_opsi)) return "";
    reasons = reasons || (function () {
      var text = q.pembahasan || "";
      var re = /(?:Pilihan|Opsi)\s+([A-E])/gi;
      var marks = [];
      var m;
      while ((m = re.exec(text)) !== null) marks.push({ letter: m[1].toUpperCase(), start: m.index, end: re.lastIndex });
      var map = {};
      marks.forEach(function (item, idx) {
        var start = item.end;
        var end = idx + 1 < marks.length ? marks[idx + 1].start : text.length;
        var reason = text.slice(start, end).replace(/^\s*[.:\-–]\s*/, "").replace(/\s+/g, " ").trim();
        reason = reason.replace(/\s*(?:sehingga\s+)?mendapat\s+skor\s*\d+\s*\.?/gi, "").replace(/[.,]\s*$/, "").trim();
        map[item.letter] = reason;
      });
      return map;
    })();
    var rows = q.pilihan.map(function (opt, i) {
      var letter = letterFor(i);
      var score = q.skor_opsi[i];
      var cls = "review-option";
      if (i === chosen) cls += " is-your";
      if (i === correct) cls += " is-best";
      var reason = reasons[letter] || "";
      return '<div class="' + cls + '">' +
        '<div class="review-option-head">' +
          '<span class="option-letter">' + letter + '</span>' +
          '<span class="review-option-text">' + nl2br(opt) + '</span>' +
          '<span class="review-score">Nilai ' + score + '/5</span>' +
        '</div>' +
        (reason ? '<div class="review-option-reason">' + nl2br(reason) + '</div>' : '') +
      '</div>';
    }).join("");
    return '<div class="review-option-list"><div class="review-option-list-title">Analisis tiap pilihan</div>' + rows + '</div>';
  }

  function reviewCardHTML(r) {
    var q = r.q;
    var chosen = r.chosen;
    var correct = r.correct;
    var isCorrect = r.isCorrect;
    var chosenImgs = parseImages(q.gambar_pembahasan);
    var tkpReasons = (q.kategori === "tkp" && Array.isArray(q.skor_opsi)) ? optionReasonMap(q) : null;

    var chosenHtml = chosen === null
      ? '<div class="review-answer is-muted"><span class="option-letter">–</span><span><strong>Jawaban Anda:</strong> Belum dijawab</span></div>'
      : '<div class="review-answer is-yours"><span class="option-letter">' + letterFor(chosen) + '</span><span><strong>Jawaban Anda:</strong> ' + nl2br(q.pilihan[chosen]) +
        optionImageMarkup(q, chosen) +
        (q.kategori === "tkp" && Array.isArray(q.skor_opsi) ? ' <span class="muted">(skor ' + q.skor_opsi[chosen] + '/5)</span>' : '') + '</span></div>';

    return '' +
      '<article class="review-card ' + (isCorrect ? 'is-correct' : (r.isPartial ? 'is-partial' : (chosen === null ? 'is-unanswered' : 'is-wrong'))) + '">' +
        '<div class="review-head-row">' +
          '<div class="review-title">' +
            '<h4>Soal ' + q.nomor + '</h4>' +
            '<span class="review-source">No. asli ' + (q.sourceId !== undefined ? q.sourceId : q.id) + '</span>' +
          '</div>' +
          '<span class="review-status">' +
            (q.kategori === "tkp"
              ? "Skor " + r.points + "/5"
              : (isCorrect ? "Benar +" + r.points : (chosen === null ? "Belum dijawab +0" : "Salah +0"))) +
          '</span>' +
        '</div>' +
        '<div class="review-answers">' +
          chosenHtml +
          '<div class="review-answer is-correct-answer"><span class="option-letter">' + letterFor(correct) + '</span><span><strong>' + (q.kategori === "tkp" ? "Opsi terbaik:" : "Jawaban benar:") + '</strong> ' + nl2br(q.pilihan[correct]) + optionImageMarkup(q, correct) + '</span></div>' +
        '</div>' +
        (q.kategori === "tkp" && Array.isArray(q.skor_opsi)
          ? tkpOptionReviewHTML(q, chosen, correct, tkpReasons)
          : '') +
        '<div class="review-pembahasan">' +
          '<h4>Pembahasan</h4>' +
          (q.kategori === "tkp" && Array.isArray(q.skor_opsi) && Object.keys(tkpReasons).some(function (k) { return !!tkpReasons[k]; })
            ? '<details class="review-full-pembahasan"><summary>Baca pembahasan lengkap</summary><p>' + nl2br(q.pembahasan || "Belum ada pembahasan untuk soal ini.") + '</p></details>'
            : '<p>' + nl2br(q.pembahasan || "Belum ada pembahasan untuk soal ini.") + '</p>') +
        '</div>' +
        (chosenImgs.length
          ? '<div class="review-images">' + chosenImgs.map(function (u) {
              return '<img src="' + escapeHtml(u) + '" alt="" loading="eager" onerror="this.style.display=\'none\'">';
            }).join("") + '</div>'
          : '') +
      '</article>';
  }

  // ============ TIMER ============
  function startTimer() {
    stopTimer();
    tickTimer();
    state.timerId = setInterval(tickTimer, 250);
  }

  function stopTimer() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = null;
  }

  function tickTimer() {
    if (state.submitted) { stopTimer(); return; }
    var remaining = Math.max(0, (state.deadline - Date.now()) / 1000);
    var timer = $("#timer");
    if (timer) {
      timer.textContent = formatTime(remaining);
      timer.classList.toggle("low", remaining > 0 && remaining <= 60);
    }
    // Jika pengguna sudah meninggalkan halaman quiz, jangan otomatis mengumpulkan
    // jawaban; saat sesi dilanjutkan, waktu habis akan dievaluasi ulang.
    if (state.view !== "quiz") return;
    if (remaining === 0) {
      stopTimer();
      submitQuiz({ timeUp: true });
    }
  }

  // ============ CONFETTI ============
  function confetti() {
    var canvas = document.createElement("canvas");
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:300";
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0;

    function resize() {
      W = canvas.width = window.innerWidth;
      H = canvas.height = window.innerHeight;
    }
    resize();

    var colors = ["#4f46e5", "#0ea5e9", "#059669", "#f59e0b", "#ec4899"];
    var parts = [];
    for (var i = 0; i < 90; i++) {
      parts.push({
        x: Math.random() * W,
        y: -20 - Math.random() * H * 0.45,
        w: 6 + Math.random() * 6,
        h: 10 + Math.random() * 10,
        c: colors[Math.floor(Math.random() * colors.length)],
        vy: 1 + Math.random() * 3.2,
        vx: -1.6 + Math.random() * 3.2,
        r: Math.random() * Math.PI
      });
    }

    var started = null;
    function frame(ts) {
      if (!started) started = ts;
      ctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.y += p.vy;
        p.x += p.vx;
        p.r += 0.05;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (ts - started < 2600) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  // ============ EVENT ============
  function bindEvents() {
    $("#quizGrid").addEventListener("click", function (e) {
          var btn = e.target.closest ? e.target.closest(".quiz-start") : null;
          if (!btn) return;
          var id = btn.getAttribute("data-id");
          var config = state.configs.find(function (c) { return c.id === id; });
          if (config) startQuiz(config, {});
        });

        var btnStats = $("#btnStats");
            if (btnStats) btnStats.addEventListener("click", function () { showView("stats"); });
            var btnStatsResult = $("#btnStatsResult");
            if (btnStatsResult) btnStatsResult.addEventListener("click", function () { showView("stats"); });

    $("#brandHome").addEventListener("click", function (e) {
      e.preventDefault();
      showView("home");
    });

    $("#btnBack").addEventListener("click", async function () {
      if (!state.quiz) { showView("home"); return; }
      var answered = state.answers.some(function (x) { return x !== null && x !== undefined; });
      if (answered || state.current > 0) {
        var ok = await window.AppConfirm({
          title: "Keluar dari quiz?",
          message: "Jawaban tersimpan otomatis dan bisa dilanjutkan nanti.",
          confirmText: "Keluar",
          cancelText: "Batal"
        });
        if (!ok) return;
      }
      showView("home");
      renderHome();
    });

    $("#btnRestart").addEventListener("click", async function () {
      if (!state.quiz) return;
      var ok = await window.AppConfirm({
        title: "Mulai ulang quiz?",
        message: "Semua jawaban dan progres akan dihapus.",
        confirmText: "Mulai ulang",
        cancelText: "Batal",
        danger: true
      });
      if (!ok) return;
      removeAttempt(state.quiz.id);
      startQuiz(state.quiz, {});
    });

    $("#btnPrev").addEventListener("click", prevQuestion);
    $("#btnNext").addEventListener("click", async function () {
          if (state.current === state.questions.length - 1) {
            var unanswered = state.answers.filter(function (x) { return x === null || x === undefined; }).length;
            if (unanswered > 0) {
              var ok = await window.AppConfirm({
                title: "Masih ada soal belum dijawab",
                message: "Masih ada " + unanswered + " soal yang belum dijawab. Kerjakan sekarang?",
                confirmText: "Kerjakan sekarang",
                cancelText: "Periksa lagi"
              });
              if (!ok) return;
            }
          }
          nextQuestion();
        });

        $("#btnEndExam").addEventListener("click", async function () {
          if (!state.quiz || state.submitted) return;
          var unanswered = state.answers.filter(function (x) { return x === null || x === undefined; }).length;
          var ok = await window.AppConfirm({
            title: "Akhir ujian?",
            message: unanswered > 0
              ? "Masih ada " + unanswered + " soal belum dijawab. Selesaikan ujian dan lihat hasil?"
              : "Selesaikan ujian dan lihat hasil?",
            confirmText: "Akhir ujian",
            cancelText: "Kembali",
            danger: true
          });
          if (!ok) return;
          submitQuiz({});
        });

    $("#optionsList").addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".option") : null;
      if (!btn) return;
      selectOption(Number(btn.getAttribute("data-option")));
    });

    $("#questionNav").addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".qnav-btn") : null;
      if (!btn) return;
      goTo(Number(btn.getAttribute("data-q")), true);
    });

    $("#btnRetry").addEventListener("click", function () {
      if (!state.quiz) { showView("home"); return; }
      removeAttempt(state.quiz.id);
      startQuiz(state.quiz, {});
    });

    $("#btnHome").addEventListener("click", function () {
          stopTimer();
          showView("home");
          renderHome();
        });

        var reviewFilter = $("#reviewFilter");
        if (reviewFilter) {
          reviewFilter.addEventListener("click", function (e) {
            var btn = e.target.closest ? e.target.closest("[data-review-filter]") : null;
            if (!btn) return;
            $$("#reviewFilter button").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
            var filter = btn.getAttribute("data-review-filter");
            $$("#reviewList .review-card").forEach(function (card) {
              var show = filter === "all" ||
                (filter === "correct" && card.classList.contains("is-correct")) ||
                (filter === "wrong" && (card.classList.contains("is-wrong") || card.classList.contains("is-unanswered"))) ||
                (filter === "unanswered" && card.classList.contains("is-unanswered"));
              card.classList.toggle("is-filtered-out", !show);
            });
          });
        }

        var statusList = $("#reviewStatusList");
        if (statusList) {
          statusList.addEventListener("click", function (e) {
            var chip = e.target.closest ? e.target.closest(".status-chip") : null;
            if (!chip) return;
            var idx = Number(chip.getAttribute("data-index"));
            var card = $$("#reviewList .review-card")[idx];
            if (!card) return;
            card.scrollIntoView({ behavior: "smooth", block: "center" });
            card.classList.add("is-pulse");
            setTimeout(function () { card.classList.remove("is-pulse"); }, 1400);
          });
        }

    document.addEventListener("keydown", function (e) {
      if (!state.quiz || state.submitted) return;
      var tag = e.target && e.target.tagName ? e.target.tagName : "";
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      if (e.key === "Enter" && e.target && e.target.closest && e.target.closest("button")) return;

      var n = state.questions[state.current].pilihan.length;
      if (/^[1-9]$/.test(e.key)) {
        var idx = Number(e.key) - 1;
        if (idx < n) { e.preventDefault(); selectOption(idx); }
        return;
      }
      if (/^[a-e]$/i.test(e.key)) {
        var idx2 = e.key.toLowerCase().charCodeAt(0) - 97;
        if (idx2 < n) { e.preventDefault(); selectOption(idx2); }
        return;
      }
      // Navigasi dan pengiriman hanya lewat tombol; shortcut arrow sengaja dihapus.
    });
  }

  // ============ INIT ============
  function init() {
    bindEvents();
    Promise.all([loadConfigs(), loadBank()])
      .then(function (result) {
              state.configs = result[0];
                            var bankData = result[1] || {};
                            state.bank = bankData.bank || { twk: [], tiu: [], tkp: [] };
                            state.bankSkd1 = bankData.bankSkd1 || { twk: [], tiu: [], tkp: [] };
                            state.bankSkd2 = state.bank;
                            state.bankGabungan = bankData.bankGabungan || {
                              twk: state.bankSkd1.twk.concat(state.bankSkd2.twk),
                              tiu: state.bankSkd1.tiu.concat(state.bankSkd2.tiu),
                              tkp: state.bankSkd1.tkp.concat(state.bankSkd2.tkp)
                            };
                            state.extraBank = bankData.extra || { twk: [] };
                                          renderHome();
            })
      .catch(function (err) {
        $("#quizGrid").innerHTML = '<div class="quiz-skeleton">Gagal memuat data: ' + escapeHtml(err.message) + '</div>';
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();