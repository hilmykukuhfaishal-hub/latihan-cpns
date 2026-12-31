/* Statistik progres pengerjaan CPNS — data dari localStorage. */
(function () {
  "use strict";

  var KEY = "latihanCpnsV2.history";
  var chart = document.getElementById("progressChart");
  var empty = document.getElementById("chartEmpty");
  var note = document.getElementById("savedNote");

  function readHistory() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.filter(function (x) { return x && typeof x === "object"; });
    } catch (e) {
      return [];
    }
  }

  function fmtDate(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtTime(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  function fmtDuration(seconds) {
    seconds = Math.max(0, Math.floor(Number(seconds) || 0));
    if (seconds < 60) return seconds + " detik";
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    if (m < 60) return s > 0 ? m + " menit " + s + " detik" : m + " menit";
    var h = Math.floor(m / 60);
    m = m % 60;
    return s > 0 ? h + " jam " + m + " menit " + s + " detik" : h + " jam " + m + " menit";
  }

  function pct(entry) {
    var max = Number(entry.max) || 0;
    return max > 0 ? Math.round((Number(entry.score) / max) * 100) : 0;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getPackageConfigs() {
    var list = window.QUIZ_CONFIGS_FALLBACK;
    if (!Array.isArray(list)) list = [];
    return list.filter(function (c) { return c && c.id; });
  }

  function buildPackageRows(history) {
    var configs = getPackageConfigs();
    var map = new Map();
    configs.forEach(function (c, i) {
      map.set(c.id, {
        id: c.id,
        nama: c.nama || c.id,
        bank: c.bank || "",
        order: i,
        attempts: []
      });
    });
    history.forEach(function (h) {
      var key = h.id || h.nama;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          nama: h.nama || key,
          bank: h.bank || "",
          order: 9999,
          attempts: []
        });
      }
      map.get(key).attempts.push(h);
    });
    return Array.from(map.values()).map(function (pkg) {
      var attempts = pkg.attempts.slice().sort(function (a, b) { return Number(a.date) - Number(b.date); });
      var last = attempts.length ? attempts[attempts.length - 1] : null;
      var totalScore = attempts.reduce(function (sum, x) { return sum + (Number(x.score) || 0); }, 0);
      var totalMax = attempts.reduce(function (sum, x) { return sum + (Number(x.max) || 0); }, 0);
      var totalQuestions = attempts.reduce(function (sum, x) { return sum + (Number(x.total) || 0); }, 0);
      var avg = attempts.length
        ? Math.round(attempts.reduce(function (sum, x) { return sum + pct(x); }, 0) / attempts.length)
        : 0;
      var best = attempts.length ? Math.max.apply(null, attempts.map(pct)) : 0;
      var weighted = totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0;
      return {
        id: pkg.id,
        nama: pkg.nama,
        bank: pkg.bank,
        order: pkg.order,
        attempts: attempts.length,
        last: last,
        avg: avg,
        best: best,
        totalScore: totalScore,
        totalMax: totalMax,
        totalQuestions: totalQuestions,
        weighted: weighted
      };
    }).sort(function (a, b) {
      if (a.attempts !== b.attempts) return b.attempts - a.attempts;
      var ad = a.last ? Number(a.last.date) : 0;
      var bd = b.last ? Number(b.last.date) : 0;
      if (ad !== bd) return bd - ad;
      return a.order - b.order;
    });
  }

  function renderCards(history) {
    var attempts = history.length;
    var average = 0;
    var totalScore = 0;
    var totalMax = 0;
    var totalQuestions = 0;
    var last = history.length ? history[history.length - 1] : null;
    var rows = buildPackageRows(history);
    var attemptedPackages = rows.filter(function (r) { return r.attempts > 0; }).length;

    history.forEach(function (x) {
      average += pct(x);
      totalScore += Number(x.score) || 0;
      totalMax += Number(x.max) || 0;
      totalQuestions += Number(x.total) || 0;
    });
    if (attempts) average = Math.round(average / attempts);
    var weighted = totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0;

    document.getElementById("statAttempts").textContent = String(attempts);
    document.getElementById("statAverage").textContent = attempts ? average + "%" : "0%";
    document.getElementById("statWeighted").textContent = weighted + "%";
    document.getElementById("statPackages").textContent = attemptedPackages + "/" + rows.length;
    document.getElementById("statPackagesMeta").textContent = rows.length
      ? attemptedPackages + " paket sudah dikerjakan"
      : "Belum ada paket";
    document.getElementById("statQuestions").textContent = String(totalQuestions);
    document.getElementById("statLast").textContent = last ? fmtDate(last.date) + " " + fmtTime(last.date) : "Belum ada";
    document.getElementById("statLastMeta").textContent = last
      ? (last.nama || "Ujian") + " · " + pct(last) + "%"
      : "Kerjakan satu latihan terlebih dahulu";

    if (note) note.textContent = attempts ? attempts + " catatan tersimpan" : "Belum ada catatan";
  }

  function drawChart(history) {
    if (!chart) return;
    var dpr = window.devicePixelRatio || 1;
    var rect = chart.getBoundingClientRect();
    var W = Math.max(320, Math.floor(rect.width || 800));
    var H = 360;
    chart.width = Math.floor(W * dpr);
    chart.height = Math.floor(H * dpr);
    chart.style.height = H + "px";
    var ctx = chart.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (!history.length) {
      if (empty) empty.classList.remove("hidden");
      return;
    }
    if (empty) empty.classList.add("hidden");

    var data = history.slice(-30);
    var pad = { l: 46, r: 16, t: 18, b: 42 };
    var plotW = W - pad.l - pad.r;
    var plotH = H - pad.t - pad.b;
    var n = data.length;
    var slot = plotW / Math.max(1, n);
    var barW = Math.max(6, Math.min(42, slot * 0.58));

    // garis grid + sumbu 0/50/100
    ctx.strokeStyle = "#e2e8f0";
    ctx.fillStyle = "#64748b";
    ctx.font = "11px system-ui, sans-serif";
    ctx.lineWidth = 1;
    [0, 50, 100].forEach(function (v) {
      var y = pad.t + plotH - (v / 100) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(W - pad.r, y);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(String(v) + "%", pad.l - 8, y + 4);
    });

    var baseline = pad.t + plotH;
    ctx.strokeStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(pad.l, baseline);
    ctx.lineTo(W - pad.r, baseline);
    ctx.stroke();

    var points = [];
    data.forEach(function (x, i) {
      var value = Math.max(0, Math.min(100, pct(x)));
      var barX = pad.l + slot * (i + 0.5) - barW / 2;
      var barH = (value / 100) * plotH;
      var barY = baseline - barH;
      var color = value >= 80 ? "#059669" : value >= 50 ? "#d97706" : "#dc2626";
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(barX, barY, barW, Math.max(2, barH), 4) : ctx.rect(barX, barY, barW, Math.max(2, barH));
      ctx.fill();
      ctx.globalAlpha = 1;
      points.push({ x: pad.l + slot * (i + 0.5), y: barY, value: value, label: fmtDate(x.date) + " " + fmtTime(x.date) });
    });

    // garis tren di tengah nilai tiap soal
    if (points.length > 1) {
      ctx.strokeStyle = "#1d4ed8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      points.forEach(function (p, i) {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // label x untuk beberapa titik
    ctx.fillStyle = "#64748b";
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "center";
    var step = Math.ceil(n / 8);
    points.forEach(function (p, i) {
      if (i % step === 0 || i === n - 1) {
        ctx.fillText(String(i + 1), p.x, baseline + 18);
      }
    });
    ctx.textAlign = "left";
    ctx.fillText("Pengerjaan " + (n > 30 ? "3 terakhir" : "semua") + (n > 30 ? " (terakhir)" : ""), pad.l, H - 6);
  }

  function renderPackageSummary(history) {
    var box = document.getElementById("packageTable");
    var meta = document.getElementById("packageMeta");
    if (!box) return;
    var rows = buildPackageRows(history);
    var attempted = rows.filter(function (r) { return r.attempts > 0; }).length;
    if (meta) meta.textContent = attempted + " dari " + rows.length + " paket dikerjakan · " + history.length + " catatan";

    if (!history.length) {
      box.innerHTML = '<div class="empty-state">Belum ada riwayat pengerjaan. Selesaikan satu latihan atau ujian untuk mulai melihat ringkasan per paket.</div>';
      return;
    }

    var body = rows.map(function (r) {
      var lastHtml = r.last
        ? Number(r.last.score) + "/" + Number(r.last.max) + '<br><span class="muted">' + pct(r.last) + '%</span>'
        : "—";
      var avgHtml = r.attempts
        ? "<strong>" + r.avg + "%</strong><div class=\"mini-bar\"><span style=\"width:" + Math.max(0, Math.min(100, r.avg)) + "%\"></span></div>"
        : "—";
      var bestHtml = r.attempts ? r.best + "%" : "—";
      var combinedHtml = r.totalMax > 0
        ? Number(r.totalScore) + "/" + Number(r.totalMax) + '<br><span class="muted">' + r.weighted + "%</span>"
        : "—";
      var questionsHtml = r.attempts ? r.totalQuestions : "—";
      var cls = r.attempts ? "" : "is-empty";
      return "<tr class=\"" + cls + "\">" +
        '<td><div class="pkg-name"><strong>' + escapeHtml(r.nama) + '</strong><small>' + escapeHtml(r.bank || r.id) + "</small></div></td>" +
        "<td>" + (r.attempts ? r.attempts + " kali" : "Belum") + "</td>" +
        "<td>" + lastHtml + "</td>" +
        "<td>" + avgHtml + "</td>" +
        "<td>" + bestHtml + "</td>" +
        "<td>" + combinedHtml + "</td>" +
        "<td>" + questionsHtml + "</td>" +
      "</tr>";
    }).join("");

    var allScore = history.reduce(function (sum, x) { return sum + (Number(x.score) || 0); }, 0);
    var allMax = history.reduce(function (sum, x) { return sum + (Number(x.max) || 0); }, 0);
    var allQuestions = history.reduce(function (sum, x) { return sum + (Number(x.total) || 0); }, 0);
    var allAvg = history.length
      ? Math.round(history.reduce(function (sum, x) { return sum + pct(x); }, 0) / history.length)
      : 0;
    var allBest = history.length ? Math.max.apply(null, history.map(pct)) : 0;
    var last = history[history.length - 1];
    var combinedAll = allMax > 0 ? Math.round((allScore / allMax) * 100) : 0;

    body += "<tr class=\"is-total\">" +
      "<td><div class=\"pkg-name\"><strong>SEMUA PAKET</strong><small>Total gabungan</small></div></td>" +
      "<td>" + history.length + " catatan</td>" +
      "<td>" + (last ? Number(last.score) + "/" + Number(last.max) + '<br><span class="muted">' + pct(last) + "%</span>" : "—") + "</td>" +
      "<td><strong>" + allAvg + "%</strong><div class=\"mini-bar\"><span style=\"width:" + allAvg + "%\"></span></div></td>" +
      "<td>" + allBest + "%</td>" +
      "<td>" + Number(allScore) + "/" + Number(allMax) + '<br><span class="muted">' + combinedAll + "%</span></td>" +
      "<td>" + allQuestions + "</td>" +
    "</tr>";

    box.innerHTML = '<table class="history-table package-table"><colgroup>' +
      '<col style="width:24%"><col style="width:11%"><col style="width:16%"><col style="width:18%"><col style="width:12%"><col style="width:20%"><col style="width:15%">' +
      "</colgroup><thead><tr>" +
      "<th>Paket</th><th>Dikerjakan</th><th>Skor terakhir</th><th>Rata-rata</th><th>Tertinggi</th><th>Gabungan</th><th>Total soal</th>" +
      "</tr></thead><tbody>" + body + "</tbody></table>";
  }

  function renderTable(history) {
    var box = document.getElementById("historyTable");
    if (!history.length) {
      box.innerHTML = '<div class="empty-state">Belum ada riwayat. Selesaikan latihan atau ujian untuk mulai mencatat.</div>';
      return;
    }
    var rows = history.slice().reverse().map(function (x, i) {
      return '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><strong>' + (x.nama || "Ujian") + '</strong><br><span class="muted">' + (x.bank || x.kategori || "") + '</span></td>' +
        '<td>' + fmtDate(x.date) + '<br><span class="muted">' + fmtTime(x.date) + '</span></td>' +
        '<td>' + Number(x.score) + '/' + Number(x.max) + '<br><span class="muted">' + pct(x) + '%</span></td>' +
        '<td>' + (Number(x.correct) || 0) + ' benar<br>' + (Number(x.wrong) || 0) + ' salah/kosong</td>' +
        '<td>' + fmtDuration(x.duration) + '</td>' +
        '<td>' + (x.timeUp ? "Waktu habis" : "Selesai") + '</td>' +
        '</tr>';
    }).join("");
    box.innerHTML = '<table class="history-table"><thead><tr>' +
      '<th>#</th><th>Quiz</th><th>Tanggal / jam</th><th>Skor</th><th>Benar / Salah</th><th>Durasi</th><th>Status</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function render() {
    var history = readHistory().sort(function (a, b) { return Number(a.date) - Number(b.date); });
    renderCards(history);
    renderPackageSummary(history);
    drawChart(history);
    renderTable(history);
  }

  var reset = document.getElementById("btnResetHistory");
  if (reset) {
    reset.addEventListener("click", function () {
      if (!window.confirm("Hapus semua statistik pengerjaan di browser ini?")) return;
      try { localStorage.removeItem(KEY); } catch (e) {}
      render();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
  else render();

  window.renderStats = render;
})();