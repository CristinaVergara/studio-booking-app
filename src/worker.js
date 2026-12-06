/* CK Studio · servidor (Cloudflare Worker)
   - D1: estado del studio (un documento JSON con versión), códigos de acceso y sesiones
   - R2: comprobantes de transferencia
   - Assets: la app (public/) */
import * as C from './core.js';

const J = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const bad = (msg, status = 400) => J({ error: msg }, status);
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const normEmail = e => String(e || '').trim().toLowerCase();
const okEmail = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
const admins = env => String(env.ADMIN_EMAILS || '').split(',').map(normEmail).filter(Boolean);
const nowS = () => Math.floor(Date.now() / 1000);

/* ---------- tablas (se crean solas la primera vez) ---------- */
let schemaReady=false;
async function ensureSchema(env){
  if(schemaReady)return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK (id = 1), v INTEGER NOT NULL, doc TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS login_codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, name TEXT, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS auth (token TEXT PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL, student_id INTEGER, expires INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS receipts (payment_id INTEGER PRIMARY KEY, type TEXT NOT NULL, name TEXT, data BLOB NOT NULL, created INTEGER NOT NULL)')
  ]);
  schemaReady=true;
}

/* ---------- estado ---------- */
async function loadState(env) {
  let row = await env.DB.prepare('SELECT v, doc FROM state WHERE id=1').first();
  if (!row) {
    C.tick(); C.setD(C.initialState()); C.genSessions();
    await env.DB.prepare('INSERT OR IGNORE INTO state (id, v, doc) VALUES (1, 1, ?)').bind(JSON.stringify(C.D)).run();
    row = await env.DB.prepare('SELECT v, doc FROM state WHERE id=1').first();
  }
  return { v: row.v, doc: JSON.parse(row.doc) };
}
/* Aplica fn sobre el estado con control de versión (reintenta si otra persona guardó al mismo tiempo). */
async function mutate(env, fn) {
  for (let i = 0; i < 6; i++) {
    const { v, doc } = await loadState(env);
    C.tick(); C.setD(doc); C.genSessions();
    const out = fn();                       // síncrono: nada se intercala aquí
    const text = JSON.stringify(C.D);
    const r = await env.DB.prepare('UPDATE state SET doc=?, v=v+1 WHERE id=1 AND v=?').bind(text, v).run();
    if (r.meta.changes === 1) return { out, doc: JSON.parse(text) };
  }
  throw new Error('busy');
}
async function readView(env, actor) {
  const { v, doc } = await loadState(env);
  C.tick(); C.setD(doc);
  if (C.genSessions()) {                    // semana nueva: guardar las clases generadas
    await env.DB.prepare('UPDATE state SET doc=?, v=v+1 WHERE id=1 AND v=?').bind(JSON.stringify(C.D), v).run();
  }
  return C.viewFor(actor);
}

/* ---------- correo ---------- */
async function mail(env, to, subject, text) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) { console.log('[correo no configurado]', to, subject, text); return false; }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text })
  });
  if (!r.ok) console.log('[correo falló]', r.status, await r.text());
  return r.ok;
}
const appUrl = (env, req) => env.APP_URL || new URL(req.url).origin;

