/* 데이터 연결: 화면(app.js)이 부르는 /api/... 요청을 Supabase로 처리합니다. */
(() => {
'use strict';
const C = window.MYTASK_CONFIG || {};
const url = String(C.url || '').trim().replace(/\/(rest\/v1)?\/*$/, ''), key = String(C.key || '').trim();
const isSecret = k => { if (/^sb_secret_/.test(k)) return true; try { return JSON.parse(atob(k.split('.')[1])).role === 'service_role'; } catch (e) { return false; } };
const B = window.backend = { problem: !url || !key ? 'config.js에 Supabase 주소와 공개용 키를 넣어 주세요.'
  : isSecret(key) ? 'config.js에 비밀 키(secret)가 들어 있습니다. 파일을 올렸다면 Supabase에서 그 키를 바로 폐기하고, sb_publishable_ 키로 바꿔 주세요.' : '' };
if (!B.problem && !window.supabase) B.problem = '프로그램 구성 파일을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.';
if (B.problem) return;
B.recovery = /type=recovery/.test(location.hash);
const sb = B.sb = window.supabase.createClient(url, key);

const KO = [[/invalid login/i, '이메일 또는 비밀번호가 맞지 않습니다.'], [/already registered/i, '이미 가입된 이메일입니다. 로그인해 주세요.'],
  [/email not confirmed/i, '이메일 인증이 끝나지 않았습니다. 받은 메일의 링크를 눌러 주세요.'], [/not authorized/i, '이 주소로는 메일을 보낼 수 없습니다. 관리자에게 문의해 주세요.'],
  [/rate limit|too many/i, '요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.'], [/password should|weak/i, '비밀번호가 너무 짧거나 쉽습니다. 더 길게 정해 주세요.'],
  [/different from the old/i, '이전과 다른 비밀번호를 입력해 주세요.'], [/signups? not allowed/i, '지금은 새로 가입할 수 없습니다.'],
  [/failed to fetch|networkerror|load failed/i, '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요. 오래 쓰지 않았다면 Supabase 프로젝트가 일시 정지되었을 수 있습니다.'],
  [/jwt|session/i, '로그인 시간이 지났습니다. 새로고침한 뒤 다시 로그인해 주세요.'], [/row-level security|permission denied/i, '사용 권한이 없습니다. 관리자에게 문의해 주세요.'],
  [/value too long|check constraint/i, '입력값이 너무 길거나 형식이 맞지 않습니다.'], [/could not find|does not exist/i, 'DB 설정이 끝나지 않았습니다. schema.sql을 Supabase에서 실행해 주세요.']];
B.msg = e => { const m = String(e && e.message || e || ''); const k = KO.find(([r]) => r.test(m)); return k ? k[1] : m || '오류가 발생했습니다.'; };
const ok = r => { if (r.error) throw new Error(B.msg(r.error)); return r.data; };
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const nextDay = s => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + 1)); };
const ts = s => s ? s.replace('T', ' ').slice(0, 19) : s;
const T = t => ({ ...t, done_at: ts(t.done_at), created_at: ts(t.created_at), updated_at: ts(t.updated_at) });
async function all(make) { // 한 번에 1000건씩 끝까지 읽기
  const out = [];
  for (let i = 0; ; i += 1000) { const d = ok(await make().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; }
}
const DEF = { gdoc_url: '', doc_id: '', tab_id: 't.0', row_key: 'FI (재무회계)', alert_days: 3 };
let settings = null;
async function getSettings() { if (!settings) { const r = ok(await sb.from('user_settings').select('data').maybeSingle()); settings = { ...DEF, ...(r && r.data) }; } return { ...settings }; }
async function putSettings(p) {
  const s = await getSettings();
  for (const k of Object.keys(DEF)) if (k in p) s[k] = k === 'alert_days' ? Math.max(-1, Math.min(14, parseInt(p[k], 10) || 0)) : String(p[k] || '').trim().slice(0, 500);
  if (s.gdoc_url && !/^https:\/\/script\.google\.com\//.test(s.gdoc_url)) throw new Error('Apps Script 웹앱 주소는 https://script.google.com/ 으로 시작해야 합니다.');
  ok(await sb.from('user_settings').upsert({ user_id: B.uid, data: s })); settings = s; return { ...s };
}
function clean(b) {
  const o = {};
  if ('title' in b) { o.title = String(b.title || '').trim().slice(0, 500); if (!o.title) throw new Error('업무 내용을 입력해 주세요.'); }
  if ('memo' in b) o.memo = String(b.memo || '').slice(0, 5000);
  if ('due_date' in b) o.due_date = b.due_date || null;
  if ('due_time' in b) o.due_time = b.due_time ? b.due_time.slice(0, 5) : null;
  if ('priority' in b) o.priority = +b.priority || 2;
  if ('category' in b) o.category = String(b.category || '').trim().slice(0, 100);
  if ('repeat' in b) o.repeat = b.repeat || 'none';
  return o;
}
function list(q) {
  return all(() => {
    let s = sb.from('tasks').select('*');
    if (q.from) s = s.gte('due_date', q.from);
    if (q.to) s = s.lte('due_date', q.to);
    if (q.done === '0' || q.done === '1') s = s.eq('done', q.done === '1');
    if (q.overdue === '1') s = s.eq('done', false).lt('due_date', today());
    if (q.done_from) s = s.gte('done_at', q.done_from);
    if (q.done_to) s = s.lt('done_at', nextDay(q.done_to));
    if (q.category) s = s.eq('category', q.category);
    if (q.created_from) s = s.gte('created_at', q.created_from);
    if (q.created_to) s = s.lt('created_at', nextDay(q.created_to));
    return q.done === '1' ? s.order('done_at', { ascending: false }).order('id')
      : s.order('done').order('due_date', { nullsFirst: false }).order('due_time', { nullsFirst: false }).order('priority').order('id');
  }).then(l => { const k = (q.q || '').toLowerCase(); return (k ? l.filter(t => (t.title + '\n' + t.memo + '\n' + (t.category || '')).toLowerCase().includes(k)) : l).map(T); });
}
async function weekly(f, t) {
  const [items, dr] = await Promise.all([
    all(() => sb.from('tasks').select('*').or(`and(due_date.gte.${f},due_date.lte.${t}),and(due_date.is.null,done.is.true,done_at.gte.${f},done_at.lt.${nextDay(t)})`).order('category').order('due_date').order('id')),
    sb.from('weekly_drafts').select('lines,base,updated_at').eq('period_from', f).eq('period_to', t).maybeSingle().then(ok)]);
  return { from: f, to: t, today: today(), items: items.map(T), next: [], draft: dr && { ...dr, updated_at: ts(dr.updated_at) } };
}
async function stats(f, t) {
  const [done, plan] = await Promise.all([list({ done: '1', done_from: f, done_to: t }), list({ from: f, to: t })]);
  const day = {}, cat = new Map();
  done.forEach(x => { const d = x.done_at.slice(0, 10); day[d] = (day[d] || 0) + 1; const c = x.category || '(미분류)'; cat.set(c, (cat.get(c) || 0) + 1); });
  return { from: f, to: t, done_count: done.length, planned: plan.length, planned_done: plan.filter(x => x.done).length,
    late_done: done.filter(x => x.due_date && x.due_date < x.done_at.slice(0, 10)).length, by_day: day,
    by_category: [...cat].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)) };
}
B.request = async (method, path, body) => {
  const u = new URL(path, 'http://x'), p = u.pathname, q = Object.fromEntries(u.searchParams), at = method + ' ' + p;
  const m = p.match(/^\/api\/tasks\/(\d+)(\/toggle)?$/);
  if (at === 'GET /api/tasks') return list(q);
  if (at === 'POST /api/tasks') return T(ok(await sb.from('tasks').insert(clean({ title: '', ...body })).select().single()));
  if (m && m[2]) return T(ok(await sb.rpc('toggle_task', { p_id: +m[1] })));
  if (m && method === 'PUT') return T(ok(await sb.from('tasks').update(clean(body)).eq('id', +m[1]).select().single()));
  if (m && method === 'DELETE') { ok(await sb.from('tasks').delete().eq('id', +m[1])); return { ok: true }; }
  if (at === 'GET /api/settings') return getSettings();
  if (at === 'PUT /api/settings') return putSettings(body);
  if (at === 'GET /api/summary') { const n = (await getSettings()).alert_days; return ok(await sb.rpc('task_summary', { p_today: today(), p_soon: n })); }
  if (at === 'GET /api/stats') return stats(q.from, q.to);
  if (at === 'GET /api/weekly') return weekly(q.from, q.to);
  if (at === 'PUT /api/weekly/draft') { const r = ok(await sb.from('weekly_drafts').upsert({ user_id: B.uid, period_from: body.from, period_to: body.to, lines: body.lines, base: body.base }).select('updated_at').single()); return { updated_at: ts(r.updated_at) }; }
  if (at === 'DELETE /api/weekly/draft') { ok(await sb.from('weekly_drafts').delete().eq('period_from', q.from).eq('period_to', q.to)); return { ok: true }; }
  throw new Error('지원하지 않는 요청입니다.');
};
B.me = async () => ok(await sb.from('profiles').select('*').eq('id', B.uid).maybeSingle());
B.users = async () => ok(await sb.rpc('admin_list_users'));
B.setUser = async (id, role, status) => ok(await sb.rpc('admin_set_user', { p_id: id, p_role: role, p_status: status }));
B.backup = async () => ({ app: 'mytask', version: 1, exported_at: new Date().toISOString(), tasks: (await all(() => sb.from('tasks').select('*').order('id'))).map(({ user_id, ...t }) => T(t)),
  drafts: (await all(() => sb.from('weekly_drafts').select('period_from,period_to,lines,base').order('period_from').order('period_to'))) });
/* AI 기능: Supabase Edge Function "ai" 호출 (승인된 사용자만, 하루 사용 횟수 제한) */
B.ai = async (action, payload) => {
  const { data, error } = await sb.functions.invoke('ai', { body: { action, ...payload } });
  if (error) {
    let m = '';
    try { m = (await error.context.json()).error || ''; } catch (e) {}
    if (!m && /fetch|network|send/i.test(String(error.message))) m = 'AI 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
    throw new Error(m || B.msg(error));
  }
  return data;
};
B.importData = async d => ok(await sb.rpc('import_tasks', { p: d }));
/* tasks.db(SQLite) 또는 백업 파일(JSON)을 읽어 가져올 형식으로 바꿉니다. 파일 자체는 이 브라우저 안에서만 열립니다. */
B.readFile = async file => {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(buf.slice(0, 15)) !== 'SQLite format 3') {
    let j; try { j = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { throw new Error('tasks.db 또는 이 프로그램의 백업 파일(.json)을 골라 주세요.'); }
    if (j.app !== 'mytask' || !Array.isArray(j.tasks)) throw new Error('이 프로그램의 백업 파일이 아닙니다.');
    return { tasks: j.tasks, drafts: j.drafts || [] };
  }
  const CDN = 'https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/', fail = () => new Error('파일 읽기 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
  if (!window.initSqlJs) await new Promise((y, n) => { const s = document.createElement('script'); s.src = CDN + 'sql-wasm.js'; s.integrity = 'sha384-o9sSRwR4Uvda2Zu4YdRBgsSybZmTPOsq8vagmU5DPs+UOjuqhOnaUwUfH0sTimHM'; s.crossOrigin = 'anonymous'; s.onload = y; s.onerror = () => n(fail()); document.head.append(s); });
  const wasm = await fetch(CDN + 'sql-wasm.wasm').then(r => r.arrayBuffer()).catch(() => { throw fail(); });
  const hash = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-384', wasm))));
  if (hash !== 'b2P1OTthx4V8B5/OadI7Wk+QdOLiRywJNk5VedSNeaBpiJXpD9iYRLyagv3EKH8i') throw new Error('파일 읽기 도구가 변조되었을 수 있어 사용하지 않았습니다.');
  const db = new (await window.initSqlJs({ wasmBinary: wasm })).Database(buf);
  const rows = q => { const r = db.exec(q)[0]; return r ? r.values.map(v => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : []; };
  try {
    const names = rows("SELECT name FROM sqlite_master WHERE type='table'").map(x => x.name);
    if (!names.includes('tasks')) throw new Error('업무 데이터가 없는 파일입니다.');
    return { tasks: rows('SELECT * FROM tasks ORDER BY id'), drafts: names.includes('weekly_drafts') ? rows('SELECT * FROM weekly_drafts').map(d => ({ ...d, lines: JSON.parse(d.lines), base: JSON.parse(d.base) })) : [] };
  } finally { db.close(); }
};
})();
