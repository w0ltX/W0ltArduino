(function () {
  const API = (window.W0LT_CONFIG && window.W0LT_CONFIG.API_BASE) || "/api";
  const STORAGE_KEY = "w0lt_cloud_class_v1";

  let activeClass = null; // { role: 'teacher'|'student', code, title, teacherName, memberToken, memberId }
  let assignedVer = 0;
  let broadcastVer = 0;
  let lastAnnouncementTs = 0;
  let syncTimer = null;
  let lastSyncHash = "";
  let teacherTab = "students"; // "students" | "task" | "log"
  let searchQuery = "";
  let liveWatch = true;
  let roomOpen = true;
  let newJoinAllowed = true;
  let classLogs = [];
  let liveEditMember = null; // { id, label }
  let liveEditLastHash = "";
  let liveEditTimer = null;

  const style = document.createElement("style");
  style.textContent = `
    .w0lt-tp-modal {
      width: 96vw; max-width: 1180px; max-height: 90vh; overflow-y: auto;
      background: var(--bg-panel); color: var(--text);
      border: 1px solid var(--border); border-radius: 14px;
      box-shadow: var(--shadow); padding: 18px 22px;
    }
    .w0lt-tp-title { font-size: 1.05rem; font-weight: 800; margin: 0 0 12px; }
    .w0lt-tp-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
    .w0lt-tp-pill {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 5px 11px; border-radius: 999px; border: 1px solid var(--border);
      background: var(--bg-panel); color: var(--text); font-size: 0.77rem; font-weight: 600;
      cursor: pointer; white-space: nowrap;
    }
    .w0lt-tp-pill:hover { border-color: var(--accent2); background: var(--bg-hover); }
    .w0lt-tp-pill.active { border-color: var(--accent2); color: var(--accent2); background: rgba(0, 229, 255, 0.08); }
    .w0lt-tp-input {
      background: var(--bg-input); border: 1px solid var(--border); border-radius: 8px;
      padding: 7px 11px; color: var(--text); font-size: 0.82rem; outline: none;
    }
    .w0lt-tp-input:focus { border-color: var(--accent2); }
    .w0lt-tp-fullbtn {
      width: 100%; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--bg-panel); color: var(--text); font-size: 0.8rem; font-weight: 700;
      cursor: pointer; text-align: center;
    }
    .w0lt-tp-fullbtn:hover { border-color: var(--accent2); background: var(--bg-hover); }
    .w0lt-tp-stats { font-size: 0.8rem; color: var(--text-muted); margin-left: 4px; }
    .w0lt-live-banner {
      position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 1180;
      display: none; align-items: center; gap: 10px; padding: 8px 14px; border-radius: 999px;
      background: #dc2626; color: #fff; font-size: 0.8rem; font-weight: 800;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    }
    .w0lt-live-banner.show { display: flex; }
    .w0lt-task-banner {
      position: fixed; top: 58px; left: 50%; transform: translateX(-50%); z-index: 1140;
      display: none; align-items: center; gap: 10px; padding: 6px 14px; border-radius: 999px;
      background: var(--bg-panel); color: var(--text); border: 1px solid var(--accent2);
      font-size: 0.78rem; font-weight: 700; box-shadow: var(--shadow);
    }
    .w0lt-task-banner.show { display: flex; }
  `;
  document.head.appendChild(style);

  const backdrop = document.createElement("div");
  backdrop.className = "w0lt-cloud-backdrop";
  backdrop.innerHTML = `<div class="w0lt-cloud-modal" role="dialog" aria-modal="true"></div>`;
  document.body.appendChild(backdrop);

  const modal = backdrop.querySelector(".w0lt-cloud-modal");
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  const liveBanner = document.createElement("div");
  liveBanner.className = "w0lt-live-banner";
  document.body.appendChild(liveBanner);

  const taskBanner = document.createElement("div");
  taskBanner.className = "w0lt-task-banner";
  document.body.appendChild(taskBanner);

  function stopLiveEdit() {
    if (liveEditTimer) {
      clearInterval(liveEditTimer);
      liveEditTimer = null;
    }
    liveEditMember = null;
    liveEditLastHash = "";
    liveBanner.classList.remove("show");
  }

  async function startLiveEdit(memberId, label) {
    if (!activeClass) return;
    stopLiveEdit();
    try {
      const res = await api(`/classes/${activeClass.code}/member/${memberId}`);
      if (res.member && res.member.snapshot) {
        applyRemoteSnapshot(res.member.snapshot, `🔴 Okul No ${label} ile canlı bağlantı kuruldu!`);
      } else {
        toast(`🔴 Okul No ${label} ile canlı bağlantı kuruldu! Düzenlemelerin öğrencinin ekranına gidecek.`);
      }
      liveEditMember = { id: memberId, label };
      liveEditLastHash = JSON.stringify(getSnapshot() || {});
      addLog("Canlı bağlan ve düzenle başladı: Okul No " + label);
      closeModal();

      liveBanner.innerHTML = `
        <span>🔴 CANLI DÜZENLEME — Okul No: ${escapeHtml(label)}</span>
        <button class="btn btn-sm" style="background:#fff;color:#111;border:none" id="w0ltStopLiveEdit" type="button">✕ Bağlantıyı Kes</button>
      `;
      liveBanner.classList.add("show");
      liveBanner.querySelector("#w0ltStopLiveEdit").onclick = () => {
        addLog("Canlı bağlantı kesildi: Okul No " + label);
        stopLiveEdit();
        toast("Canlı bağlantı kesildi.");
      };

      liveEditTimer = setInterval(async () => {
        if (!liveEditMember || !activeClass) return stopLiveEdit();
        const snap = getSnapshot();
        if (!snap) return;
        const hash = JSON.stringify(snap);
        if (hash !== liveEditLastHash) {
          liveEditLastHash = hash;
          await api("/classes/" + activeClass.code + "/assign", {
            method: "POST",
            body: JSON.stringify({ memberId: liveEditMember.id, snapshot: snap }),
          }).catch(() => {});
        }
      }, 1500);
    } catch (err) {
      toast(err.message, "warn");
    }
  }

  function updateTaskBanner(taskText, timerEnd) {
    const remMs = timerEnd ? Math.max(0, timerEnd - Date.now()) : 0;
    if (!taskText && !remMs) {
      taskBanner.classList.remove("show");
      return;
    }
    const mins = Math.floor(remMs / 60000);
    const secs = Math.floor((remMs % 60000) / 1000);
    const timeStr = timerEnd ? (remMs > 0 ? `⏱️ ${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}` : "⏱️ Süre doldu!") : "";
    taskBanner.innerHTML = `
      ${taskText ? `<span>🎯 ${escapeHtml(taskText)}</span>` : ""}
      ${timeStr ? `<span style="color:var(--accent2)">${timeStr}</span>` : ""}
    `;
    taskBanner.classList.add("show");
  }

  function closeModal() {
    backdrop.classList.remove("open");
  }

  function toast(msg, type) {
    if (window.__w0lt && typeof window.__w0lt.toast === "function") {
      window.__w0lt.toast(msg, type);
    }
  }

  function addLog(msg) {
    const t = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    classLogs.unshift(`[${t}] ${msg}`);
    if (classLogs.length > 50) classLogs.pop();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function api(path, opts = {}) {
    const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (activeClass && activeClass.memberToken) {
      headers["X-Member-Token"] = activeClass.memberToken;
    }
    const res = await fetch(API + path, { credentials: "same-origin", ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "İşlem başarısız (" + res.status + ")");
    return data;
  }

  function getSnapshot() {
    const W = window.__w0lt;
    if (!W || typeof W.p2pPayload !== "function") return null;
    return Object.assign({ version: 3, policy: W.state.policy }, W.p2pPayload());
  }

  function applyRemoteSnapshot(snap, msg) {
    const W = window.__w0lt;
    if (!W || typeof W.applySnapshot !== "function" || !snap) return;
    W.pushHistory();
    W.applySnapshot(snap);
    if (snap.title) {
      W.state.title = snap.title;
      const inp = document.getElementById("projectTitle");
      if (inp) inp.value = snap.title;
    }
    if (msg) toast(msg);
  }

  function applyRemotePolicy(policy) {
    const W = window.__w0lt;
    if (!W || !W.state || !policy) return;
    W.state.policy = Object.assign({}, W.state.policy, policy);
    if (policy.announcement && policy.announcementTs && policy.announcementTs > lastAnnouncementTs) {
      lastAnnouncementTs = policy.announcementTs;
      toast("📢 Öğretmen Duyurusu: " + policy.announcement);
    }
  }

  function saveSession() {
    try {
      if (activeClass) localStorage.setItem(STORAGE_KEY, JSON.stringify(activeClass));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) activeClass = JSON.parse(raw);
    } catch {}
  }

  function updateClassButtons() {
    const btn = document.getElementById("btnCloudClass");
    if (btn) {
      if (activeClass) {
        btn.textContent = "🏫 Oda: " + activeClass.code;
        btn.classList.add("btn-run");
        btn.title = activeClass.title + " (" + (activeClass.role === "teacher" ? "Öğretmen" : "Öğrenci") + ")";
      } else {
        btn.textContent = "🏫 Sınıf";
        btn.classList.remove("btn-run");
        btn.title = "Sınıf aç veya sınıf koduyla katıl";
      }
    }
  }

  function stopSyncLoop() {
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
  }

  function startSyncLoop() {
    stopSyncLoop();
    if (!activeClass) return;

    const tick = async () => {
      if (!activeClass) return stopSyncLoop();
      try {
        if (activeClass.role === "student") {
          const snap = getSnapshot();
          if (snap) {
            const hash = JSON.stringify(snap);
            if (hash !== lastSyncHash) {
              lastSyncHash = hash;
              await api("/classes/" + activeClass.code + "/sync", {
                method: "POST",
                body: JSON.stringify({ snapshot: snap }),
              }).catch(() => {});
            }
          }
          const st = await api(
            `/classes/${activeClass.code}/state?assignedVer=${assignedVer}&broadcastVer=${broadcastVer}`
          );
          if (st.class && !st.class.isActive) {
            toast("Öğretmen odayı kapattı.", "warn");
            leaveClass();
            return;
          }
          if (st.policy) {
            const eff = Object.assign({}, st.policy);
            if (st.isAllowed === false) {
              eff.lockCircuit = true;
              eff.lockCode = true;
              eff.lockClear = true;
            }
            applyRemotePolicy(eff);
          }
          if (st.class) updateTaskBanner(st.class.taskText, st.class.timerEnd);
          if (st.assignedSnapshot && st.assignedVersion > assignedVer) {
            assignedVer = st.assignedVersion;
            applyRemoteSnapshot(st.assignedSnapshot, "📢 Öğretmen senin için yeni proje ayarladı!");
            lastSyncHash = JSON.stringify(getSnapshot() || {});
          } else if (st.broadcastSnapshot && st.broadcastVersion > broadcastVer) {
            broadcastVer = st.broadcastVersion;
            applyRemoteSnapshot(st.broadcastSnapshot, "📢 Öğretmen tüm sınıfa yeni proje gönderdi!");
            lastSyncHash = JSON.stringify(getSnapshot() || {});
          }
        } else if (activeClass.role === "teacher" && liveWatch && backdrop.classList.contains("open")) {
          // Only refresh if user is not typing inside an input
          const ae = document.activeElement;
          if (!ae || (ae.tagName !== "INPUT" && ae.tagName !== "TEXTAREA")) {
            renderTeacherPanel(true);
          }
        }
      } catch {}
    };

    tick();
    syncTimer = setInterval(tick, 3500);
  }

  function leaveClass() {
    stopLiveEdit();
    taskBanner.classList.remove("show");
    activeClass = null;
    assignedVer = 0;
    broadcastVer = 0;
    lastAnnouncementTs = 0;
    lastSyncHash = "";
    stopSyncLoop();
    saveSession();
    updateClassButtons();
    closeModal();
  }

  // ===== MODALS =====
  function openClassModal(defaultTab = "join") {
    backdrop.classList.add("open");
    if (activeClass) {
      if (activeClass.role === "teacher") {
        modal.className = "w0lt-tp-modal";
        return renderTeacherPanel(false);
      }
      modal.className = "w0lt-cloud-modal";
      return renderStudentPanel();
    }
    modal.className = "w0lt-cloud-modal";
    renderEntryPanel(defaultTab);
  }

  async function renderEntryPanel(tab = "join") {
    let me = null;
    try {
      const r = await api("/auth/me");
      me = r.user || null;
    } catch {}

    modal.innerHTML = `
      <div class="w0lt-cloud-head">
        <h3>🏫 Bulut Sınıfı</h3>
        <button class="btn btn-sm" id="clsClose" type="button">✕</button>
      </div>
      <div class="w0lt-cloud-tabs">
        <button class="w0lt-cloud-tab ${tab === "join" ? "active" : ""}" data-ctab="join" type="button">🚪 Sınıf Koduyla Katıl</button>
        <button class="w0lt-cloud-tab ${tab === "create" ? "active" : ""}" data-ctab="create" type="button">👨‍🏫 Öğretmen: Oda Aç</button>
      </div>
      <div class="w0lt-cloud-err" id="clsErr"></div>
      ${
        tab === "join"
          ? `
        <form id="clsJoinForm">
          <div class="w0lt-cloud-field">
            <label>Oda / Sınıf Kodu (6 haneli)</label>
            <input name="code" required maxlength="10" style="text-transform:uppercase;font-weight:800;letter-spacing:2px;font-size:1.05rem" placeholder="9TAO9Z" />
          </div>
          <div class="w0lt-cloud-field">
            <label>Okul Numarası (Zorunlu)</label>
            <input name="schoolNo" required placeholder="ör. 412" />
          </div>
          <button class="btn btn-cyan" style="width:100%;padding:9px" type="submit">🚪 Sınıfa Katıl</button>
        </form>
      `
          : `
        ${
          !me
            ? `<div style="padding:14px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--border);text-align:center">
                 <div style="font-weight:700;margin-bottom:8px">Oda açmak için önce hesabına giriş yapmalısın.</div>
                 <button class="btn btn-cyan" id="clsNeedLogin" type="button">👤 Giriş Yap / Kayıt Ol</button>
               </div>`
            : `<form id="clsCreateForm">
                 <div class="w0lt-cloud-field">
                   <label>Sınıf / Ders Adı</label>
                   <input name="title" required value="Arduino Dersi" placeholder="ör. 10-A Robotik Dersi" />
                 </div>
                 <div class="w0lt-cloud-field">
                   <label>Sınıf Türü</label>
                   <select name="classType">
                     <option value="onetime">⏱️ Tek Seferlik Bulut Sınıf (Derslik)</option>
                     <option value="permanent">♾️ Süresiz Bulut Sınıf (Kalıcı Kod)</option>
                   </select>
                 </div>
                 <button class="btn btn-run" style="width:100%;padding:9px" type="submit">🏫 Sınıf Aç ve Kod Üret</button>
               </form>
               <div id="clsMyActiveList" style="margin-top:14px"></div>`
        }
      `
      }
    `;

    modal.querySelector("#clsClose").onclick = closeModal;
    modal.querySelectorAll(".w0lt-cloud-tab").forEach((b) => {
      b.onclick = () => renderEntryPanel(b.dataset.ctab);
    });

    const errBox = modal.querySelector("#clsErr");
    const showErr = (m) => {
      errBox.textContent = m;
      errBox.classList.add("show");
    };

    const joinForm = modal.querySelector("#clsJoinForm");
    if (joinForm) {
      joinForm.onsubmit = async (e) => {
        e.preventDefault();
        errBox.classList.remove("show");
        const fd = new FormData(joinForm);
        const body = Object.fromEntries(fd.entries());
        try {
          const res = await api("/classes/join", { method: "POST", body: JSON.stringify(body) });
          activeClass = {
            role: "student",
            code: res.class.code,
            title: res.class.title,
            teacherName: res.class.teacherName,
            memberId: res.memberId,
            memberToken: res.memberToken,
          };
          assignedVer = 0;
          broadcastVer = 0;
          saveSession();
          updateClassButtons();
          startSyncLoop();
          const home = document.getElementById("w0ltHomeOverlay");
          if (home) home.classList.remove("open");
          toast("Sınıfa katıldın: " + res.class.title);
          renderStudentPanel();
        } catch (err) {
          showErr(err.message);
        }
      };
    }

    const needLogin = modal.querySelector("#clsNeedLogin");
    if (needLogin) {
      needLogin.onclick = () => {
        closeModal();
        const accBtn = document.getElementById("btnCloudAccount");
        if (accBtn) accBtn.click();
      };
    }

    const createForm = modal.querySelector("#clsCreateForm");
    if (createForm) {
      createForm.onsubmit = async (e) => {
        e.preventDefault();
        errBox.classList.remove("show");
        const fd = new FormData(createForm);
        try {
          const res = await api("/classes", {
            method: "POST",
            body: JSON.stringify({ title: fd.get("title"), classType: fd.get("classType") || "onetime" }),
          });
          activeClass = {
            role: "teacher",
            code: res.class.code,
            title: res.class.title,
            classType: res.class.classType || "onetime",
            teacherName: res.class.teacherName,
          };
          classLogs = [];
          addLog("Oda açıldı: " + res.class.code);
          saveSession();
          updateClassButtons();
          startSyncLoop();
          const home = document.getElementById("w0ltHomeOverlay");
          if (home) home.classList.remove("open");
          toast("Oda açıldı! Kod: " + res.class.code);
          modal.className = "w0lt-tp-modal";
          renderTeacherPanel(false);
        } catch (err) {
          showErr(err.message);
        }
      };

      api("/classes/mine")
        .then(({ classes }) => {
          const box = modal.querySelector("#clsMyActiveList");
          if (!box || !classes || !classes.length) return;
          box.innerHTML = `<div style="font-size:0.74rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;margin-bottom:6px">Açık Odaların</div>`;
          for (const c of classes) {
            const row = document.createElement("div");
            row.className = "w0lt-cloud-proj";
            row.style.marginBottom = "6px";
            row.innerHTML = `
              <div>
                <div class="w0lt-cloud-proj-title">${escapeHtml(c.title)} <span class="w0lt-cloud-badge">${escapeHtml(c.code)}</span> <span style="font-size:0.7rem;color:var(--accent2);font-weight:700">${c.class_type === "permanent" ? "♾️ Süresiz" : "⏱️ Tek Seferlik"}</span></div>
                <div class="w0lt-cloud-proj-meta">${c.member_count || 0} öğrenci katıldı</div>
              </div>
              <button class="btn btn-sm btn-cyan" type="button">Yönet</button>
            `;
            row.querySelector("button").onclick = () => {
              activeClass = { role: "teacher", code: c.code, title: c.title, teacherName: me.displayName };
              saveSession();
              updateClassButtons();
              startSyncLoop();
              modal.className = "w0lt-tp-modal";
              renderTeacherPanel(false);
            };
            box.appendChild(row);
          }
        })
        .catch(() => {});
    }
  }

  // ===== ÖĞRETMEN PANELİ (WIDE PILL LAYOUT) =====
  async function renderTeacherPanel(silent = false) {
    if (!activeClass) return;
    let st = null;
    try {
      st = await api("/classes/" + activeClass.code + "/state");
    } catch (err) {
      if (!silent) toast(err.message, "warn");
      return;
    }

    const policy = st.policy || {};
    const members = st.members || [];
    roomOpen = !(st.class && st.class.isLocked);
    newJoinAllowed = policy.newJoinAllowed !== false;
    const now = Date.now();
    const onlineCount = members.filter((m) => now - (m.last_seen || 0) < 15000).length;
    const submittedCount = members.filter((m) => m.has_snapshot).length;
    const handCount = members.filter((m) => m.hand_raised).length;
    const graded = members.filter((m) => m.grade !== null && m.grade !== undefined);
    const avgGrade = graded.length ? (graded.reduce((a, b) => a + Number(b.grade), 0) / graded.length).toFixed(1) : "-";

    const filtered = searchQuery
      ? members.filter((m) => {
          const q = searchQuery.toLowerCase();
          return (
            String(m.display_name || "").toLowerCase().includes(q) ||
            String(m.school_no || "").toLowerCase().includes(q)
          );
        })
      : members;

    const isPermanent = (st.class && st.class.classType === "permanent") || activeClass.classType === "permanent";
    modal.className = "w0lt-tp-modal";
    modal.innerHTML = `
      <div class="w0lt-tp-title">Öğretmen Paneli — Oda: ${escapeHtml(activeClass.code)} (${onlineCount} çevrimiçi / ${members.length}) <span class="w0lt-cloud-badge" style="margin-left:6px">${isPermanent ? "♾️ Süresiz Bulut Sınıf" : "⏱️ Tek Seferlik"}</span></div>

      <div class="w0lt-tp-row">
        <button class="w0lt-tp-pill" id="tpCopyCode" type="button">Kodu kopyala</button>
        <button class="w0lt-tp-pill" id="tpToggleRoom" type="button">${roomOpen ? "🔓 Oda açık" : "🔒 Oda kilitli"}</button>
        <button class="w0lt-tp-pill" id="tpPullAll" type="button">Tümünü çek</button>
        <button class="w0lt-tp-pill ${liveWatch ? "active" : ""}" id="tpLiveWatch" type="button">▶ Canlı izle</button>
        <button class="w0lt-tp-pill" id="tpRevokeAll" type="button">Herkesin iznini al</button>
        <button class="w0lt-tp-pill" id="tpAllowAll" type="button">Herkese izin ver</button>
        <button class="w0lt-tp-pill" id="tpNewJoin" type="button">${newJoinAllowed ? "Yeni gelen: izinli" : "Yeni gelen: kilitli"}</button>
        <button class="w0lt-tp-pill" id="tpPushAll" type="button">Devremi herkese gönder</button>
        <button class="w0lt-tp-pill" id="tpTempPublish" type="button">📌 Devremi geçici yayınla</button>
        <input class="w0lt-tp-input" id="tpDuration" style="width:128px" placeholder="dk (boş: süresiz)" />
        <button class="w0lt-tp-pill" id="tpCsv" type="button">Not CSV</button>
        <button class="w0lt-tp-pill" id="tpDownloadAll" type="button">📁 Çek ve klasörle indir</button>
      </div>

      <div class="w0lt-tp-row">
        <input class="w0lt-tp-input" id="tpAnnounceInput" style="width:200px" placeholder="Herkese duyuru" />
        <button class="w0lt-tp-pill" id="tpAnnounceSend" type="button">Gönder</button>
        <input class="w0lt-tp-input" id="tpSearchInput" style="width:200px" value="${escapeHtml(searchQuery)}" placeholder="Ara: no / ad" />
        <button class="w0lt-tp-pill" id="tpSearchBtn" type="button">Ara</button>
      </div>

      <div class="w0lt-tp-row">
        <button class="w0lt-tp-pill ${teacherTab === "students" ? "active" : ""}" data-tptab="students" type="button">👥 Öğrenciler</button>
        <button class="w0lt-tp-pill ${teacherTab === "task" ? "active" : ""}" data-tptab="task" type="button">🎯 Görev &amp; Süre</button>
        <button class="w0lt-tp-pill ${teacherTab === "log" ? "active" : ""}" data-tptab="log" type="button">📜 Günlük</button>
        <span class="w0lt-tp-stats">✋ ${handCount} · teslim ${submittedCount}/${members.length} · ortalama ${avgGrade}</span>
      </div>

      <div id="tpContent" style="margin:12px 0 14px"></div>

      <div style="margin-bottom:10px">
        <button class="w0lt-tp-fullbtn" id="tpCloseRoom" type="button">Odayı kapat</button>
      </div>
      <div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:8px">Oda kodunu öğrencilere ver.</div>
      <div>
        <button class="w0lt-tp-fullbtn" id="tpCloseModal" type="button">Kapat</button>
      </div>
    `;

    // Wire Row 1
    modal.querySelector("#tpCopyCode").onclick = () => {
      navigator.clipboard?.writeText(activeClass.code);
      toast("Oda kodu kopyalandı: " + activeClass.code);
    };
    modal.querySelector("#tpToggleRoom").onclick = async () => {
      const nextLocked = roomOpen;
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ isLocked: nextLocked }),
      });
      roomOpen = !nextLocked;
      addLog(roomOpen ? "Oda açıldı" : "Oda kilitlendi");
      toast(roomOpen ? "Oda yeni girişlere açıldı." : "Oda kilitlendi.");
      renderTeacherPanel(false);
    };
    modal.querySelector("#tpPullAll").onclick = () => {
      addLog("Tüm öğrenci durumları çekildi");
      toast("Öğrenci listesi güncellendi.");
      renderTeacherPanel(false);
    };
    modal.querySelector("#tpLiveWatch").onclick = () => {
      liveWatch = !liveWatch;
      toast(liveWatch ? "Canlı izleme açık." : "Canlı izleme duraklatıldı.");
      renderTeacherPanel(false);
    };
    modal.querySelector("#tpRevokeAll").onclick = async () => {
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ setAllAllowed: false, policy: { ...policy, lockCircuit: true, lockCode: true, lockClear: true } }),
      });
      addLog("Herkesin düzenleme izni alındı");
      toast("Herkesin izni alındı (devre & kod kilitli).");
      renderTeacherPanel(false);
    };
    modal.querySelector("#tpAllowAll").onclick = async () => {
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ setAllAllowed: true, policy: { ...policy, lockCircuit: false, lockCode: false, lockClear: false } }),
      });
      addLog("Herkese düzenleme izni verildi");
      toast("Herkese izin verildi.");
      renderTeacherPanel(false);
    };
    modal.querySelector("#tpNewJoin").onclick = async () => {
      const nextVal = !newJoinAllowed;
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ policy: { ...policy, newJoinAllowed: nextVal } }),
      });
      newJoinAllowed = nextVal;
      addLog("Yeni gelen ayarı: " + (nextVal ? "izinli" : "kilitli"));
      renderTeacherPanel(false);
    };
    modal.querySelector("#tpPushAll").onclick = async () => {
      const snap = getSnapshot();
      if (!snap) return toast("Proje okunamadı.", "warn");
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ memberId: "all", snapshot: snap }),
      });
      addLog("Devre tüm sınıfa gönderildi");
      toast("Devren tüm sınıfa gönderildi!");
    };
    modal.querySelector("#tpTempPublish").onclick = async () => {
      const snap = getSnapshot();
      if (!snap) return toast("Proje okunamadı.", "warn");
      const dk = modal.querySelector("#tpDuration").value.trim();
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ memberId: "all", snapshot: snap }),
      });
      addLog("Devre geçici yayınlandı" + (dk ? ` (${dk} dk)` : " (süresiz)"));
      toast("Devren yayınlandı" + (dk ? ` (${dk} dk)` : "") + "!");
    };
    modal.querySelector("#tpCsv").onclick = () => {
      const rows = [["Okul No", "Durum", "İzin", "Teslim", "Not"]];
      for (const m of members) {
        const on = now - (m.last_seen || 0) < 15000 ? "Çevrimiçi" : "Çevrimdışı";
        rows.push([
          m.school_no || m.display_name || "",
          on,
          m.is_allowed ? "İzinli" : "Kilitli",
          m.has_snapshot ? "Var" : "Yok",
          m.grade !== null && m.grade !== undefined ? String(m.grade) : "",
        ]);
      }
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `sinif_${activeClass.code}_notlar.csv`;
      a.click();
      toast("CSV indirildi.");
    };
    modal.querySelector("#tpDownloadAll").onclick = async () => {
      if (!members.length) return toast("İndirilecek öğrenci yok.", "warn");
      const bundle = [];
      for (const m of members) {
        if (!m.has_snapshot) continue;
        try {
          const r = await api(`/classes/${activeClass.code}/member/${m.id}`);
          if (r.member && r.member.snapshot) {
            bundle.push({ name: m.display_name, schoolNo: m.school_no, snapshot: r.member.snapshot });
          }
        } catch {}
      }
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `sinif_${activeClass.code}_projeler.json`;
      a.click();
      toast(`${bundle.length} öğrenci projesi indirildi.`);
    };

    // Wire Row 2
    modal.querySelector("#tpAnnounceSend").onclick = async () => {
      const msg = modal.querySelector("#tpAnnounceInput").value.trim();
      if (!msg) return toast("Duyuru metni yazın.", "warn");
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ policy: { ...policy, announcement: msg, announcementTs: Date.now() } }),
      });
      modal.querySelector("#tpAnnounceInput").value = "";
      addLog("Duyuru gönderildi: " + msg);
      toast("Duyuru tüm sınıfa gönderildi!");
    };
    modal.querySelector("#tpSearchBtn").onclick = () => {
      searchQuery = modal.querySelector("#tpSearchInput").value.trim();
      renderTeacherPanel(false);
    };

    // Wire Tabs
    modal.querySelectorAll("[data-tptab]").forEach((b) => {
      b.onclick = () => {
        teacherTab = b.dataset.tptab;
        renderTeacherPanel(false);
      };
    });

    // Wire Bottom buttons
    modal.querySelector("#tpCloseRoom").onclick = async () => {
      if (!confirm("Bu odayı kalıcı olarak kapatmak istediğine emin misin?")) return;
      await api("/classes/" + activeClass.code + "/close", { method: "POST" }).catch(() => {});
      toast("Oda kapatıldı.");
      leaveClass();
    };
    modal.querySelector("#tpCloseModal").onclick = closeModal;

    // Render active tab content
    const content = modal.querySelector("#tpContent");
    if (teacherTab === "students") {
      if (!filtered.length) {
        content.innerHTML = `<div style="font-size:0.86rem;color:var(--text-muted);padding:4px 0">Henüz öğrenci yok.</div>`;
      } else {
        const list = document.createElement("div");
        list.className = "w0lt-cloud-proj-list";
        for (const m of filtered) {
          const online = now - (m.last_seen || 0) < 15000;
          const row = document.createElement("div");
          row.className = "w0lt-cloud-proj";
          const label = m.school_no || m.display_name || "-";
          row.innerHTML = `
            <div style="min-width:0">
              <div class="w0lt-cloud-proj-title">
                <span style="color:${online ? "var(--ok)" : "var(--text-muted)"}">●</span>
                Okul No: ${escapeHtml(label)}
                ${m.hand_raised ? `<span style="margin-left:6px;color:var(--warn)">✋ El kaldırdı</span>` : ""}
              </div>
              <div class="w0lt-cloud-proj-meta">${m.has_snapshot ? "Devresi hazır" : "Henüz devre yok"} · ${m.is_allowed ? "İzinli" : "🔒 Kilitli"}</div>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;align-items:center;flex-wrap:wrap">
              <input class="w0lt-tp-input" data-act="grade" type="number" min="0" max="100" style="width:64px;padding:4px 6px" placeholder="Not" value="${m.grade !== null && m.grade !== undefined ? m.grade : ""}" />
              ${m.hand_raised ? `<button class="w0lt-tp-pill" data-act="clearhand" type="button">✋ İndir</button>` : ""}
              <button class="w0lt-tp-pill" data-act="perm" type="button">${m.is_allowed ? "🔒 İznini al" : "🔓 İzin ver"}</button>
              <button class="w0lt-tp-pill" data-act="view" type="button">👁️ Aç</button>
              <button class="w0lt-tp-pill active" data-act="liveedit" type="button">🔗 Canlı bağlan düzenle</button>
              <button class="w0lt-tp-pill" data-act="assign" type="button">📤 Proje ata</button>
            </div>
          `;
          row.querySelector("[data-act=liveedit]").onclick = () => startLiveEdit(m.id, label);
          row.querySelector("[data-act=grade]").onchange = async (e) => {
            const val = e.target.value;
            await api("/classes/" + activeClass.code + "/assign", {
              method: "POST",
              body: JSON.stringify({ memberUpdate: { memberId: m.id, grade: val === "" ? null : Number(val) } }),
            });
            addLog("Okul No " + label + " notu: " + (val || "-"));
            toast("Not kaydedildi.");
            renderTeacherPanel(true);
          };
          const chBtn = row.querySelector("[data-act=clearhand]");
          if (chBtn) {
            chBtn.onclick = async () => {
              await api("/classes/" + activeClass.code + "/assign", {
                method: "POST",
                body: JSON.stringify({ memberUpdate: { memberId: m.id, handRaised: false } }),
              });
              renderTeacherPanel(false);
            };
          }
          row.querySelector("[data-act=perm]").onclick = async () => {
            await api("/classes/" + activeClass.code + "/assign", {
              method: "POST",
              body: JSON.stringify({ memberUpdate: { memberId: m.id, isAllowed: !m.is_allowed } }),
            });
            addLog("Okul No " + label + (!m.is_allowed ? " izin verildi" : " izni alındı"));
            renderTeacherPanel(false);
          };
          row.querySelector("[data-act=view]").onclick = async () => {
            try {
              const res = await api(`/classes/${activeClass.code}/member/${m.id}`);
              if (!res.member || !res.member.snapshot) {
                return toast("Bu öğrencinin henüz senkronize edilmiş devresi yok.", "warn");
              }
              applyRemoteSnapshot(res.member.snapshot, label + " numaralı öğrencinin devresi açıldı!");
              addLog("Okul No " + label + " devresi açıldı");
              closeModal();
            } catch (err) {
              toast(err.message, "warn");
            }
          };
          row.querySelector("[data-act=assign]").onclick = async () => {
            const snap = getSnapshot();
            if (!snap) return toast("Proje okunamadı.", "warn");
            try {
              await api("/classes/" + activeClass.code + "/assign", {
                method: "POST",
                body: JSON.stringify({ memberId: m.id, snapshot: snap }),
              });
              addLog("Okul No " + label + " için proje atandı");
              toast("Açık projen " + label + " numaralı öğrenciye atandı!");
            } catch (err) {
              toast(err.message, "warn");
            }
          };
          list.appendChild(row);
        }
        content.appendChild(list);
      }
    } else if (teacherTab === "task") {
      const curTask = (st.class && st.class.taskText) || "";
      content.innerHTML = `
        <div style="padding:12px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--border);margin-bottom:10px">
          <div style="font-weight:700;margin-bottom:8px">🎯 Görev &amp; Süre Ayarla</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <input class="w0lt-tp-input" id="tpTaskText" style="flex:1;min-width:220px" value="${escapeHtml(curTask)}" placeholder="Görev açıklaması (ör. 13. pine LED bağla ve yak)" />
            <input class="w0lt-tp-input" id="tpTaskMins" type="number" min="0" max="180" style="width:110px" placeholder="Süre (dk)" />
            <button class="w0lt-tp-pill active" id="tpTaskStart" type="button">▶ Görevi Başlat</button>
            <button class="w0lt-tp-pill" id="tpTaskClear" type="button">✕ Temizle</button>
          </div>
        </div>
        <div style="padding:12px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--border)">
          <div style="font-weight:700;margin-bottom:8px">Sınıf Kısıtlamaları</div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:10px;font-size:0.82rem">
            <label><input type="checkbox" id="polLockCircuit" ${policy.lockCircuit ? "checked" : ""}/> Devreyi Kilitle</label>
            <label><input type="checkbox" id="polLockCode" ${policy.lockCode ? "checked" : ""}/> Kodu Kilitle</label>
            <label><input type="checkbox" id="polLockClear" ${policy.lockClear ? "checked" : ""}/> Temizlemeyi Kilitle</label>
          </div>
          <button class="w0lt-tp-pill active" id="tpSavePolicy" type="button">🔒 Kısıtlamaları Uygula</button>
        </div>
      `;
      content.querySelector("#tpTaskStart").onclick = async () => {
        const txt = content.querySelector("#tpTaskText").value.trim();
        const mins = Number(content.querySelector("#tpTaskMins").value || 0);
        const timerEnd = mins > 0 ? Date.now() + mins * 60000 : 0;
        await api("/classes/" + activeClass.code + "/assign", {
          method: "POST",
          body: JSON.stringify({ taskText: txt, timerEnd }),
        });
        updateTaskBanner(txt, timerEnd);
        addLog("Görev başlatıldı: " + (txt || "Süreli görev"));
        toast("Görev ve süre sınıfa gönderildi!");
      };
      content.querySelector("#tpTaskClear").onclick = async () => {
        await api("/classes/" + activeClass.code + "/assign", {
          method: "POST",
          body: JSON.stringify({ taskText: "", timerEnd: 0 }),
        });
        updateTaskBanner("", 0);
        toast("Görev temizlendi.");
        renderTeacherPanel(false);
      };
      content.querySelector("#tpSavePolicy").onclick = async () => {
        const nextPolicy = {
          ...policy,
          lockCircuit: content.querySelector("#polLockCircuit").checked,
          lockCode: content.querySelector("#polLockCode").checked,
          lockClear: content.querySelector("#polLockClear").checked,
        };
        await api("/classes/" + activeClass.code + "/assign", {
          method: "POST",
          body: JSON.stringify({ policy: nextPolicy }),
        });
        addLog("Sınıf kısıtlamaları güncellendi");
        toast("Kısıtlamalar uygulandı!");
      };
    } else {
      content.innerHTML = classLogs.length
        ? `<div style="padding:10px;border-radius:9px;background:var(--bg-input);border:1px solid var(--border);font-family:monospace;font-size:0.78rem;max-height:180px;overflow:auto">${classLogs.map(escapeHtml).join("<br/>")}</div>`
        : `<div style="font-size:0.84rem;color:var(--text-muted)">Henüz günlük kaydı yok.</div>`;
    }
  }

  function renderStudentPanel() {
    if (!activeClass) return;
    modal.innerHTML = `
      <div class="w0lt-cloud-head">
        <h3>🏫 Odaya Bağlı: ${escapeHtml(activeClass.code)}</h3>
        <button class="btn btn-sm" id="clsClose" type="button">✕</button>
      </div>
      <div style="padding:12px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--ok);margin-bottom:14px">
        <div style="font-weight:800;font-size:1rem">${escapeHtml(activeClass.title)}</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px">
          Öğretmen: <b>${escapeHtml(activeClass.teacherName)}</b> · Oda Kodu: <b>${escapeHtml(activeClass.code)}</b>
        </div>
        <div style="font-size:0.75rem;color:var(--ok);margin-top:6px;font-weight:700">
          ● Canlı senkronizasyon aktif (Öğretmenin gönderdiği projeler otomatik açılır)
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-cyan" style="flex:1" id="clsSyncNow" type="button">📤 Devremi Gönder</button>
        <button class="btn btn-warn" id="clsRaiseHand" type="button">✋ El Kaldır</button>
        <button class="btn btn-danger" id="clsLeave" type="button">🚪 Ayrıl</button>
      </div>
    `;
    modal.querySelector("#clsClose").onclick = closeModal;
    modal.querySelector("#clsRaiseHand").onclick = async () => {
      try {
        await api("/classes/" + activeClass.code + "/sync", {
          method: "POST",
          body: JSON.stringify({ handRaised: true }),
        });
        toast("✋ Öğretmene el kaldırdın!");
      } catch (err) {
        toast(err.message, "warn");
      }
    };
    modal.querySelector("#clsLeave").onclick = () => {
      toast("Sınıftan ayrıldın.");
      leaveClass();
    };
    modal.querySelector("#clsSyncNow").onclick = async () => {
      const snap = getSnapshot();
      if (!snap) return;
      try {
        await api("/classes/" + activeClass.code + "/sync", {
          method: "POST",
          body: JSON.stringify({ snapshot: snap }),
        });
        lastSyncHash = JSON.stringify(snap);
        toast("Devren öğretmene gönderildi!");
      } catch (err) {
        toast(err.message, "warn");
      }
    };
  }

  function injectUI() {
    const headerRight = document.querySelector(".header-right");
    if (headerRight && !document.getElementById("btnCloudClass")) {
      const clsBtn = document.createElement("button");
      clsBtn.id = "btnCloudClass";
      clsBtn.className = "btn btn-sm";
      clsBtn.type = "button";
      clsBtn.textContent = "🏫 Sınıf";
      clsBtn.onclick = () => openClassModal("join");
      headerRight.insertBefore(clsBtn, headerRight.firstChild);
    }

    const obs = new MutationObserver(() => {
      const heroNew = document.getElementById("homeHeroNew");
      if (heroNew && !document.getElementById("homeHeroClass")) {
        const b = document.createElement("button");
        b.id = "homeHeroClass";
        b.className = "btn btn-cyan";
        b.type = "button";
        b.textContent = "🏫 Sınıf Koduyla Katıl / Aç";
        b.onclick = () => openClassModal("join");
        heroNew.parentElement.appendChild(b);
      }
    });
    const home = document.getElementById("w0ltHomeOverlay");
    if (home) obs.observe(home, { childList: true, subtree: true });

    updateClassButtons();
  }

  window.__w0ltOpenClass = openClassModal;

  function init() {
    loadSession();
    injectUI();
    if (activeClass) startSyncLoop();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
