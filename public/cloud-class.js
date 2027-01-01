(function () {
  const API = (window.W0LT_CONFIG && window.W0LT_CONFIG.API_BASE) || "/api";
  const STORAGE_KEY = "w0lt_cloud_class_v1";

  let activeClass = null; // { role: 'teacher'|'student', code, title, teacherName, memberToken, memberId }
  let assignedVer = 0;
  let broadcastVer = 0;
  let syncTimer = null;
  let lastSyncHash = "";

  const backdrop = document.createElement("div");
  backdrop.className = "w0lt-cloud-backdrop";
  backdrop.innerHTML = `<div class="w0lt-cloud-modal" style="max-width:540px" role="dialog" aria-modal="true"></div>`;
  document.body.appendChild(backdrop);

  const modal = backdrop.querySelector(".w0lt-cloud-modal");
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  function closeModal() {
    backdrop.classList.remove("open");
  }

  function toast(msg, type) {
    if (window.__w0lt && typeof window.__w0lt.toast === "function") {
      window.__w0lt.toast(msg, type);
    }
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
        btn.textContent = "🏫 Sınıf: " + activeClass.code;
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
            toast("Öğretmen sınıfı kapattı.", "warn");
            leaveClass();
            return;
          }
          if (st.policy) applyRemotePolicy(st.policy);
          if (st.assignedSnapshot && st.assignedVersion > assignedVer) {
            assignedVer = st.assignedVersion;
            applyRemoteSnapshot(st.assignedSnapshot, "📢 Öğretmen senin için yeni proje ayarladı!");
            lastSyncHash = JSON.stringify(getSnapshot() || {});
          } else if (st.broadcastSnapshot && st.broadcastVersion > broadcastVer) {
            broadcastVer = st.broadcastVersion;
            applyRemoteSnapshot(st.broadcastSnapshot, "📢 Öğretmen tüm sınıfa yeni proje gönderdi!");
            lastSyncHash = JSON.stringify(getSnapshot() || {});
          }
        } else if (activeClass.role === "teacher" && backdrop.classList.contains("open")) {
          renderTeacherPanel(true);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    tick();
    syncTimer = setInterval(tick, 3000);
  }

  function leaveClass() {
    activeClass = null;
    assignedVer = 0;
    broadcastVer = 0;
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
      if (activeClass.role === "teacher") return renderTeacherPanel(false);
      return renderStudentPanel();
    }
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
        <h3>🏫 Bulut Sınıfı (P2P Alternatifi)</h3>
        <button class="btn btn-sm" id="clsClose" type="button">✕</button>
      </div>
      <div class="w0lt-cloud-tabs">
        <button class="w0lt-cloud-tab ${tab === "join" ? "active" : ""}" data-ctab="join" type="button">🚪 Sınıf Koduyla Katıl</button>
        <button class="w0lt-cloud-tab ${tab === "create" ? "active" : ""}" data-ctab="create" type="button">👨‍🏫 Öğretmen: Sınıf Aç</button>
      </div>
      <div class="w0lt-cloud-err" id="clsErr"></div>
      ${
        tab === "join"
          ? `
        <form id="clsJoinForm">
          <div class="w0lt-cloud-field">
            <label>Sınıf Kodu (6 haneli)</label>
            <input name="code" required maxlength="10" style="text-transform:uppercase;font-weight:800;letter-spacing:2px;font-size:1.05rem" placeholder="ör. A7K9X2" />
          </div>
          ${
            me
              ? `<div style="font-size:0.78rem;color:var(--accent2);margin-bottom:10px;font-weight:700">✓ Hesabınla katılıyorsun: ${escapeHtml(me.displayName)} (@${escapeHtml(me.username)})</div>`
              : `<div class="w0lt-cloud-field">
                   <label>Ad Soyad (Hesapsız giriş)</label>
                   <input name="displayName" required placeholder="ör. Ahmet Yılmaz" />
                 </div>`
          }
          <div class="w0lt-cloud-field">
            <label>Okul Numarası (İsteğe bağlı)</label>
            <input name="schoolNo" placeholder="ör. 412" />
          </div>
          <button class="btn btn-cyan" style="width:100%;padding:9px" type="submit">🚪 Sınıfa Katıl</button>
        </form>
      `
          : `
        ${
          !me
            ? `<div style="padding:14px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--border);text-align:center">
                 <div style="font-weight:700;margin-bottom:8px">Sınıf açmak için önce hesabına giriş yapmalısın.</div>
                 <button class="btn btn-cyan" id="clsNeedLogin" type="button">👤 Giriş Yap / Kayıt Ol</button>
               </div>`
            : `<form id="clsCreateForm">
                 <div class="w0lt-cloud-field">
                   <label>Sınıf / Ders Adı (Tek seferlik oda)</label>
                   <input name="title" required value="Arduino Dersi" placeholder="ör. 10-A Robotik Dersi" />
                 </div>
                 <button class="btn btn-run" style="width:100%;padding:9px" type="submit">🏫 Yeni Sınıf Aç ve Kod Üret</button>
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
            body: JSON.stringify({ title: fd.get("title") }),
          });
          activeClass = {
            role: "teacher",
            code: res.class.code,
            title: res.class.title,
            teacherName: res.class.teacherName,
          };
          saveSession();
          updateClassButtons();
          startSyncLoop();
          const home = document.getElementById("w0ltHomeOverlay");
          if (home) home.classList.remove("open");
          toast("Sınıf açıldı! Kod: " + res.class.code);
          renderTeacherPanel(false);
        } catch (err) {
          showErr(err.message);
        }
      };

      // Load teacher's existing active classes
      api("/classes/mine")
        .then(({ classes }) => {
          const box = modal.querySelector("#clsMyActiveList");
          if (!box || !classes || !classes.length) return;
          box.innerHTML = `<div style="font-size:0.74rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;margin-bottom:6px">Açık Sınıfların</div>`;
          for (const c of classes) {
            const row = document.createElement("div");
            row.className = "w0lt-cloud-proj";
            row.style.marginBottom = "6px";
            row.innerHTML = `
              <div>
                <div class="w0lt-cloud-proj-title">${escapeHtml(c.title)} <span class="w0lt-cloud-badge">${escapeHtml(c.code)}</span></div>
                <div class="w0lt-cloud-proj-meta">${c.member_count || 0} öğrenci katıldı</div>
              </div>
              <button class="btn btn-sm btn-cyan" type="button">Yönet</button>
            `;
            row.querySelector("button").onclick = () => {
              activeClass = { role: "teacher", code: c.code, title: c.title, teacherName: me.displayName };
              saveSession();
              updateClassButtons();
              startSyncLoop();
              renderTeacherPanel(false);
            };
            box.appendChild(row);
          }
        })
        .catch(() => {});
    }
  }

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

    modal.innerHTML = `
      <div class="w0lt-cloud-head">
        <h3>👨‍🏫 ${escapeHtml(activeClass.title)}</h3>
        <button class="btn btn-sm" id="clsClose" type="button">✕</button>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--accent2);margin-bottom:12px">
        <div>
          <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700">SINIF KODU (Öğrencilerle paylaş)</div>
          <div style="font-size:1.5rem;font-weight:900;letter-spacing:3px;color:var(--accent2)">${escapeHtml(activeClass.code)}</div>
        </div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-sm btn-cyan" id="clsCopyCode" type="button">📋 Kopyala</button>
          <button class="btn btn-sm btn-danger" id="clsEndClass" type="button">🛑 Sınıfı Kapat</button>
        </div>
      </div>

      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
        <button class="btn btn-cyan" style="flex:1" id="clsPushAll" type="button">📤 Tüm Sınıfa Açık Projemi Ata</button>
        <button class="btn btn-sm" id="clsRefresh" type="button">↻ Yenile</button>
      </div>

      <div style="padding:10px;border-radius:9px;background:var(--bg-elev);border:1px solid var(--border);margin-bottom:12px">
        <div style="font-size:0.74rem;font-weight:800;color:var(--text-muted);margin-bottom:6px">SINIF KISITLAMALARI</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:0.78rem;margin-bottom:8px">
          <label><input type="checkbox" id="polLockCircuit" ${policy.lockCircuit ? "checked" : ""}/> Devreyi Kilitle</label>
          <label><input type="checkbox" id="polLockCode" ${policy.lockCode ? "checked" : ""}/> Kodu Kilitle</label>
          <label><input type="checkbox" id="polLockClear" ${policy.lockClear ? "checked" : ""}/> Temizlemeyi Kilitle</label>
        </div>
        <button class="btn btn-sm btn-warn" id="clsApplyPolicy" type="button">🔒 Kısıtlamaları Uygula</button>
      </div>

      <div style="font-size:0.74rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;margin-bottom:6px">
        Katılan Öğrenciler (${members.length})
      </div>
      <div id="clsMemberList" class="w0lt-cloud-proj-list">
        ${
          members.length === 0
            ? `<div style="color:var(--text-muted);font-size:0.8rem;padding:10px 0">Henüz öğrenci katılmadı. Yukarıdaki <b>${escapeHtml(activeClass.code)}</b> kodunu öğrencilerle paylaş!</div>`
            : ""
        }
      </div>
    `;

    modal.querySelector("#clsClose").onclick = closeModal;
    modal.querySelector("#clsRefresh").onclick = () => renderTeacherPanel(false);
    modal.querySelector("#clsCopyCode").onclick = () => {
      navigator.clipboard?.writeText(activeClass.code);
      toast("Sınıf kodu kopyalandı: " + activeClass.code);
    };
    modal.querySelector("#clsEndClass").onclick = async () => {
      if (!confirm("Bu tek seferlik sınıfı kapatmak istediğine emin misin?")) return;
      await api("/classes/" + activeClass.code + "/close", { method: "POST" }).catch(() => {});
      toast("Sınıf kapatıldı.");
      leaveClass();
    };
    modal.querySelector("#clsPushAll").onclick = async () => {
      const snap = getSnapshot();
      if (!snap) return toast("Proje okunamadı.", "warn");
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ memberId: "all", snapshot: snap }),
      });
      toast("Açık projen tüm sınıfa atandı!");
    };
    modal.querySelector("#clsApplyPolicy").onclick = async () => {
      const nextPolicy = {
        lockCircuit: modal.querySelector("#polLockCircuit").checked,
        lockCode: modal.querySelector("#polLockCode").checked,
        lockClear: modal.querySelector("#polLockClear").checked,
      };
      await api("/classes/" + activeClass.code + "/assign", {
        method: "POST",
        body: JSON.stringify({ policy: nextPolicy }),
      });
      toast("Sınıf kısıtlamaları güncellendi!");
    };

    const list = modal.querySelector("#clsMemberList");
    for (const m of members) {
      const online = Date.now() - (m.last_seen || 0) < 15000;
      const row = document.createElement("div");
      row.className = "w0lt-cloud-proj";
      row.innerHTML = `
        <div style="min-width:0">
          <div class="w0lt-cloud-proj-title">
            <span style="color:${online ? "var(--ok)" : "var(--text-muted)"}">●</span>
            ${escapeHtml(m.display_name)} ${m.school_no ? `<span style="color:var(--text-muted);font-weight:600">(#${escapeHtml(m.school_no)})</span>` : ""}
          </div>
          <div class="w0lt-cloud-proj-meta">${m.has_snapshot ? "Devresi hazır" : "Henüz devre yok"}</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          <button class="btn btn-sm" data-act="view" type="button" title="Öğrencinin açık devresini kendi ekranında aç">👁️ Aç</button>
          <button class="btn btn-sm btn-cyan" data-act="assign" type="button" title="Kendi açık projeni bu öğrenciye gönder">📤 Proje Ata</button>
        </div>
      `;
      row.querySelector("[data-act=view]").onclick = async () => {
        try {
          const res = await api(`/classes/${activeClass.code}/member/${m.id}`);
          if (!res.member || !res.member.snapshot) {
            return toast("Bu öğrencinin henüz senkronize edilmiş devresi yok.", "warn");
          }
          applyRemoteSnapshot(res.member.snapshot, m.display_name + " adlı öğrencinin devresi açıldı!");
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
          toast("Açık projen " + m.display_name + " adlı öğrenciye atandı!");
        } catch (err) {
          toast(err.message, "warn");
        }
      };
      list.appendChild(row);
    }
  }

  function renderStudentPanel() {
    if (!activeClass) return;
    modal.innerHTML = `
      <div class="w0lt-cloud-head">
        <h3>🏫 Sınıfa Bağlı</h3>
        <button class="btn btn-sm" id="clsClose" type="button">✕</button>
      </div>
      <div style="padding:12px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--ok);margin-bottom:14px">
        <div style="font-weight:800;font-size:1rem">${escapeHtml(activeClass.title)}</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px">
          Öğretmen: <b>${escapeHtml(activeClass.teacherName)}</b> · Kod: <b>${escapeHtml(activeClass.code)}</b>
        </div>
        <div style="font-size:0.75rem;color:var(--ok);margin-top:6px;font-weight:700">
          ● Canlı senkronizasyon aktif (Öğretmenin gönderdiği projeler otomatik açılır)
        </div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-cyan" style="flex:1" id="clsSyncNow" type="button">📤 Devremi Şimdi Gönder</button>
        <button class="btn btn-danger" id="clsLeave" type="button">🚪 Ayrıl</button>
      </div>
    `;
    modal.querySelector("#clsClose").onclick = closeModal;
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

    // Also add "🏫 Sınıf Koduyla Katıl / Aç" button to Main Menu whenever it renders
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
