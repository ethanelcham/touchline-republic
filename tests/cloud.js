// Cloud backend test (REST): anonymous sign-in, member write/read, non-member denied. node tests/cloud.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'firebase-config.js'), 'utf8'), sb);
const cfg = sb.window.TR_FIREBASE_CONFIG, db = cfg.databaseURL;
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
async function signUp() {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + cfg.apiKey, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
  const d = await r.json(); if (!r.ok) throw new Error('signUp ' + JSON.stringify(d)); return { uid: d.localId, tok: d.idToken };
}
const req = (u, path, method, body) => fetch(db + '/' + path + '.json?auth=' + u.tok, { method: method || 'GET', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
(async () => {
  const A = await signUp(), B = await signUp(); ok(A.uid && B.uid && A.uid !== B.uid, 'two anonymous users');
  const code = 'T' + Math.random().toString(36).slice(2, 7).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  const room = { meta: { name: 'test', hostUid: A.uid }, state: '{"x":1}', members: { [A.uid]: { name: 'A', clubId: 1 } }, updated: Date.now() };
  let r = await req(A, 'rooms/' + code, 'PUT', room); ok(r.ok, 'member creates room ' + code + ' (' + r.status + ')');
  r = await req(A, 'rooms/' + code); const d = await r.json(); ok(r.ok && d && d.state === '{"x":1}', 'member reads room');
  r = await req(A, 'rooms/' + code, 'PATCH', { updated: Date.now(), state: '{"x":2}' }); ok(r.ok, 'member patches room');
  r = await req(B, 'rooms/' + code); ok(r.status === 401 || r.status === 403, 'non-member read denied (' + r.status + ')');
  r = await req(B, 'rooms/' + code, 'PATCH', { state: 'hack', updated: 1 }); ok(r.status === 401 || r.status === 403, 'non-member write denied (' + r.status + ')');
  r = await fetch(db + '/rooms/' + code + '.json'); ok(r.status === 401, 'unauthenticated read denied (' + r.status + ')');
  r = await req(A, 'users/' + B.uid + '/rooms/' + code, 'PUT', true); ok(r.status === 401 || r.status === 403, 'cannot write another user index (' + r.status + ')');
  r = await req(A, 'users/' + A.uid + '/rooms/' + code, 'PUT', true); ok(r.ok, 'own index write');
  r = await req(A, 'rooms/' + code, 'DELETE'); ok(r.ok, 'cleanup room');
  await req(A, 'users/' + A.uid, 'DELETE');
  console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
