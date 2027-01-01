(function () {
  const API = (window.W0LT_CONFIG && window.W0LT_CONFIG.API_BASE) || "/api";
  let currentUser = null;
  let activeProjectId = null;
  let homeTab = "mine"; // "mine" | "public"

  const style = document.createElement("style");
  style.textContent = `
    .w0lt-cloud-backdrop {
      position: fixed; inset: 0; z-index: 1300;
      background: rgba(8, 11, 16, 0.68); backdrop-filter: blur(4px);
      display: none; align-items: center; justify-content: center; padding: 16px;
    }
    .w0lt-cloud-backdrop.open { display: flex; }
    .w0lt-cloud-modal {
      width: 100%; max-width: 460px; max-height: 86vh; overflow-y: auto;
      background: var(--bg-panel); color: var(--text);
      border: 1px solid var(--border); border-radius: 14px;
      box-shadow: var(--shadow); padding: 18px;
    }
    .w0lt-cloud-head {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid var(--border);
    }
    .w0lt-cloud-head h3 { margin: 0; font-size: 1rem; font-weight: 800; display: flex; align-items: center; gap: 8px; }
    .w0lt-cloud-tabs { display: flex; gap: 6px; margin-bottom: 14px; }
    .w0lt-cloud-tab {
      flex: 1; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--bg-elev); color: var(--text-muted); font-weight: 700; cursor: pointer;
    }
    .w0lt-cloud-tab.active {
      border-color: var(--accent2); color: var(--accent2); background: rgba(0, 229, 255, 0.1);
    }
    .w0lt-cloud-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
    .w0lt-cloud-field label { font-size: 0.76rem; font-weight: 700; color: var(--text-muted); }
    .w0lt-cloud-field input, .w0lt-cloud-field select {
      background: var(--bg-input); border: 1px solid var(--border); border-radius: 8px;
      padding: 8px 10px; color: var(--text); outline: none;
    }
    .w0lt-cloud-field input:focus { border-color: var(--accent2); }
    .w0lt-cloud-err {
      display: none; margin-bottom: 10px; padding: 8px 10px; border-radius: 8px;
      background: rgba(239, 68, 68, 0.14); border: 1px solid var(--danger);
      color: var(--danger); font-size: 0.78rem; font-weight: 700;
    }
    .w0lt-cloud-err.show { display: block; }
    .w0lt-cloud-proj-list { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
    .w0lt-cloud-proj {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 10px; border-radius: 9px; background: var(--bg-elev); border: 1px solid var(--border);
    }
    .w0lt-cloud-proj.active-proj { border-color: var(--accent2); }
    .w0lt-cloud-proj-title { font-weight: 700; font-size: 0.85rem; }
    .w0lt-cloud-proj-meta { font-size: 0.72rem; color: var(--text-muted); margin-top: 2px; }
    .w0lt-cloud-badge {
      font-size: 0.68rem; font-weight: 800; padding: 2px 7px; border-radius: 999px;
      background: var(--accent); color: var(--accent-ink); text-transform: uppercase;
    }

    /* Main Menu (Ana Menü) Dashboard */
    .w0lt-home-overlay {
      position: fixed; inset: 0; z-index: 1150;
      background: var(--bg); color: var(--text);
      display: none; flex-direction: column; overflow: hidden;
    }
    .w0lt-home-overlay.open { display: flex; }
    .w0lt-home-topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 12px 24px; background: var(--bg-panel); border-bottom: 1px solid var(--border);
      flex-shrink: 0; flex-wrap: wrap;
    }
    .w0lt-home-brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 1.15rem; }
    .w0lt-home-body {
      flex: 1; overflow-y: auto; padding: 24px; max-width: 1160px; width: 100%; margin: 0 auto;
    }
    .w0lt-home-hero {
      display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
      padding: 20px 24px; border-radius: 14px; background: var(--bg-panel);
      border: 1px solid var(--border); margin-bottom: 20px; box-shadow: var(--shadow);
    }
    .w0lt-home-hero h2 { margin: 0 0 4px; font-size: 1.25rem; font-weight: 800; }
    .w0lt-home-hero p { margin: 0; color: var(--text-muted); font-size: 0.86rem; }
    .w0lt-home-nav {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      flex-wrap: wrap; margin-bottom: 16px;
    }
    .w0lt-home-tabbar { display: flex; gap: 8px; }
    .w0lt-home-tab {
      padding: 8px 16px; border-radius: 9px; border: 1px solid var(--border);
      background: var(--bg-panel); color: var(--text-muted); font-weight: 700; cursor: pointer;
    }
    .w0lt-home-tab.active {
      border-color: var(--accent2); color: var(--accent2); background: rgba(0, 229, 255, 0.1);
    }
    .w0lt-home-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px;
    }
    .w0lt-home-card {
      background: var(--bg-panel); border: 1px solid var(--border); border-radius: 12px;
      padding: 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
      transition: border-color 0.15s ease, transform 0.15s ease;
    }
    .w0lt-home-card:hover { border-color: var(--accent2); transform: translateY(-2px); }
    .w0lt-home-card.active-card { border-color: var(--accent); }
    .w0lt-home-card-icon {
      width: 38px; height: 38px; border-radius: 10px; display: flex; align-items: center; justify-content: center;
      background: var(--bg-elev); border: 1px solid var(--border); font-size: 1.15rem;
    }
    .w0lt-home-card-title { font-weight: 800; font-size: 0.95rem; word-break: break-word; }
    .w0lt-home-card-meta { font-size: 0.75rem; color: var(--text-muted); margin-top: 3px; }
    .w0lt-home-card-actions { display: flex; gap: 6px; margin-top: 4px; }
    .w0lt-home-empty {
      padding: 36px 20px; text-align: center; border-radius: 12px;
      background: var(--bg-panel); border: 1px dashed var(--border); color: var(--text-muted);
    }
  `;
  document.head.appendChild(style);

  // Auth / Account Modal
  const backdrop = document.createElement("div");
  backdrop.className = "w0lt-cloud-backdrop";
  backdrop.innerHTML = `<div class="w0lt-cloud-modal" role="dialog" aria-modal="true"></div>`;
  document.body.appendChild(backdrop);

  const modal = backdrop.querySelector(".w0lt-cloud-modal");
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  // Main Menu Overlay
  const homeOverlay = document.createElement("div");
  homeOverlay.id = "w0ltHomeOverlay";
  homeOverlay.className = "w0lt-home-overlay";
  document.body.appendChild(homeOverlay);

  function closeModal() {
    backdrop.classList.remove("open");
  }

  function closeHome() {
    homeOverlay.classList.remove("open");
  }

  function toast(msg, type) {
    if (window.__w0lt && typeof window.__w0lt.toast === "function") {
      window.__w0lt.toast(msg, type);
    } else {
      console.log("[W0ltCloud]", msg);
    }
  }

  async function api(path, opts = {}) {
    const res = await fetch(API + path, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "İşlem başarısız (" + res.status + ")");
    return data;
  }

  function getSnapshot() {
    const W = window.__w0lt;
    if (!W || typeof W.p2pPayload !== "function") {
      throw new Error("Proje verisi okunamadı.");
    }
    return Object.assign({ version: 3, policy: W.state.policy }, W.p2pPayload());
  }

  function loadSnapshot(data, title, id) {
    const W = window.__w0lt;
    if (!W || typeof W.applySnapshot !== "function") return;
    W.pushHistory();
    W.applySnapshot(data);
    if (title) {
      W.state.title = title;
      const inp = document.getElementById("projectTitle");
      if (inp) inp.value = title;
    }
    activeProjectId = id || null;
    const badge = document.getElementById("saveBadge");
    if (badge) {
      badge.textContent = "Buluttan yüklendi";
      badge.classList.remove("unsaved");
    }
    toast("Proje yüklendi: " + (title || "Proje"));
  }

  function startNewProject() {
    const W = window.__w0lt;
    if (W && typeof W.applySnapshot === "function") {
      W.pushHistory();
      W.applySnapshot({
        title: "Yeni Devre",
        components: [],
        wires: [],
        code: "void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(500);\n  digitalWrite(13, LOW);\n  delay(500);\n}\n",
      });
      const inp = document.getElementById("projectTitle");
      if (inp) inp.value = "Yeni Devre";
      activeProjectId = null;
    }
    closeHome();
    toast("Yeni boş devre açıldı.");
  }

  function fmtDate(ts) {
    try {
      return new Date(ts).toLocaleString("tr-TR", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
      });
    } catch {
      return "";
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateHeaderUI() {
    const accBtn = document.getElementById("btnCloudAccount");
    const saveBtn = document.getElementById("btnCloudSave");
    if (!accBtn || !saveBtn) return;

    if (currentUser) {
      accBtn.textContent = "👤 @" + currentUser.username;
      accBtn.classList.add("btn-cyan");
      saveBtn.title = "Projeyi Cloudflare bulutuna kaydet";
    } else {
      accBtn.textContent = "👤 Giriş Yap";
      accBtn.classList.remove("btn-cyan");
      saveBtn.title = "Buluta kaydetmek için giriş yapın";
    }
  }

  async function saveCurrentProject(asNew = false) {
    if (!currentUser) {
      openAuthModal("login");
      toast("Buluta kaydetmek için önce giriş yapın.", "warn");
      return;
    }
    const titleInp = document.getElementById("projectTitle");
    const title = (titleInp && titleInp.value.trim()) || (window.__w0lt && window.__w0lt.state.title) || "İsimsiz Proje";
    const saveBtn = document.getElementById("btnCloudSave");
    if (saveBtn) saveBtn.disabled = true;
    try {
      const payload = {
        id: asNew ? undefined : activeProjectId,
        title,
        isPublic: true,
        data: getSnapshot(),
      };
      const res = await api("/projects", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      activeProjectId = res.id;
      const badge = document.getElementById("saveBadge");
      if (badge) {
        badge.textContent = "☁️ Buluta kaydedildi";
        badge.classList.remove("unsaved");
      }
      toast("Proje Cloudflare'a kaydedildi!");
      return res;
    } catch (err) {
      toast(err.message, "warn");
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  async function openProjectById(id) {
    try {
      const { project } = await api("/projects/" + id);
      loadSnapshot(project.data, project.title, project.id);
      closeModal();
      closeHome();
    } catch (err) {
      toast(err.message, "warn");
    }
  }

  // ===== ANA MENÜ (HOME DASHBOARD) =====
  async function openHome() {
    homeOverlay.classList.add("open");
    renderHomeShell();
    await loadHomeProjects();
  }

  function renderHomeShell() {
    homeOverlay.innerHTML = `
      <div class="w0lt-home-topbar">
        <div class="w0lt-home-brand">
          <svg width="28" height="28" viewBox="0 0 36 36" aria-hidden="true">
            <rect x="2" y="2" width="32" height="32" rx="8" fill="#111622" stroke="#FFD600" stroke-width="2.2"/>
            <path d="M5 19h6l3-10 5 17 4-11 2 4h6" fill="none" stroke="#00E5FF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="28" cy="9" r="2.6" fill="#FFD600"/>
          </svg>
          <span>W0ltArduino</span>
          <span class="w0lt-cloud-badge">Ana Menü</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button class="btn btn-cyan" id="homeBtnNew" type="button">➕ Yeni Devre</button>
          <button class="btn" id="homeBtnEditor" type="button">▶ Editöre Dön</button>
          <button class="btn ${currentUser ? "btn-cyan" : ""}" id="homeBtnAccount" type="button">
            ${currentUser ? "👤 @" + escapeHtml(currentUser.username) : "👤 Giriş Yap / Kayıt Ol"}
          </button>
        </div>
      </div>
      <div class="w0lt-home-body">
        <div class="w0lt-home-hero">
          <div>
            <h2>${currentUser ? "Hoş geldin, " + escapeHtml(currentUser.displayName) + " 👋" : "W0ltArduino Bulut Stüdyosu ⚡"}</h2>
            <p>Devrelerini tasarla, simüle et ve Cloudflare bulutunda sakla. Yapılan projeleri aşağıdan açıp düzenleyebilirsin.</p>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-run" id="homeHeroNew" type="button">➕ Yeni Proje Başlat</button>
          </div>
        </div>

        <div class="w0lt-home-nav">
          <div class="w0lt-home-tabbar">
            <button class="w0lt-home-tab ${homeTab === "mine" ? "active" : ""}" data-htab="mine" type="button">☁️ Projelerim</button>
            <button class="w0lt-home-tab ${homeTab === "public" ? "active" : ""}" data-htab="public" type="button">🌐 Tüm Yapılan Projeler</button>
          </div>
          <button class="btn btn-sm" id="homeBtnRefresh" type="button">↻ Yenile</button>
        </div>

        <div id="w0ltHomeGridWrap">
          <div class="w0lt-home-empty">Projeler yükleniyor...</div>
        </div>
      </div>
    `;

    homeOverlay.querySelector("#homeBtnNew").onclick = startNewProject;
    homeOverlay.querySelector("#homeHeroNew").onclick = startNewProject;
    homeOverlay.querySelector("#homeBtnEditor").onclick = closeHome;
    homeOverlay.querySelector("#homeBtnAccount").onclick = () => {
      if (currentUser) openAccountModal();
      else openAuthModal("login");
    };
    homeOverlay.querySelector("#homeBtnRefresh").onclick = loadHomeProjects;
    homeOverlay.querySelectorAll(".w0lt-home-tab").forEach((b) => {
      b.onclick = () => {
        homeTab = b.dataset.htab;
        renderHomeShell();
        loadHomeProjects();
      };
    });
  }

  async function loadHomeProjects() {
    const wrap = homeOverlay.querySelector("#w0ltHomeGridWrap");
    if (!wrap) return;

    if (homeTab === "mine" && !currentUser) {
      wrap.innerHTML = `
        <div class="w0lt-home-empty">
          <div style="font-size:1.5rem;margin-bottom:8px">🔐</div>
          <div style="font-weight:800;color:var(--text);margin-bottom:6px">Kendi projelerini görmek için giriş yap</div>
          <div style="margin-bottom:14px">Hesap oluşturup devrelerini buluta kaydedebilir veya "Tüm Yapılan Projeler" sekmesinden paylaşılan devreleri inceleyebilirsin.</div>
          <button class="btn btn-cyan" id="homeEmptyLogin" type="button">👤 Giriş Yap / Kayıt Ol</button>
        </div>
      `;
      wrap.querySelector("#homeEmptyLogin").onclick = () => openAuthModal("login");
      return;
    }

    try {
      const endpoint = homeTab === "mine" ? "/projects" : "/projects/public";
      const { projects } = await api(endpoint);

      if (!projects || projects.length === 0) {
        wrap.innerHTML = `
          <div class="w0lt-home-empty">
            <div style="font-size:1.5rem;margin-bottom:8px">⚡</div>
            <div style="font-weight:800;color:var(--text);margin-bottom:6px">Henüz kayıtlı proje yok</div>
            <div style="margin-bottom:14px">Yeni bir devre oluşturup üst çubuktaki <b>☁️ Kaydet</b> düğmesiyle buluta kaydedebilirsin.</div>
            <button class="btn btn-cyan" id="homeEmptyNew" type="button">➕ Yeni Devre Oluştur</button>
          </div>
        `;
        wrap.querySelector("#homeEmptyNew").onclick = startNewProject;
        return;
      }

      const grid = document.createElement("div");
      grid.className = "w0lt-home-grid";

      for (const p of projects) {
        const card = document.createElement("div");
        card.className = "w0lt-home-card" + (p.id === activeProjectId ? " active-card" : "");
        const authorLine = p.author_username
          ? `👤 @${escapeHtml(p.author_username)}${p.author_role === "teacher" ? " (Öğretmen)" : ""} · `
          : "";
        card.innerHTML = `
          <div style="display:flex;align-items:flex-start;gap:12px">
            <div class="w0lt-home-card-icon">🔌</div>
            <div style="min-width:0;flex:1">
              <div class="w0lt-home-card-title">${escapeHtml(p.title)}</div>
              <div class="w0lt-home-card-meta">${authorLine}${fmtDate(p.updated_at)}</div>
            </div>
          </div>
          <div class="w0lt-home-card-actions">
            <button class="btn btn-sm btn-cyan" style="flex:1" data-act="open" type="button">📂 Projeyi Aç</button>
            ${homeTab === "mine" ? `<button class="btn btn-sm btn-danger" data-act="del" type="button">Sil</button>` : ""}
          </div>
        `;
        card.querySelector("[data-act=open]").onclick = () => openProjectById(p.id);
        const delBtn = card.querySelector("[data-act=del]");
        if (delBtn) {
          delBtn.onclick = async () => {
            if (!confirm(`"${p.title}" projesini silmek istediğine emin misin?`)) return;
            try {
              await api("/projects/" + p.id, { method: "DELETE" });
              if (activeProjectId === p.id) activeProjectId = null;
              toast("Proje silindi.");
              loadHomeProjects();
            } catch (err) {
              toast(err.message, "warn");
            }
          };
        }
        grid.appendChild(card);
      }

      wrap.innerHTML = "";
      wrap.appendChild(grid);
    } catch (err) {
      wrap.innerHTML = `<div class="w0lt-home-empty" style="color:var(--danger)">${escapeHtml(err.message)}</div>`;
    }
  }

  // ===== AUTH & ACCOUNT MODALS =====
  function openAuthModal(tab = "login") {
    backdrop.classList.add("open");
    modal.innerHTML = `
      <div class="w0lt-cloud-head">
        <h3>☁️ W0ltArduino Hesap</h3>
        <button class="btn btn-sm" id="w0ltCloudClose" type="button">✕</button>
      </div>
      <div class="w0lt-cloud-tabs">
        <button class="w0lt-cloud-tab ${tab === "login" ? "active" : ""}" data-tab="login" type="button">Giriş Yap</button>
        <button class="w0lt-cloud-tab ${tab === "register" ? "active" : ""}" data-tab="register" type="button">Kayıt Ol</button>
      </div>
      <div class="w0lt-cloud-err" id="w0ltCloudErr"></div>
      <form id="w0ltAuthForm">
        ${tab === "login" ? `
          <div class="w0lt-cloud-field">
            <label>Kullanıcı Adı veya E-posta</label>
            <input name="identifier" required autocomplete="username" placeholder="ör. w0ltx" />
          </div>
          <div class="w0lt-cloud-field">
            <label>Şifre</label>
            <input name="password" type="password" required autocomplete="current-password" placeholder="••••••" />
          </div>
          <button class="btn btn-cyan" style="width:100%;padding:9px" type="submit">Giriş Yap</button>
        ` : `
          <div class="w0lt-cloud-field">
            <label>Ad Soyad</label>
            <input name="displayName" required placeholder="ör. Çınar" />
          </div>
          <div class="w0lt-cloud-field">
            <label>Kullanıcı Adı</label>
            <input name="username" required autocomplete="username" placeholder="ör. w0ltx" />
          </div>
          <div class="w0lt-cloud-field">
            <label>E-posta</label>
            <input name="email" type="email" required autocomplete="email" placeholder="ornek@okul.edu.tr" />
          </div>
          <div class="w0lt-cloud-field">
            <label>Rol</label>
            <select name="role">
              <option value="student">Öğrenci</option>
              <option value="teacher">Öğretmen</option>
            </select>
          </div>
          <div class="w0lt-cloud-field">
            <label>Şifre (en az 6 karakter)</label>
            <input name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="••••••" />
          </div>
          <button class="btn btn-cyan" style="width:100%;padding:9px" type="submit">Hesap Oluştur</button>
        `}
      </form>
    `;

    modal.querySelector("#w0ltCloudClose").onclick = closeModal;
    modal.querySelectorAll(".w0lt-cloud-tab").forEach((b) => {
      b.onclick = () => openAuthModal(b.dataset.tab);
    });

    const form = modal.querySelector("#w0ltAuthForm");
    const errBox = modal.querySelector("#w0ltCloudErr");
    form.onsubmit = async (e) => {
      e.preventDefault();
      errBox.classList.remove("show");
      const fd = new FormData(form);
      const body = Object.fromEntries(fd.entries());
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        const res = await api(tab === "login" ? "/auth/login" : "/auth/register", {
          method: "POST",
          body: JSON.stringify(body),
        });
        currentUser = res.user;
        updateHeaderUI();
        toast(tab === "login" ? "Hoş geldin, " + currentUser.displayName + "!" : "Hesabın oluşturuldu!");
        closeModal();
        if (homeOverlay.classList.contains("open")) {
          homeTab = "mine";
          renderHomeShell();
          loadHomeProjects();
        } else {
          openAccountModal();
        }
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.add("show");
      } finally {
        btn.disabled = false;
      }
    };
  }

  async function openAccountModal() {
    if (!currentUser) return openAuthModal("login");
    backdrop.classList.add("open");
    modal.innerHTML = `
      <div class="w0lt-cloud-head">
        <h3>☁️ Hesabım &amp; Bulut Projelerim</h3>
        <button class="btn btn-sm" id="w0ltCloudClose" type="button">✕</button>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px;border-radius:10px;background:var(--bg-elev);border:1px solid var(--border);margin-bottom:12px">
        <div>
          <div style="font-weight:800;font-size:0.92rem">${escapeHtml(currentUser.displayName)} <span class="w0lt-cloud-badge">${currentUser.role === "teacher" ? "Öğretmen" : "Öğrenci"}</span></div>
          <div style="font-size:0.75rem;color:var(--text-muted)">@${escapeHtml(currentUser.username)} · ${escapeHtml(currentUser.email)}</div>
        </div>
        <button class="btn btn-sm btn-danger" id="w0ltBtnLogout" type="button">Çıkış</button>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:10px">
        <button class="btn btn-cyan" style="flex:1" id="w0ltBtnSaveNow" type="button">☁️ Mevcut Projeyi Kaydet</button>
        <button class="btn" id="w0ltBtnSaveAsNew" type="button">➕ Farklı Kaydet</button>
      </div>
      <div style="font-size:0.76rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;margin-top:6px">Kayıtlı Projeler</div>
      <div id="w0ltProjList" class="w0lt-cloud-proj-list"><div style="color:var(--text-muted);font-size:0.8rem">Yükleniyor...</div></div>
    `;

    modal.querySelector("#w0ltCloudClose").onclick = closeModal;
    modal.querySelector("#w0ltBtnLogout").onclick = async () => {
      await api("/auth/logout", { method: "POST" }).catch(() => {});
      currentUser = null;
      activeProjectId = null;
      updateHeaderUI();
      closeModal();
      if (homeOverlay.classList.contains("open")) {
        renderHomeShell();
        loadHomeProjects();
      }
      toast("Çıkış yapıldı.");
    };
    modal.querySelector("#w0ltBtnSaveNow").onclick = async () => {
      await saveCurrentProject(false);
      loadProjectList();
    };
    modal.querySelector("#w0ltBtnSaveAsNew").onclick = async () => {
      await saveCurrentProject(true);
      loadProjectList();
    };

    loadProjectList();
  }

  async function loadProjectList() {
    const listEl = modal.querySelector("#w0ltProjList");
    if (!listEl) return;
    try {
      const { projects } = await api("/projects");
      if (!projects || projects.length === 0) {
        listEl.innerHTML = `<div style="color:var(--text-muted);font-size:0.8rem;padding:10px 0">Henüz bulutta kayıtlı projen yok. Yukarıdan mevcut devreni kaydedebilirsin!</div>`;
        return;
      }
      listEl.innerHTML = "";
      for (const p of projects) {
        const row = document.createElement("div");
        row.className = "w0lt-cloud-proj" + (p.id === activeProjectId ? " active-proj" : "");
        row.innerHTML = `
          <div style="min-width:0">
            <div class="w0lt-cloud-proj-title">${escapeHtml(p.title)}</div>
            <div class="w0lt-cloud-proj-meta">Güncellendi: ${fmtDate(p.updated_at)}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0">
            <button class="btn btn-sm btn-cyan" data-act="open" type="button">Aç</button>
            <button class="btn btn-sm btn-danger" data-act="del" type="button">Sil</button>
          </div>
        `;
        row.querySelector("[data-act=open]").onclick = () => openProjectById(p.id);
        row.querySelector("[data-act=del]").onclick = async () => {
          if (!confirm(`"${p.title}" projesini buluttan silmek istediğine emin misin?`)) return;
          try {
            await api("/projects/" + p.id, { method: "DELETE" });
            if (activeProjectId === p.id) activeProjectId = null;
            toast("Proje silindi.");
            loadProjectList();
          } catch (err) {
            toast(err.message, "warn");
          }
        };
        listEl.appendChild(row);
      }
    } catch (err) {
      listEl.innerHTML = `<div style="color:var(--danger);font-size:0.8rem">${escapeHtml(err.message)}</div>`;
    }
  }

  function injectButtons() {
    const headerRight = document.querySelector(".header-right");
    if (!headerRight || document.getElementById("btnCloudAccount")) return;

    const homeBtn = document.createElement("button");
    homeBtn.id = "btnCloudHome";
    homeBtn.className = "btn btn-sm";
    homeBtn.type = "button";
    homeBtn.textContent = "🏠 Ana Menü";
    homeBtn.title = "Ana menü ve yapılan projeler";
    homeBtn.onclick = openHome;

    const saveBtn = document.createElement("button");
    saveBtn.id = "btnCloudSave";
    saveBtn.className = "btn btn-sm btn-cyan";
    saveBtn.type = "button";
    saveBtn.textContent = "☁️ Kaydet";
    saveBtn.onclick = () => saveCurrentProject(false);

    const accBtn = document.createElement("button");
    accBtn.id = "btnCloudAccount";
    accBtn.className = "btn btn-sm";
    accBtn.type = "button";
    accBtn.textContent = "👤 Giriş Yap";
    accBtn.onclick = () => (currentUser ? openAccountModal() : openAuthModal("login"));

    headerRight.insertBefore(saveBtn, headerRight.firstChild);
    headerRight.insertBefore(homeBtn, headerRight.firstChild);
    headerRight.appendChild(accBtn);
    updateHeaderUI();
  }

  async function init() {
    injectButtons();
    try {
      const { user } = await api("/auth/me");
      currentUser = user || null;
      updateHeaderUI();
    } catch {
      // Offline or API unreachable
    }
    homeTab = currentUser ? "mine" : "public";
    openHome();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
