/* CK Studio · lógica compartida entre el servidor (Worker) y la app (navegador).
   El build quita los "export" y la incrusta en public/index.html. */

/* ---------- fechas (siempre en hora de Chile) ---------- */
export const TZ = 'America/Santiago';
export const pad = n => String(n).padStart(2, '0');
export const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
export const iso = s => (pd(s).getDay() + 6) % 7 + 1;
export const monday = s => addDays(s, 1 - iso(s));
export const dt = (s, t) => { const d = pd(s); const [h, m] = t.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/* "Reloj de pared" de Santiago como Date local: comparable con dt() en cualquier entorno */
export function NOW() {
  const p = Object.fromEntries(FMT.formatToParts(new Date()).map(x => [x.type, x.value]));
  return new Date(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
}
export let TODAY = ds(NOW());
export function tick() { TODAY = ds(NOW()); return TODAY; }

export const DOW = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
export const DOWL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
export const fLong = s => { const d = pd(s); return `${cap1(DOWL[iso(s) - 1])} ${d.getDate()} de ${MON[d.getMonth()]}`; };
export const fShort = s => { const d = pd(s); return `${DOWL[iso(s) - 1].slice(0, 3)} ${d.getDate()} ${MONS[d.getMonth()]}`; };
export const fDay = s => { const d = pd(s); return `${d.getDate()} ${MONS[d.getMonth()]}`; };
export const money = n => '$' + Math.round(n).toLocaleString('es-CL');

/* ---------- estado ---------- */
export let D;
export function setD(x) { D = x; }
export const nid = () => ++D.seq;
export const disc = id => D.disciplines.find(x => x.id === id) || { name: '—', kind: '', tint: '#e2ddd0' };
export const teacher = id => D.teachers.find(x => x.id === id) || { name: '—' };
export const plan = id => D.plans.find(x => x.id === id) || { name: '—' };
export const student = id => D.students.find(x => x.id === id) || { name: '—', email: '' };
export const sess = id => D.sessions.find(x => x.id === id);
export const isPast = s => dt(s.date, s.end) < NOW();
export const hoursUntil = s => (dt(s.date, s.start) - NOW()) / 36e5;
export const sBook = s => D.bookings.filter(b => b.sessionId === s.id && (b.status === 'booked' || b.status === 'attended' || b.status === 'no_show'));
export const sWait = s => D.bookings.filter(b => b.sessionId === s.id && b.status === 'waitlist').sort((a, b) => a.id - b.id);
export const left = s => Math.max(0, s.cap - sBook(s).length);
export const myBook = (s, st) => D.bookings.find(b => b.sessionId === s.id && b.studentId === st && b.status !== 'cancelled');
export const sortS = (a, b) => (a.date + a.start).localeCompare(b.date + b.start);
export const validMem = (st, dc, date) => D.memberships.filter(m => m.studentId === st && m.discId === dc && m.start <= date && m.exp >= date && m.used < m.total).sort((a, b) => a.exp.localeCompare(b.exp))[0];
export const activeMems = st => D.memberships.filter(m => m.studentId === st && m.exp >= TODAY).sort((a, b) => a.exp.localeCompare(b.exp));
export const notify = (st, text) => D.notices.push({ id: nid(), studentId: st, date: TODAY, text, read: false });

export function initialState() {
  return {
    seq: 100,
    teachers: [{ id: 1, name: 'Cathy Kinast' }, { id: 2, name: 'Katia Mendizabal' }, { id: 3, name: 'Alisson Dinamarca' }],
    disciplines: [
      { id: 1, name: 'Body & Soul Bliss', kind: 'Yoga flow intermedio', teacherId: 1, cap: 12, tint: '#e2ddd0' },
      { id: 2, name: 'Here & Now', kind: 'Yoga y meditación', teacherId: 1, cap: 12, tint: '#eae3d4' },
      { id: 3, name: 'Wake Your Energy', kind: 'Kundalini yoga', teacherId: 1, cap: 12, tint: '#d9d3c6' }],
    slots: [
      { id: 1, discId: 1, wd: 2, start: '13:00', end: '14:00', teacherId: 1, cap: 12, active: true },
      { id: 2, discId: 2, wd: 2, start: '19:30', end: '20:45', teacherId: 1, cap: 12, active: true },
      { id: 3, discId: 3, wd: 3, start: '13:00', end: '14:00', teacherId: 1, cap: 12, active: true },
      { id: 4, discId: 2, wd: 3, start: '19:30', end: '20:45', teacherId: 1, cap: 12, active: true },
      { id: 5, discId: 1, wd: 4, start: '13:00', end: '14:00', teacherId: 1, cap: 12, active: true }],
    sessions: [], skipped: [],
    plans: [
      { id: 1, name: 'Mensual', credits: 4, days: 45, price: 100000, featured: false, active: true, detail: '4 clases · 1 por semana' },
      { id: 2, name: 'Trimestral', credits: 12, days: 90, price: 280000, featured: false, active: true, detail: '12 clases · 3 meses' },
      { id: 3, name: 'Semestral', credits: 24, days: 180, price: 500000, featured: true, active: true, detail: '24 clases · 6 meses' }],
    students: [], memberships: [], payments: [], bookings: [], notices: [],
    settings: { cancelHours: 24, weeksAhead: 4, bank: 'Titular: Catherine Kinast\nBanco: (por confirmar)\nTipo de cuenta: (por confirmar)\nN.º de cuenta: (por confirmar)\nRUT: (por confirmar)\nCorreo: (por confirmar)' }
  };
}

/* Crea las clases con fecha desde el horario semanal. Devuelve cuántas creó. */
export function genSessions() {
  let n = 0;
  const from = addDays(monday(TODAY), -7), to = addDays(TODAY, D.settings.weeksAhead * 7);
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const sl of D.slots) {
      if (!sl.active || sl.wd !== iso(d)) continue;
      if (sl.from && d < sl.from) continue;
      if (D.skipped.includes(sl.id + '@' + d)) continue;
      if (D.sessions.some(s => s.slotId === sl.id && s.origDate === d)) continue;
      D.sessions.push({ id: nid(), slotId: sl.id, origDate: d, discId: sl.discId, teacherId: sl.teacherId, date: d, start: sl.start, end: sl.end, cap: sl.cap, status: 'scheduled', extra: false, moved: false });
      n++;
    }
  }
  return n;
}
function bookRaw(s, st, status) {
  const m = validMem(st, s.discId, s.date);
  if (!m) return null;
  const b = { id: nid(), sessionId: s.id, studentId: st, membershipId: m.id, status, createdAt: TODAY };
  m.used++; D.bookings.push(b); return b;
}
export function promote(s) {
  while (left(s) > 0) {
    const w = sWait(s)[0]; if (!w) break;
    const m = validMem(w.studentId, s.discId, s.date);
    if (!m) { w.status = 'cancelled'; continue; }
    w.status = 'booked'; w.membershipId = m.id; m.used++;
    notify(w.studentId, `¡Se liberó un cupo! Quedaste inscrita en ${disc(s.discId).name}, ${fShort(s.date)} a las ${s.start}.`);
  }
}
export function doBook(s, st) {
  if (myBook(s, st)) return 'ya';
  if (left(s) <= 0) { D.bookings.push({ id: nid(), sessionId: s.id, studentId: st, membershipId: null, status: 'waitlist', createdAt: TODAY }); return 'wait'; }
  return bookRaw(s, st, 'booked') ? 'ok' : 'noplan';
}
export function cancelBooking(b, by) {
  const s = sess(b.sessionId); let refunded = false;
  if (b.status === 'booked') {
    const m = D.memberships.find(x => x.id === b.membershipId);
    if (by === 'studio' || hoursUntil(s) >= D.settings.cancelHours) { if (m) m.used = Math.max(0, m.used - 1); refunded = true; }
  }
  b.status = 'cancelled'; b.cancelledAt = TODAY;
  promote(s); return refunded;
}
export function cancelSession(s, reason) {
  let n = 0; s.status = 'cancelled'; s.reason = reason || '';
  for (const b of D.bookings.filter(b => b.sessionId === s.id && (b.status === 'booked' || b.status === 'waitlist'))) {
    const was = b.status; b.status = 'cancelled';
    if (was === 'booked') { const m = D.memberships.find(x => x.id === b.membershipId); if (m) m.used = Math.max(0, m.used - 1); }
    notify(b.studentId, `Se canceló ${disc(s.discId).name} del ${fShort(s.date)} a las ${s.start}${reason ? ' (' + reason + ')' : ''}.${was === 'booked' ? ' Tu clase se devolvió a tu plan.' : ''}`); n++;
  }
  return n;
}
export function moveSession(s, date, start, end) {
  const changed = s.date !== date || s.start !== start;
  const old = `${fShort(s.date)} ${s.start}`;
  s.date = date; s.start = start; s.end = end; s.moved = true; let n = 0;
  if (changed) for (const b of D.bookings.filter(b => b.sessionId === s.id && b.status === 'booked')) {
    notify(b.studentId, `${disc(s.discId).name} cambió de ${old} a ${fShort(date)} a las ${start}. Si no puedes asistir, cancela sin costo desde Mis clases.`); n++;
  }
  return n;
}
function addMembership(st, pl, dc, paymentId) {
  const m = { id: nid(), studentId: st, planId: pl.id, discId: dc, total: pl.credits, used: 0, start: TODAY, exp: addDays(TODAY, pl.days), paymentId };
  D.memberships.push(m); return m;
}
export function approvePayment(p) {
  const pl = plan(p.planId); p.status = 'paid'; p.reviewedAt = TODAY;
  addMembership(p.studentId, pl, p.discId, p.id);
  notify(p.studentId, `Catherine aprobó tu transferencia. Tu plan ${pl.name} de ${disc(p.discId).name} ya está activo: tienes ${pl.credits} clases.`);
}

