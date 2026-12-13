// Mis Finanzas - respaldo en tu Google Drive, protegido con tu cuenta de Google
var CLIENT_ID = '387412171031-uo0mjthjtasmm4ka6s9hk13v7l2obrm7.apps.googleusercontent.com';
var EMAIL = '';          // opcional: tu email de Google. Vacio = la cuenta duenia de este script
var ARCHIVO = 'mis_finanzas_datos.json';
var DIAS_MAX = 30;

function doGet() { return salida_({ ok: true, app: 'mis-finanzas', v: 3 }); }
function doPost(e) {
  var b = {};
  try { b = JSON.parse(e.postData.contents); } catch (err) {}
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return salida_(manejar_(b)); }
  catch (err) { return salida_({ ok: false, error: 'interno', detalle: String(err) }); }
  finally { lock.releaseLock(); }
}
function manejar_(b) {
  if (b.action === 'login') return login_(b.idToken, b.dias);
  if (!sesionValida_(b.session)) return { ok: false, error: 'sesion' };
  if (b.action === 'logout') { cerrar_(b.session); return { ok: true }; }
  var f = archivo_();
  var txt = f.getBlob().getDataAsString();
  var cur = txt ? JSON.parse(txt) : {};
  if (b.action === 'put') {
    if (!b.force && (cur.rev || 0) !== (b.base || 0)) return { ok: false, conflict: true, rev: cur.rev || 0 };
    var rev = Date.now();
    f.setContent(JSON.stringify({ rev: rev, data: b.data }));
    return { ok: true, rev: rev };
  }
  return { ok: true, rev: cur.rev || 0, data: cur.data || null };
}
function login_(idToken, dias) {
  if (!idToken) return { ok: false, error: 'token' };
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, error: 'token' };
  var t = JSON.parse(r.getContentText());
  var permitido = String(EMAIL || Session.getEffectiveUser().getEmail()).toLowerCase();
  if (!permitido || t.aud !== CLIENT_ID || String(t.email_verified) !== 'true' || String(t.email).toLowerCase() !== permitido || Number(t.exp) * 1000 < Date.now()) return { ok: false, error: 'cuenta' };
  var d = Math.min(Math.max(Number(dias) || 1, 1), DIAS_MAX);
  var token = Utilities.getUuid() + Utilities.getUuid();
  var exp = Date.now() + d * 86400000;
  var o = leer_();
  o[hash_(token)] = exp;
  guardar_(o);
  return { ok: true, session: token, exp: exp, email: t.email };
}
function hash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); }
function leer_() {
  var p = PropertiesService.getScriptProperties().getProperty('SESIONES');
  var o = p ? JSON.parse(p) : {};
  var ahora = Date.now();
  for (var k in o) { if (o[k] < ahora) delete o[k]; }
  return o;
}
function guardar_(o) {
  var ks = Object.keys(o);
  if (ks.length > 20) { ks.sort(function (a, b) { return o[a] - o[b]; }); ks.slice(0, ks.length - 20).forEach(function (k) { delete o[k]; }); }
  PropertiesService.getScriptProperties().setProperty('SESIONES', JSON.stringify(o));
}
function sesionValida_(t) { if (!t) return false; var e = leer_()[hash_(t)]; return !!e && e > Date.now(); }
function cerrar_(t) { var o = leer_(); delete o[hash_(t)]; guardar_(o); }
function archivo_() {
  var it = DriveApp.getFilesByName(ARCHIVO);
  if (it.hasNext()) return it.next();
  return DriveApp.createFile(ARCHIVO, '', 'application/json');
}
function salida_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function autorizar() {
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=x', { muteHttpExceptions: true });
  Logger.log('fetch OK: ' + r.getResponseCode());
  DriveApp.getRootFolder();
  PropertiesService.getScriptProperties();
  LockService.getScriptLock();
  Logger.log('Email: ' + Session.getEffectiveUser().getEmail());
}
