(function () {
  const API = (window.W0LT_CONFIG && window.W0LT_CONFIG.API_BASE) || "/api";
  let currentUser = null;
  let activeProjectId = null;

  const style = document.createElement("style");
  style.textContent = `
    .w0lt-cloud-backdrop {
      position: fixed; inset: 0; z-index: 1200;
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

  function closeModal() {
    backdrop.classList.remove("open");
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
    toast("Bulut projesi yüklendi: " + (title || "Proje"));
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
        openAccountModal();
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
        row.querySelector("[data-act=open]").onclick = async () => {
          try {
            const { project } = await api("/projects/" + p.id);
            loadSnapshot(project.data, project.title, project.id);
            closeModal();
          } catch (err) {
            toast(err.message, "warn");
          }
        };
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
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