/* ---------- sesión ---------- */
function getCookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}
async function actorOf(req, env) {
  const t = getCookie(req, 'ck'); if (!t) return null;
  const row = await env.DB.prepare('SELECT email, role, student_id FROM auth WHERE token=? AND expires>?').bind(await sha(t), nowS()).first();
  if (!row) return null;
  return row.role === 'admin' ? { role: 'admin', email: row.email } : { role: 'student', id: row.student_id, email: row.email };
}
const cookie = (req, val, maxAge) => `ck=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;

/* ---------- rutas ---------- */
async function api(req, env, ctx, url) {
  await ensureSchema(env);
  const p = url.pathname, M = req.method;
  if (M === 'POST' && req.headers.get('x-ck') !== '1') return bad('Solicitud no válida.', 403);

  if (p === '/api/auth/start' && M === 'POST') {
    const b = await req.json().catch(() => ({}));
    const email = normEmail(b.email); if (!okEmail(email)) return bad('Revisa tu correo.');
    const isAdmin = admins(env).includes(email);
    const { doc } = await loadState(env);
    const known = isAdmin || doc.students.some(u => u.email === email);
    const name = String(b.name || '').trim().slice(0, 80);
    if (!known && !name) return J({ needName: true });
    const prev = await env.DB.prepare('SELECT sent FROM login_codes WHERE email=?').bind(email).first();
    if (prev && nowS() - prev.sent < 45) return bad('Ya te enviamos un código. Espera un minuto antes de pedir otro.', 429);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    await env.DB.prepare('INSERT OR REPLACE INTO login_codes (email, hash, name, expires, tries, sent) VALUES (?,?,?,?,0,?)')
      .bind(email, await sha(email + ':' + code + ':' + (env.AUTH_SECRET || 'ck')), name || null, nowS() + 900, nowS()).run();
    const sent = await mail(env, email, `Tu código para entrar a STUDIO: ${code}`,
      `Hola${name ? ' ' + name.split(' ')[0] : ''},\n\nTu código para entrar a la app de reservas de STUDIO es:\n\n${code}\n\nVence en 15 minutos. Si no lo pediste, puedes ignorar este correo.\n\nCatherine Kinast · STUDIO`);
    return J({ ok: true, ...(!sent && env.DEV_SHOW_CODE === '1' ? { devCode: code } : {}) });
  }

  if (p === '/api/auth/verify' && M === 'POST') {
    const b = await req.json().catch(() => ({}));
    const email = normEmail(b.email), code = String(b.code || '').replace(/\D/g, '');
    const row = await env.DB.prepare('SELECT hash, name, expires, tries FROM login_codes WHERE email=?').bind(email).first();
    if (!row || row.expires < nowS()) return bad('El código venció. Pide uno nuevo.');
    if (row.tries >= 5) return bad('Demasiados intentos. Pide un código nuevo.', 429);
    if (await sha(email + ':' + code + ':' + (env.AUTH_SECRET || 'ck')) !== row.hash) {
      await env.DB.prepare('UPDATE login_codes SET tries=tries+1 WHERE email=?').bind(email).run();
      return bad('El código no coincide.');
    }
    await env.DB.prepare('DELETE FROM login_codes WHERE email=?').bind(email).run();
    let role = 'student', sid = null;
    if (admins(env).includes(email)) role = 'admin';
    else {
      const { out } = await mutate(env, () => {
        let u = C.D.students.find(x => x.email === email);
        if (!u) { u = { id: C.nid(), name: row.name || email.split('@')[0], email, phone: '', createdAt: C.TODAY }; C.D.students.push(u); C.notify(u.id, '¡Bienvenida a la app de STUDIO! Desde aquí puedes reservar, cancelar y ver tus clases disponibles.'); }
        return u.id;
      });
      sid = out;
    }
    const token = rnd(32), days = 30;
    await env.DB.prepare('INSERT INTO auth (token, email, role, student_id, expires) VALUES (?,?,?,?,?)').bind(await sha(token), email, role, sid, nowS() + days * 86400).run();
    ctx.waitUntil(env.DB.prepare('DELETE FROM auth WHERE expires<?').bind(nowS()).run());
    return J({ ok: true, role }, 200, { 'set-cookie': cookie(req, token, days * 86400) });
  }

  if (p === '/api/auth/logout' && M === 'POST') {
    const t = getCookie(req, 'ck'); if (t) await env.DB.prepare('DELETE FROM auth WHERE token=?').bind(await sha(t)).run();
    return J({ ok: true }, 200, { 'set-cookie': cookie(req, '', 0) });
  }

  const actor = await actorOf(req, env);
  if (!actor) return bad('Necesitas entrar.', 401);

  if (p === '/api/state' && M === 'GET') return J({ role: actor.role, today: C.tick(), D: await readView(env, actor) });

  if (p === '/api/cmd' && M === 'POST') {
    const b = await req.json().catch(() => ({}));
    try {
      const { out, doc } = await mutate(env, () => C.apply(String(b.type), b.args, actor));
      C.setD(doc);
      // avisos por correo (no bloquean la respuesta)
      if (b.type === 'approve' && out.st) { const u = C.student(out.st); ctx.waitUntil(mail(env, u.email, 'Tu plan en STUDIO ya está activo', `Hola ${u.name.split(' ')[0]},\n\nCatherine aprobó tu transferencia y tu plan ya está activo. Ya puedes reservar tus clases en ${appUrl(env, req)}\n\nCatherine Kinast · STUDIO`)); }
      return J({ out, today: C.TODAY, D: C.viewFor(actor) });
    } catch (e) {
      if (C.isErr(e)) return bad(e.message, 409);
      if (e.message === 'busy') return bad('Hay mucha actividad en este momento. Intenta de nuevo.', 503);
      throw e;
    }
  }

  if (p === '/api/transfer' && M === 'POST') {
    if (actor.role !== 'student') return bad('Solo alumnas.', 403);
    const f = await req.formData().catch(() => null); if (!f) return bad('Formulario inválido.');
    const planId = +f.get('planId'), discId = +f.get('discId'), file = f.get('file');
    if (!file || typeof file === 'string' || !file.size) return bad('Adjunta tu comprobante.');
    if (file.size > 1.8 * 1024 * 1024) return bad('El archivo es muy grande (máximo 1,8 MB). Prueba con una foto o captura de pantalla.');
    const type = file.type || '';
    if (!/^image\/(jpeg|png|webp|heic|heif|gif)$/.test(type) && type !== 'application/pdf') return bad('Sube una foto o un PDF del comprobante.');
    const { doc } = await loadState(env);
    const pl = doc.plans.find(x => x.id === planId && x.active), dc = doc.disciplines.find(x => x.id === discId);
    if (!pl || !dc) return bad('Elige un plan y una disciplina.');
    const bytes = await file.arrayBuffer();
    const { out, doc: nd } = await mutate(env, () => {
      const pay = { id: C.nid(), studentId: actor.id, planId, discId, amount: pl.price, method: 'transfer', status: 'pending', date: C.TODAY, receipt: String(file.name || 'comprobante').slice(0, 120), receiptKey: 'd1' };
      C.D.payments.push(pay); return pay.id;
    });
    C.setD(nd);
    await env.DB.prepare('INSERT OR REPLACE INTO receipts (payment_id, type, name, data, created) VALUES (?,?,?,?,?)').bind(out, type, String(file.name || '').slice(0, 120), bytes, nowS()).run();
    if (env.NOTIFY_EMAIL) { const u = C.student(actor.id); ctx.waitUntil(mail(env, env.NOTIFY_EMAIL, `Nueva transferencia por revisar: ${u.name}`, `${u.name} (${u.email}) subió un comprobante por ${C.money(pl.price)} · plan ${pl.name} de ${dc.name}.\n\nRevísalo en el panel: ${appUrl(env, req)}/panel`)); }
    return J({ out: { paymentId: out }, today: C.TODAY, D: C.viewFor(actor) });
  }

  const rm = p.match(/^\/api\/receipt\/(\d+)$/);
  if (rm && M === 'GET') {
    const { doc } = await loadState(env);
    const pay = doc.payments.find(x => x.id === +rm[1]);
    if (!pay || !pay.receiptKey) return bad('No encontrado.', 404);
    if (actor.role !== 'admin' && pay.studentId !== actor.id) return bad('No encontrado.', 404);
    const obj = await env.DB.prepare('SELECT type, data FROM receipts WHERE payment_id=?').bind(pay.id).first(); if (!obj) return bad('No encontrado.', 404);
    return new Response(new Uint8Array(obj.data), { headers: { 'content-type': obj.type || 'application/octet-stream', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' } });
  }

  return bad('No encontrado.', 404);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, ctx, url); }
      catch (e) { console.log('error', e && e.stack || e); return bad('Algo falló. Intenta de nuevo.', 500); }
    }
    if (url.pathname === '/panel' || url.pathname === '/panel/') return env.ASSETS.fetch(new Request(new URL('/index.html', url), req));
    return env.ASSETS.fetch(req);
  }
};
