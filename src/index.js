const SESSION_COOKIE = "w0lt_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return arr;
}

function randomHex(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: hexToBytes(saltHex),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

function timingSafeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function buildSessionCookie(token, request, clear = false) {
  const url = new URL(request.url);
  const isHttps = url.protocol === "https:";
  const attrs = [
    `${SESSION_COOKIE}=${clear ? "" : encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    clear ? "Max-Age=0" : `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

async function getAuthUser(request, env) {
  let token = getCookie(request, SESSION_COOKIE);
  if (!token) {
    const auth = request.headers.get("Authorization") || "";
    if (auth.startsWith("Bearer ")) token = auth.slice(7).trim();
  }
  if (!token) return null;

  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.email, u.display_name, u.role, s.token, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?1`
  )
    .bind(token)
    .first();

  if (!row) return null;
  if (row.expires_at < now) {
    await env.DB.prepare("DELETE FROM sessions WHERE token = ?1").bind(token).run();
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    token: row.token,
  };
}

async function createSession(env, userId) {
  const token = randomHex(32);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await env.DB.prepare(
    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)"
  )
    .bind(token, userId, expiresAt, now)
    .run();
  return token;
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (!pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    try {
      // Health check
      if (pathname === "/api/health" && method === "GET") {
        await env.DB.prepare("SELECT 1").first();
        return json({ ok: true, service: "w0ltarduino-cloud", db: "connected" });
      }

      // Auth: Register
      if (pathname === "/api/auth/register" && method === "POST") {
        const body = await readJsonBody(request);
        if (!body) return json({ error: "Geçersiz istek gövdesi." }, 400);

        const username = String(body.username || "").trim().toLowerCase();
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const displayName = String(body.displayName || username).trim().slice(0, 60);
        const role = body.role === "teacher" ? "teacher" : "student";

        if (!/^[a-z0-9_.-]{3,24}$/.test(username)) {
          return json({ error: "Kullanıcı adı 3-24 karakter olmalı (harf, rakam, _, ., -)." }, 400);
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: "Geçerli bir e-posta adresi girin." }, 400);
        }
        if (password.length < 6) {
          return json({ error: "Şifre en az 6 karakter olmalıdır." }, 400);
        }

        const existing = await env.DB.prepare(
          "SELECT id FROM users WHERE username = ?1 OR email = ?2"
        )
          .bind(username, email)
          .first();
        if (existing) {
          return json({ error: "Bu kullanıcı adı veya e-posta zaten kayıtlı." }, 409);
        }

        const id = randomHex(16);
        const salt = randomHex(16);
        const hash = await hashPassword(password, salt);
        const now = Date.now();

        await env.DB.prepare(
          `INSERT INTO users (id, username, email, display_name, role, password_hash, password_salt, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
        )
          .bind(id, username, email, displayName || username, role, hash, salt, now)
          .run();

        const token = await createSession(env, id);
        return json(
          {
            ok: true,
            user: { id, username, email, displayName: displayName || username, role },
          },
          201,
          { "Set-Cookie": buildSessionCookie(token, request, false) }
        );
      }

      // Auth: Login
      if (pathname === "/api/auth/login" && method === "POST") {
        const body = await readJsonBody(request);
        if (!body) return json({ error: "Geçersiz istek gövdesi." }, 400);

        const identifier = String(body.identifier || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!identifier || !password) {
          return json({ error: "Kullanıcı adı/e-posta ve şifre gerekli." }, 400);
        }

        const user = await env.DB.prepare(
          "SELECT id, username, email, display_name, role, password_hash, password_salt FROM users WHERE username = ?1 OR email = ?1"
        )
          .bind(identifier)
          .first();

        if (!user) {
          return json({ error: "Kullanıcı adı veya şifre hatalı." }, 401);
        }

        const candidateHash = await hashPassword(password, user.password_salt);
        if (!timingSafeEqualHex(candidateHash, user.password_hash)) {
          return json({ error: "Kullanıcı adı veya şifre hatalı." }, 401);
        }

        const token = await createSession(env, user.id);
        return json(
          {
            ok: true,
            user: {
              id: user.id,
              username: user.username,
              email: user.email,
              displayName: user.display_name,
              role: user.role,
            },
          },
          200,
          { "Set-Cookie": buildSessionCookie(token, request, false) }
        );
      }

      // Auth: Logout
      if (pathname === "/api/auth/logout" && method === "POST") {
        const token = getCookie(request, SESSION_COOKIE);
        if (token) {
          await env.DB.prepare("DELETE FROM sessions WHERE token = ?1").bind(token).run();
        }
        return json({ ok: true }, 200, {
          "Set-Cookie": buildSessionCookie("", request, true),
        });
      }

      // Auth: Current user
      if (pathname === "/api/auth/me" && method === "GET") {
        const user = await getAuthUser(request, env);
        if (!user) return json({ user: null });
        const { token: _omit, ...safeUser } = user;
        return json({ user: safeUser });
      }

      // Projects: List public projects (for Main Menu / Community)
      if (pathname === "/api/projects/public" && method === "GET") {
        const { results } = await env.DB.prepare(
          `SELECT p.id, p.title, p.is_public, p.created_at, p.updated_at,
                  u.username AS author_username, u.display_name AS author_name, u.role AS author_role
           FROM projects p
           JOIN users u ON u.id = p.user_id
           WHERE p.is_public = 1
           ORDER BY p.updated_at DESC
           LIMIT 60`
        ).all();

        return json({ projects: results || [] });
      }

      // Projects: List own projects
      if (pathname === "/api/projects" && method === "GET") {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: "Oturum açmanız gerekiyor." }, 401);

        const { results } = await env.DB.prepare(
          `SELECT id, title, is_public, created_at, updated_at
           FROM projects
           WHERE user_id = ?1
           ORDER BY updated_at DESC
           LIMIT 100`
        )
          .bind(user.id)
          .all();

        return json({ projects: results || [] });
      }

      // Projects: Create or Update
      if (pathname === "/api/projects" && method === "POST") {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: "Oturum açmanız gerekiyor." }, 401);

        const body = await readJsonBody(request);
        if (!body || !body.data) {
          return json({ error: "Proje verisi eksik." }, 400);
        }

        const title = String(body.title || "İsimsiz Proje").trim().slice(0, 100) || "İsimsiz Proje";
        const dataStr = typeof body.data === "string" ? body.data : JSON.stringify(body.data);
        if (dataStr.length > 2_000_000) {
          return json({ error: "Proje boyutu çok büyük (maks. 2 MB)." }, 413);
        }
        const isPublic = body.isPublic === false ? 0 : 1;
        const now = Date.now();

        if (body.id) {
          const existing = await env.DB.prepare(
            "SELECT id, user_id FROM projects WHERE id = ?1"
          )
            .bind(String(body.id))
            .first();

          if (existing && existing.user_id === user.id) {
            await env.DB.prepare(
              "UPDATE projects SET title = ?1, data = ?2, is_public = ?3, updated_at = ?4 WHERE id = ?5"
            )
              .bind(title, dataStr, isPublic, now, existing.id)
              .run();
            return json({ ok: true, id: existing.id, title, updated_at: now });
          }
        }

        const id = randomHex(12);
        await env.DB.prepare(
          `INSERT INTO projects (id, user_id, title, data, is_public, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
        )
          .bind(id, user.id, title, dataStr, isPublic, now, now)
          .run();

        return json({ ok: true, id, title, created_at: now, updated_at: now }, 201);
      }

      // Projects: Get or Delete by ID
      const projectMatch = pathname.match(/^\/api\/projects\/([a-z0-9]+)$/i);
      if (projectMatch) {
        const projectId = projectMatch[1];
        const user = await getAuthUser(request, env);

        if (method === "GET") {
          const project = await env.DB.prepare(
            "SELECT id, user_id, title, data, is_public, created_at, updated_at FROM projects WHERE id = ?1"
          )
            .bind(projectId)
            .first();
          if (!project) return json({ error: "Proje bulunamadı." }, 404);
          if (!project.is_public && (!user || user.id !== project.user_id)) {
            return json({ error: "Bu projeye erişim izniniz yok." }, 403);
          }
          return json({
            project: {
              id: project.id,
              title: project.title,
              data: JSON.parse(project.data),
              isPublic: !!project.is_public,
              createdAt: project.created_at,
              updatedAt: project.updated_at,
            },
          });
        }

        if (method === "DELETE") {
          if (!user) return json({ error: "Oturum açmanız gerekiyor." }, 401);
          const res = await env.DB.prepare(
            "DELETE FROM projects WHERE id = ?1 AND user_id = ?2"
          )
            .bind(projectId, user.id)
            .run();
          if (!res.meta || res.meta.changes === 0) {
            return json({ error: "Proje bulunamadı veya yetkiniz yok." }, 404);
          }
          return json({ ok: true });
        }
      }

      return json({ error: "API uç noktası bulunamadı." }, 404);
    } catch (err) {
      console.error(JSON.stringify({ level: "error", path: pathname, message: err?.message }));
      return json({ error: "Sunucu hatası oluştu." }, 500);
    }
  },
};