/* ---------- comandos (los aplica el servidor; valida permisos) ---------- */
class Err extends Error { }
const fail = m => { throw new Err(m); };
const need = (x, m = 'No encontrado.') => x || fail(m);
const T = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const HM = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fail('Hora inválida.');
const DAY = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fail('Fecha inválida.');
const INT = (v, min = 0, max = 1e9) => { const n = Math.round(+v); if (!Number.isFinite(n)) fail('Número inválido.'); return Math.min(max, Math.max(min, n)); };
export const isErr = e => e instanceof Err;

const STUDENT_CMDS = new Set(['book', 'cancelbook', 'readnotices', 'profile']);

/* actor: {role:'admin'} | {role:'student', id} */
export function apply(type, a, actor) {
  a = a || {};
  const admin = actor.role === 'admin';
  if (!admin && !STUDENT_CMDS.has(type)) fail('No tienes permiso para esto.');
  const me = actor.id;
  switch (type) {
    /* alumna */
    case 'book': {
      if (admin) fail('Solo alumnas.');
      const s = need(sess(+a.sid)); if (s.status !== 'scheduled' || isPast(s)) fail('Esta clase ya no está disponible.');
      if (s.date > addDays(TODAY, D.settings.weeksAhead * 7)) fail('Aún no se abren las reservas para esa fecha.');
      return { r: doBook(s, me) };
    }
    case 'cancelbook': {
      const b = need(D.bookings.find(x => x.id === +a.bid));
      if (!admin && b.studentId !== me) fail('No tienes permiso para esto.');
      if (b.status !== 'booked' && b.status !== 'waitlist') fail('Esta reserva ya no está activa.');
      const s = sess(b.sessionId); if (!admin && isPast(s)) fail('La clase ya pasó.');
      const was = b.status; return { r: cancelBooking(b, admin ? 'studio' : 'student'), was };
    }
    case 'readnotices': D.notices.filter(x => x.studentId === me).forEach(x => x.read = true); return {};
    case 'profile': { const u = need(D.students.find(x => x.id === me)); u.name = T(a.name, 80) || u.name; u.phone = T(a.phone, 30); return { msg: 'Datos guardados.' }; }

    /* panel de Catherine */
    case 'approve': { const p = need(D.payments.find(x => x.id === +a.pid)); if (p.status !== 'pending') fail('Este pago ya fue revisado.'); approvePayment(p); return { st: p.studentId }; }
    case 'reject': { const p = need(D.payments.find(x => x.id === +a.pid)); if (p.status !== 'pending') fail('Este pago ya fue revisado.'); p.status = 'rejected'; p.reviewedAt = TODAY; notify(p.studentId, 'No pudimos confirmar tu transferencia. Escríbenos para revisarla.'); return {}; }
    case 'attend': { const b = need(D.bookings.find(x => x.id === +a.bid)); if (!['booked', 'attended', 'no_show'].includes(b.status)) fail('Reserva no activa.'); b.status = a.on ? 'attended' : 'booked'; return {}; }
    case 'delslot': {
      const sl = need(D.slots.find(x => x.id === +a.id)); sl.active = false; let k = 0;
      for (const s of D.sessions.filter(s => s.slotId === sl.id && s.status === 'scheduled' && !isPast(s) && s.date >= TODAY)) {
        if (sBook(s).length || sWait(s).length) k += cancelSession(s, 'la clase salió del horario'); else D.sessions.splice(D.sessions.indexOf(s), 1);
      }
      return { k };
    }
    case 'gift': { const m = need(D.memberships.find(x => x.id === +a.mid)); m.total++; notify(m.studentId, `Catherine te regaló 1 clase extra en tu plan de ${disc(m.discId).name}.`); return {}; }
    case 'addplan': D.plans.push({ id: nid(), name: 'Nuevo plan', credits: 8, days: 60, price: 180000, featured: false, active: false, detail: '8 clases · 2 meses' }); return {};
    case 'adddisc': D.disciplines.push({ id: nid(), name: 'Nueva disciplina', kind: '', teacherId: D.teachers[0]?.id || 1, cap: 12, tint: '#e5dfd2' }); return {};
    case 'slot': {
      const F = a.F || {}; const nw = { discId: need(disc(+F.disc).id && +F.disc), wd: INT(F.wd, 1, 7), start: HM(F.start), end: HM(F.end), teacherId: +F.t, cap: INT(F.cap, 1, 200) };
      if (nw.end <= nw.start) fail('La hora de término debe ser posterior al inicio.');
      if (a.id) {
        const sl = need(D.slots.find(x => x.id === +a.id)); const dayChange = sl.wd !== nw.wd; let k = 0;
        for (const s of D.sessions.filter(s => s.slotId === sl.id && s.status === 'scheduled' && s.date >= TODAY && !isPast(s) && !s.moved)) {
          if (dayChange || s.discId !== nw.discId) { if (sBook(s).length || sWait(s).length) k += cancelSession(s, 'cambió el horario'); else D.sessions.splice(D.sessions.indexOf(s), 1); }
          else {
            if (s.start !== nw.start) { for (const b of sBook(s)) { notify(b.studentId, `${disc(s.discId).name} del ${fShort(s.date)} ahora es a las ${nw.start} (antes ${s.start}). Si no puedes, cancela sin costo.`); k++; } }
            s.start = nw.start; s.end = nw.end; s.teacherId = nw.teacherId; s.cap = Math.max(nw.cap, sBook(s).length); promote(s);
          }
        }
        if (dayChange || sl.discId !== nw.discId) { D.skipped = D.skipped.filter(x => !x.startsWith(sl.id + '@')); Object.assign(sl, nw, { active: false }); D.slots.push({ id: nid(), ...nw, active: true, from: TODAY }); }
        else Object.assign(sl, nw);
        genSessions(); return { msg: k ? `Horario actualizado. Se avisó a ${k} alumnas.` : 'Horario actualizado.' };
      }
      D.slots.push({ id: nid(), ...nw, active: true, from: TODAY }); genSessions(); return { msg: 'Clase agregada al horario y al calendario.' };
    }
    case 'move': { const F = a.F || {}; const s = need(sess(+a.id)); const date = DAY(F.date), st = HM(F.start), en = HM(F.end); if (en <= st) fail('La hora de término debe ser posterior al inicio.'); const k = moveSession(s, date, st, en); return { msg: k ? `Clase movida. Se avisó a ${k} alumnas.` : 'Clase movida.' }; }
    case 'cancelsession': { const s = need(sess(+a.id)); const k = cancelSession(s, T(a.reason, 140)); return { msg: k ? `Clase cancelada. Se avisó a ${k} alumnas y se devolvieron sus clases.` : 'Clase cancelada.' }; }
    case 'cap': { const s = need(sess(+a.id)); s.cap = Math.max(INT(a.cap, 1, 200), sBook(s).length); promote(s); return { msg: 'Cupos actualizados.' }; }
    case 'extra': {
      const F = a.F || {}; const date = DAY(F.date), st = HM(F.start), en = HM(F.end); if (en <= st) fail('La hora de término debe ser posterior al inicio.');
      need(D.disciplines.find(x => x.id === +F.disc));
      D.sessions.push({ id: nid(), slotId: null, origDate: date, discId: +F.disc, teacherId: +F.t, date, start: st, end: en, cap: INT(F.cap, 1, 200), status: 'scheduled', extra: true, moved: false });
      return { msg: `Clase especial agregada el ${fLong(date).toLowerCase()}. Ya la ven las alumnas.` };
    }
    case 'manual': {
      const u = need(D.students.find(x => x.id === +a.st)); const pl = need(D.plans.find(x => x.id === +a.plan)); need(D.disciplines.find(x => x.id === +a.disc));
      const pay = { id: nid(), studentId: u.id, planId: pl.id, discId: +a.disc, amount: pl.price, method: 'manual', status: 'paid', date: TODAY, order: '' };
      D.payments.push(pay); addMembership(u.id, pl, +a.disc, pay.id); notify(u.id, `Se cargó tu plan ${pl.name} de ${disc(+a.disc).name}.`); return { msg: 'Plan cargado.' };
    }
    case 'plans': { const F = a.F || {}; for (const p of D.plans) { p.name = T(F['name_' + p.id], 60) || p.name; p.credits = INT(F['credits_' + p.id] || p.credits, 1, 500); p.days = INT(F['days_' + p.id] || p.days, 1, 3650); p.price = INT(F['price_' + p.id], 0); p.detail = T(F['detail_' + p.id], 80); p.featured = String(p.id) === String(F.feat); p.active = !!F['active_' + p.id]; } return { msg: 'Planes guardados. Las alumnas ya ven los nuevos valores.' }; }
    case 'discs': { const F = a.F || {}; for (const d of D.disciplines) { d.name = T(F['name_' + d.id], 60) || d.name; d.kind = T(F['kind_' + d.id], 60); d.teacherId = +F['t_' + d.id] || d.teacherId; d.cap = INT(F['cap_' + d.id] || d.cap, 1, 200); } return { msg: 'Disciplinas guardadas.' }; }
    case 'teacher': { const n = T(a.name, 60); if (n) D.teachers.push({ id: nid(), name: n }); return { msg: n ? 'Profesora agregada.' : '' }; }
    case 'settings': { const F = a.F || {}; D.settings.cancelHours = INT(F.ch, 0, 168); D.settings.weeksAhead = INT(F.wa, 1, 12); D.settings.bank = T(F.bank, 600); genSessions(); return { msg: 'Ajustes guardados.' }; }
  }
  fail('Acción desconocida.');
}

/* Lo que ve cada quien: Catherine ve todo; una alumna solo lo suyo (de las demás, solo cuántos cupos quedan). */
export function viewFor(actor) {
  if (actor.role === 'admin') return { ...D, me: null };
  const me = actor.id, from = addDays(TODAY, -60);
  const sessions = D.sessions.filter(s => s.date >= from);
  const sids = new Set(sessions.map(s => s.id));
  return {
    seq: D.seq, teachers: D.teachers, disciplines: D.disciplines, slots: [], skipped: [],
    sessions, plans: D.plans.filter(p => p.active),
    students: D.students.filter(u => u.id === me),
    memberships: D.memberships.filter(m => m.studentId === me),
    payments: D.payments.filter(p => p.studentId === me).map(p => ({ ...p, receiptKey: undefined })),
    bookings: D.bookings.filter(b => sids.has(b.sessionId) && b.status !== 'cancelled' || b.studentId === me)
      .map(b => b.studentId === me ? b : { id: b.id, sessionId: b.sessionId, studentId: 0, status: b.status }),
    notices: D.notices.filter(n => n.studentId === me),
    settings: D.settings, me
  };
}
