'use strict';
/* Tareas. Sync (block 8): Supabase adapter, merge, upload and download runs, realtime, and the Cuenta section of Ajustes.
   A classic script: index.html loads every file of js/ in order and they share their global names. Only declarations and
   listeners run at load; the start itself (first screen, timers, sync, service worker) is in boot.js, the last file. */
/* ======================= SYNC (block 8): Supabase =======================
   The data on the device stays the truth for the screen (rule 7): this block copies it to Supabase and back in the background,
   and never blocks a tap. Without config.js (or signed out) none of it runs and the app works as before.
   - Remote adapter (SY.remote): the only part that talks to the network. supabaseRemote() builds it from config.js; a test puts
     its own fake in window.__tareasRemote. Methods: init, onAuth, signIn, signOut, pull, byIds, upsert, markDeleted, subscribe.
   - What changed, without touching every action: 'tareas-sync' keeps, per table and id, a signature of the version the server
     has (known). A local record whose signature differs goes up; a known id missing here goes up as deleted, with the time the
     deletion was first seen (del); 'x' marks an id the server holds as deleted. A record back after its deletion went up
     (Deshacer, a restored copy) takes a new modified, so it wins over that deletion.
   - Pull: the rows changed after each table's cursor (server_ts, with an overlap: a write can commit after a later one), merged
     with "the newest modified wins" and applied through reloadFromStorage, so open sheets, focused fields and typing are kept.
   - Never synced: the settings (decision 4), demo- ids (decision 3). 'trabajo' and 'personal' get a real id first (decision 2).
   - First connection on a device (or with another account): a local backup, then everything is pulled, the initial spaces are
     matched by name, the newest copy of each record wins and the rest goes up (decision 5). */
const TEAM_SENT_COLS='id,recipient_id,task_ref,created,taken,dismissed'; // a sent notice's columns read by its sender (js/team.js); payload never
const TEAM_FOLLOW_COLS=',planned,done,followed'; // decision 78 (0014_notice_follow.sql): the recipient's planned date and completion, read too once the columns exist
const SYNC_KEY='tareas-sync', SUPABASE_JS='vendor/supabase-js-2.117.3.umd.js';
const SYNC_PAGE=1000, SYNC_CHUNK=200, SYNC_OVERLAP=30e3, SYNC_DEBOUNCE=1500, EPOCH='1970-01-01T00:00:00.000Z';
const SYNC_TABLES=[{list:'shareTasks', table:'shared_tasks', virtual:true},{list:'shareMembers', table:'shared_members'},{list:'shareViews', table:'shared_views', virtual:true},{list:'shareComments', table:'shared_comments'}, // v0.40.0: the comments after the views (decision 90); decision 88: first, so a task shared meanwhile is known as such before the tables below; shared_tasks before shared_members (the key)
  {list:'spaces', table:'spaces'},{list:'projects', table:'projects'},{list:'tasks', table:'tasks'},{list:'voiceNotes', table:'voice_notes'},{list:'attachments', table:'attachments'},{list:'subtasks', table:'subtasks'},{list:'projectNotes', table:'project_notes'},{list:'contacts', table:'contacts'}]; // attachments and steps after tasks (decisions 29 and 46); project notes after projects (decision 47); contacts last (decision 48c)
const INITIAL_SPACES=['trabajo','personal'];
// Local field, column and kind; id, created and modified are common to all.
// tsOpt (block 9, reminder_sent): sent only when set, so the tasks' signatures from before block 9 stay the same and nothing is sent again;
// the database clears it when the reminder changes and keeps the server's value when an unchanged reminder comes without it (0002_push.sql)
// textN, tsN (decisions 38 and 39, repeat and focus): left out of the signature while null, so the tasks from before them keep theirs and
// nothing is sent again; but sent as null when cleared (syncSendRow). A database without the column (0004_repeat_focus.sql not run yet)
// is found on the first upload that names it: from then on, in this session, the column is left out both ways and the value stays on the device.
// dayN (decision 48a, deadline): the same, for a date (0007_deadline.sql)
// intN (decision 56, estimate and postponed): the same, for a whole number above zero (0 is none); carried_since is a dayN (0008_estimate_postponed.sql)
const SYNC_FIELDS={
  spaces:[['name','name','text'],['order','sort_order','int'],['closedDay','closed_day','dayN']], // the day closed on every device (0009_closed_day.sql)
  projects:[['spaceId','space_id','id'],['name','name','text'],['color','color','id'],['order','sort_order','int'],['archived','archived','bool']],
  tasks:[['spaceId','space_id','id'],['projectId','project_id','id'],['title','title','text'],['date','date','day'],['reminder','reminder','ts'],['priority','priority','pri'],['status','status','status'],['notes','notes','text'],['carried','carried','bool'],['completed','completed','ts'],['reminderSent','reminder_sent','tsOpt'],['repeat','repeat','textN'],['focus','focus','tsN'],['waitingFor','waiting_for','textN'],['deadline','deadline','dayN'],['estimate','estimate','intN'],['postponed','postponed','intN'],['carriedSince','carried_since','dayN'],['responsible','responsible','textN'],['someday','someday','dayN']], // decision 48c (0011_contacts.sql); decision 85 (0015_someday.sql)
  voice_notes:[['taskId','task_id','id'],['text','text','text']],
  // Decision 29 (0003_attachments.sql): the record of a photo or a recording; its file goes to Storage first (attFlush)
  attachments:[['taskId','task_id','id'],['kind','kind','kind'],['path','path','id'],['mime','mime','id'],['size','size','int'],['width','width','int'],['height','height','int'],['durationMs','duration_ms','int']],
  // Decision 46 (0005_subtasks.sql): the steps of a task, one row each
  subtasks:[['taskId','task_id','id'],['title','title','text'],['done','done','bool'],['order','sort_order','int']],
  // Decision 47 (0006_project_notes.sql): the notes of a project, one row each
  project_notes:[['projectId','project_id','id'],['title','title','text'],['body','body','text'],['pinned','pinned','bool']],
  // Decision 48c (0011_contacts.sql): the people of Responsable and Esperando a, one row each
  contacts:[['name','name','text'],['email','email','textN'],['phone','phone','textN']],
  /* Decision 88 (0016_shared.sql): a shared task, in three parts. shared_tasks, the common part (steps as a JSON list, js/share.js); owner_id is
     read only ('ro': read from the server, never sent nor part of the signature). shared_members, who is in it (owner_id: who added the row,
     the task's owner). shared_views, this person's own way of keeping it */
  shared_tasks:[['title','title','text'],['notes','notes','text'],['steps','steps','textN'],['date','date','day'],['deadline','deadline','dayN'],['priority','priority','pri'],['estimate','estimate','intN'],['status','status','status'],['completed','completed','ts'],['carried','carried','bool'],['postponed','postponed','intN'],['carriedSince','carried_since','dayN'],['share','owner_id','ro']],
  shared_members:[['taskId','task_id','id'],['userId','user_id','id'],['key','key','textN'],['leftAt','left_at','tsN'],['removed','removed','tsN'],['addedBy','owner_id','ro']],
  shared_views:[['taskId','task_id','id'],['spaceId','space_id','id'],['projectId','project_id','id'],['focus','focus','tsN'],['reminder','reminder','ts'],['reminderSent','reminder_sent','tsOpt'],['responsible','responsible','textN'],['waitingFor','waiting_for','textN'],['waiting','waiting','bool'],['review','review','dayN'],['readAt','read_at','tsN']], // v0.39.1: waiting, this person's Por confirmar (0017_shared_fix.sql); v0.40.0: their review day and the comments read (0018)
  shared_comments:[['taskId','task_id','id'],['kind','kind','ckind'],['body','body','textN'],['toUser','to_user','id'],['groupId','group_id','textN'],['seen','seen','tsN'],['addedBy','owner_id','ro']] }; // decision 90 (0018_shared_comments.sql): addedBy is the author // v0.39.1: waiting, this person's Por confirmar (0017_shared_fix.sql)
const syncTs = v => { if(!v) return null; const d=new Date(v); return isNaN(d) ? null : d.toISOString(); };
const SYNC_TO={ id:v=>v==null||v===''?null:String(v), text:v=>v==null?'':String(v), int:v=>v==null||v===''||isNaN(+v)?null:Math.round(+v), bool:v=>!!v,
  day:v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?v:null, dayN:v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?String(v).slice(0,10):null, ts:syncTs, tsOpt:syncTs, tsN:syncTs, intN:v=>{ const n=v==null||v===''?NaN:Math.round(+v); return isFinite(n)&&n>0?n:null; }, textN:v=>v==null||v===''?null:String(v), ro:v=>v==null||v===''?null:String(v), pri:v=>['high','mid','none'].includes(v)?v:'none', status:v=>['pending','done','waiting'].includes(v)?v:'pending', kind:v=>['photo','audio'].includes(v)?v:null, ckind:v=>v==='nudge'?'nudge':'comment' };
const syncNullable = k => k==='textN'||k==='tsN'||k==='dayN'||k==='intN';
// Columns the database turned out not to have (table.column), for this session: 0004_repeat_focus.sql, 0007_deadline.sql or 0008_estimate_postponed.sql not run yet
const SYNC_NOCOL=new Set();
const syncNoCol = (table, c) => SYNC_NOCOL.has(table+'.'+c);
// A local record as a row: always the same keys in the same order, so the signature only changes with the content
function syncToRow(table, rec){ const row={id:String(rec.id), created:syncTs(rec.created)};
  SYNC_FIELDS[table].forEach(([f,c,k])=>{ let v=SYNC_TO[k](rec[f]); if(k==='status'&&v==='waiting'&&syncNoCol(table,'status:waiting')) v='pending'; // decision 41 on a database that refuses it: pending there, waiting here
    if(k==='ro') return; // decision 88: read only, the server's alone
    if(syncNullable(k)){ if(v!==null&&!syncNoCol(table,c)) row[c]=v; } else if(k!=='tsOpt'||v!==null) row[c]=v; });
  row.modified=syncTs(rec.modified)||row.created||EPOCH;
  row.deleted=null; // sent every time: a record back after its deletion clears the server's mark
  return row; }
// The row that goes up: a nullable column the signature left out goes as null, so a value cleared here is cleared there too
function syncSendRow(table, row){ let out=row; SYNC_FIELDS[table].forEach(([f,c,k])=>{ if(syncNullable(k)&&!(c in row)&&!syncNoCol(table,c)){ if(out===row) out=Object.assign({}, row); out[c]=null; } }); return out; }
// A row as a local record. A voice note keeps no modified until it is edited (decision 19). A nullable column the row lacks (a database
// without it) is left out, and the merge keeps the device's value
function syncFromRow(table, row){ const rec={id:row.id, created:syncTs(row.created)};
  SYNC_FIELDS[table].forEach(([f,c,k])=>{ if(syncNullable(k)&&!(c in row)) return; rec[f]=SYNC_TO[k](row[c]); });
  const m=syncTs(row.modified); if(table!=='voice_notes' || (m && m!==rec.created)) rec.modified=m; return rec; }
// A short hash of the row text (cyrb53): the signature kept for each record
function syncHash(str){ let h1=0xdeadbeef, h2=0x41c6ce57; for(let i=0;i<str.length;i++){ const c=str.charCodeAt(i); h1=Math.imul(h1^c,2654435761); h2=Math.imul(h2^c,1597334677); }
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909); h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (4294967296*(2097151&h2)+(h1>>>0)).toString(36); }
const syncSig = row => syncHash(JSON.stringify(row));
const syncDemoId = id => String(id).startsWith('demo-');
// Records that never go up: demo data, notes and attachments of demo tasks, the initial spaces until they get their real id, and an attachment
// whose file has not reached Storage yet (no path: attFlush gives it one once uploaded)
const syncSkip = (table, rec) => syncDemoId(rec.id) || (table==='spaces'&&INITIAL_SPACES.includes(rec.id)) || ((table==='voice_notes'||table==='attachments'||table==='subtasks')&&syncDemoId(rec.taskId)) || (table==='project_notes'&&syncDemoId(rec.projectId)) || (table==='attachments'&&!rec.path);
// A table the database does not have yet (attachments before 0003_attachments.sql ran, subtasks before 0005_subtasks.sql, project_notes before
// 0006_project_notes.sql): left out of this session's sync
const SYNC_LATE={attachments:['0003_attachments.sql','Los adjuntos se quedan en este dispositivo'], subtasks:['0005_subtasks.sql','Los pasos se quedan en este dispositivo'], project_notes:['0006_project_notes.sql','Las notas de proyecto se quedan en este dispositivo'], contacts:['0011_contacts.sql','Los contactos se quedan en este dispositivo'],
  inbox:['0010_inbox.sql','Siri y el Atajo de iOS no están disponibles'], shortcut_keys:['0010_inbox.sql','Siri y el Atajo de iOS no están disponibles'], // not synced tables: the Shortcut's inbox and key (js/inbox.js)
  crypto_keys:['0012_encryption.sql','El cifrado no se puede activar'], // decision 63a: the account's wrapped data key (js/e2e.js)
  shared_tasks:['0016_shared.sql','Las tareas compartidas no están disponibles'], shared_members:['0016_shared.sql','Las tareas compartidas no están disponibles'], shared_views:['0016_shared.sql','Las tareas compartidas no están disponibles'], shared_comments:['0018_shared_comments.sql','Los comentarios de las tareas compartidas no están disponibles']}; // decision 88 // decision 63a: the account's wrapped data key (js/e2e.js)
// Whether a request failed because the table is not there: PostgREST's PGRST205 («Could not find the table»), PostgreSQL's 42P01 («relation
// does not exist»). Nothing else: PGRST002 (a schema cache still loading, as right after all.sql) is a passing error that fails the pass and
// is retried, never a reason to leave a table out (decision 63a: a table left out would be marked encrypted). The first time it is logged
function syncAbsent(missing, table, error){ if(!SYNC_LATE[table]||!error) return false; const m=String(error.message||'')+' '+String(error.code||'');
  if(!/42P01|PGRST205|could not find the table|relation .* does not exist/i.test(m)) return false;
  if(!missing.has(table)){ missing.add(table); log('warn','La base de datos no tiene todavía la tabla '+table+': falta '+SYNC_LATE[table][0]+'. '+SYNC_LATE[table][1]); } return true; }
const syncMissing = table => !!(SY&&SY.remote&&((SY.remote.missing&&SY.remote.missing.has(table))||(SHARE_RT.includes(table)&&!SY.remote.shared))); // decision 88: the shared tables only with an adapter that has them (Supabase; a test's fake says so)
// The columns this version syncs, per table: a change makes the next run pull that table whole (see syncRun)
const syncFieldsSig = () => Object.fromEntries(SYNC_TABLES.map(({table})=>[table, (SYNC_FIELDS[table]||[]).map(f=>f[1]).join(',')]));
function syncState(){ let s=null; try{ s=JSON.parse(localStorage.getItem(SYNC_KEY)||'null'); }catch(e){}
  if(!s||typeof s!=='object') s={}; ['known','cursor','del'].forEach(k=>{ if(!s[k]||typeof s[k]!=='object') s[k]={}; });
  SYNC_TABLES.forEach(({table})=>{ s.known[table]=s.known[table]||{}; s.del[table]=s.del[table]||{}; }); return s; }
function syncWrite(s){ try{ localStorage.setItem(SYNC_KEY, JSON.stringify(s)); return true; }catch(e){ log('warn','No se pudo guardar el estado de la sincronización: '+(e&&e.message||e)); return false; } }
const syncTime = v => { const t=Date.parse(v||''); return isNaN(t)?0:t; };
const syncOffline = e => !navigator.onLine || /fetch|network|load failed|conexi|timeout|abort/i.test(String(e&&(e.message||e.name)||e));

/* ---------- Remote adapter: Supabase ---------- */
function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=()=>res(); s.onerror=()=>rej(new Error('No se pudo cargar '+src)); document.head.appendChild(s); }); }
// After the Google sign-in: the code and any error leave the address, other parameters (such as ?add=) stay
function cleanAuthUrl(){ try{ const u=new URL(location.href); const err=u.searchParams.get('error_description')||u.searchParams.get('error');
  let n=0; ['code','error','error_code','error_description','state'].forEach(k=>{ if(u.searchParams.has(k)){ u.searchParams.delete(k); n++; } });
  if(n) history.replaceState(history.state, '', u.pathname+(u.searchParams.toString()?'?'+u.searchParams:'')+u.hash);
  if(err){ log('error','Inicio de sesión rechazado: '+err); toast(/no tiene acceso/i.test(err)?'Esta cuenta no tiene acceso':'No se pudo iniciar sesión'); } }catch(e){} } // decision 63b: the Auth hook refuses an email nobody invited
function supabaseRemote(cfg){
  let client=null; const T=SYNC_TABLES.map(t=>t.table); const fnUrl=cfg.url+'/functions/v1/send-reminders';
  const db=()=>{ if(!client) throw new Error('Cliente de Supabase no cargado'); return client; };
  const rows=({data,error})=>{ if(error) throw error; return data||[]; };
  const user=u=>u?{id:u.id, email:u.email||''}:null;
  let noSent=false; const stripSent=r=>{ if(!('reminder_sent' in r)) return r; const c=Object.assign({}, r); delete c.reminder_sent; return c; };
  // Decisions 29 and 46 published before 0003_attachments.sql or 0005_subtasks.sql ran: the table is not there, the rest syncs as before and
  // the attachments or the steps stay on the device
  const missing=new Set(), absent=(table, error)=>syncAbsent(missing, table, error);
  let lastRefresh=0; // when this adapter last refreshed the session itself (ensureSession)
  return { missing, baseUrl:cfg.url, shared:true, // decision 88: the shared tables (0016_shared.sql; a database without them answers «absent»)
    async init(){
      if(!client){ if(!window.supabase) await loadScript(SUPABASE_JS);
        client=window.supabase.createClient(cfg.url, cfg.anonKey, {auth:{flowType:'pkce', detectSessionInUrl:true, persistSession:true, autoRefreshToken:true, storageKey:'tareas-auth'}}); }
      const back=new URLSearchParams(location.search).has('code'); // back from Google: getSession exchanges the code first
      const {data, error}=await client.auth.getSession(); cleanAuthUrl(); if(error) throw error;
      const u=user(data&&data.session&&data.session.user);
      if(back && !u){ log('error','Inicio de sesión no completado: la vuelta de Google no trajo sesión'); toast('No se pudo iniciar sesión'); }
      return u; },
    // The callback runs outside the auth lock: calling the client from inside it can wait for ever
    onAuth(cb){ db().auth.onAuthStateChange((ev, session)=>{ if(ev==='SIGNED_IN'||ev==='SIGNED_OUT'||ev==='USER_UPDATED') setTimeout(()=>cb(user(session&&session.user), ev), 0); }); },
    /* v0.37.1: the session before a pass. A device asleep for hours (its refresh timer did not run) wakes with an expired token, and a
       request sent then goes out with the public key alone, as role anon: «permission denied for function tareas_team_me», refusals of the
       row rules. A token that has expired or expires within SESSION_MARGIN is refreshed first, and realtime gets the new one (supabase-js
       also does it on TOKEN_REFRESHED). 'ok', 'refreshed', 'none' (no session) or 'failed' (the refresh did not answer, as just after
       waking: the pass waits, never runs as anon). A session refreshed here in the last 5 minutes is taken as it is, even forced: a clock
       that runs fast (the expiry comes from the server) never makes it refresh pass after pass, and a refusal that keeps coming never
       hits the refresh rate limit (a 429 there would sign the account out) */
    async ensureSession(force){ const c=db(); let s=null, err=null;
      try{ const r=await c.auth.getSession(); s=r.data&&r.data.session||null; err=r.error||null; }catch(e){ err=e; }
      const fresh=x=>!!(x&&x.access_token&&((x.expires_at||0)*1000-Date.now()>SESSION_MARGIN));
      if(!err&&!s) return 'none';
      if(!err&&s&&s.access_token&&Date.now()-lastRefresh<300e3) return 'ok';
      if(!err&&!force&&fresh(s)) return 'ok';
      let r; try{ r=await c.auth.refreshSession(); }catch(e){ r={error:e}; }
      const n=r&&r.data&&r.data.session;
      if(n&&n.access_token){ lastRefresh=Date.now(); try{ Promise.resolve(c.realtime.setAuth(n.access_token)).catch(()=>{}); }catch(e){} return 'refreshed'; }
      const m=String(r&&r.error&&(r.error.name+' '+r.error.message)||'');
      return /fetch|network|timeout|Retryable|5\d\d/i.test(m)||!m ? 'failed' : 'none'; },
    // 'fresh', 'expired' (or within SESSION_MARGIN of it) or 'none', without refreshing; one refreshed here in the last 5 minutes is fresh
    async sessionState(){ try{ const raw=localStorage.getItem('tareas-auth'), s=raw&&JSON.parse(raw); const x=s&&(s.currentSession||s); if(!x||!x.access_token) return 'none';
      if(Date.now()-lastRefresh<300e3) return 'fresh';
      return (x.expires_at||0)*1000-Date.now()>SESSION_MARGIN?'fresh':'expired'; }catch(e){ return 'none'; } },
    async signIn(){ const {error}=await db().auth.signInWithOAuth({provider:'google', options:{redirectTo:location.origin+location.pathname}}); if(error) throw error; },
    async signOut(){ const {error}=await db().auth.signOut({scope:'local'}); if(error) throw error; },
    async pull(table, after, limit){ let q=db().from(table).select('*').order('server_ts',{ascending:true}).order('id',{ascending:true}).limit(limit); if(after) q=q.gt('server_ts', after); const res=await q; if(absent(table, res.error)) return []; return rows(res); },
    async byIds(table, ids){ return rows(await db().from(table).select('*').in('id', ids)); },
    // Rows the server keeps because its copy is newer are left out of the answer (trigger in 0001_init.sql)
    async upsert(table, list){ const send=l=>db().from(table).upsert(l, {onConflict:'id', defaultToNull:false}).select('id');
      let res=await send(noSent?list.map(stripSent):list);
      // Block 9 published before 0002_push.sql ran: without the reminder_sent column the rows go without it (the reminders then may notify once more)
      if(res.error && table==='tasks' && /reminder_sent/.test(res.error.message||'')){ if(!noSent) log('warn','La base de datos no tiene todavía la columna reminder_sent: falta 0002_push.sql'); noSent=true; res=await send(list.map(stripSent)); }
      return rows(res); },
    async markDeleted(table, items){ return rows(await db().from(table).upsert(items.map(x=>({id:x.id, deleted:x.ts, modified:x.ts})), {onConflict:'id', defaultToNull:false}).select('id')); },
    subscribe(uid, onRow, onStatus){ const c=db(); const ch=c.channel(syncTopic(uid)); // a topic of its own: the one being left may linger
      T.filter(t=>!missing.has(t)).forEach(t=>ch.on('postgres_changes', Object.assign({event:'*', schema:'public', table:t}, SHARE_RT.includes(t)?{}:{filter:'owner_id=eq.'+uid}), p=>{ if(p&&p.new&&p.new.id) onRow(t, p.new); })); // decision 88: the shared tables by their rules, not by owner
      if(!missing.has('inbox')) ch.on('postgres_changes', {event:'INSERT', schema:'public', table:'inbox', filter:'owner_id=eq.'+uid}, p=>{ if(p&&p.new&&p.new.id) onRow('inbox', p.new); }); // Siri: a phrase just arrived
      if(!missing.has('team_notices')) ch.on('postgres_changes', {event:'INSERT', schema:'public', table:'team_notices', filter:'recipient_id=eq.'+uid}, p=>{ if(p&&p.new&&p.new.id) onRow('team_notices', {id:p.new.id}); }); // decision 63b: a task sent to this member
      ch.subscribe((st, err)=>onStatus(st, err)); return ()=>{ try{ c.removeChannel(ch); }catch(e){} }; },
    // Block 9: the Edge Function's public key, this device's subscription (0002_push.sql) and the account's devices
    async pushKey(){ const r=await fetch(fnUrl+'?publicKey', {headers:{apikey:cfg.anonKey}}); const j=await r.json().catch(()=>({}));
      if(!r.ok) throw new Error('Función de notificaciones: '+(j.error||'HTTP '+r.status)); return j.publicKey; },
    async pushSave(s){ const {error}=await db().rpc('tareas_push_subscribe', {p_id:s.id, p_endpoint:s.endpoint, p_p256dh:s.p256dh, p_auth:s.auth, p_device:s.device}); if(error) throw error; },
    async pushList(){ return rows(await db().from('push_subscriptions').select('id,device,created').is('deleted', null).order('created', {ascending:true})); },
    async pushRevoke(id){ const ts=new Date().toISOString(); return rows(await db().from('push_subscriptions').update({deleted:ts, modified:ts}).eq('id', id).select('id')); },
    async pushTest(id){ const {data}=await db().auth.getSession(); const tok=data&&data.session&&data.session.access_token; if(!tok) throw new Error('Sin sesión');
      const r=await fetch(fnUrl, {method:'POST', headers:{apikey:cfg.anonKey, Authorization:'Bearer '+tok, 'Content-Type':'application/json'}, body:JSON.stringify({test:true, id})});
      const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error('Función de notificaciones: '+(j.error||'HTTP '+r.status)); return j; },
    // Decision 29: the private bucket, a folder per user (0003_attachments.sql); downloads through short-lived signed URLs
    // supabase-js sends a Blob as a form whose file part carries the Blob's own type: the type is set on the Blob itself
    async fileUpload(path, blob, mime){ const type=mime||blob.type||'application/octet-stream', b=blob.type===type?blob:new Blob([blob], {type});
      const {error}=await db().storage.from(ATT_BUCKET).upload(path, b, {contentType:type, upsert:true, cacheControl:'31536000'}); if(error) throw error; },
    // Siri and the iOS Shortcut (0010_inbox.sql): the rows not taken yet, oldest first, and marking them taken; the account's key row
    async inboxList(){ const res=await db().from('inbox').select('id,text,url,source,created').is('taken', null).order('created', {ascending:true}).limit(100); if(absent('inbox', res.error)) return []; return rows(res); },
    // o.clear: the phrase leaves the server in the same update (kept for completeness; with encryption on the app empties them after its push)
    async inboxTake(ids, ts, o){ return rows(await db().from('inbox').update(Object.assign({taken:ts}, o&&o.clear?{text:'', url:null}:{})).in('id', ids).select('id')); },
    // Activating encryption: the phrases already taken leave the server
    async inboxClear(){ const res=await db().from('inbox').update({text:'', url:null}).not('taken', 'is', null).neq('text', '').select('id'); if(absent('inbox', res.error)) return []; return rows(res); },
    // Decision 63a (0012_encryption.sql): the account's data key, wrapped by the encryption password. One row per user; insert fails if
    // another device activated first. A database without the table answers null (absent: logged once, Ajustes says it cannot be activated)
    // Every column: the team's key pair too (0013_team.sql) when the database has it
    async cryptoGet(){ const res=await db().from('crypto_keys').select('*').maybeSingle(); if(absent('crypto_keys', res.error)) return null; if(res.error) throw res.error; return res.data||null; },
    async cryptoPut(row){ const {error}=await db().from('crypto_keys').insert(row); if(error) throw error; },
    // Only when the row still matches (null: still null), so a change made meanwhile by another device is never overwritten
    async cryptoPatch(owner, match, patch){ let q=db().from('crypto_keys').update(patch).eq('owner_id', owner); Object.keys(match).forEach(c=>{ q=match[c]===null?q.is(c, null):q.eq(c, match[c]); }); return rows(await q.select('kid')); },
    /* Decision 63b, c and d (0013_team.sql): the team, all through functions that check who calls. teamMe answers {absent:true} on a database
       without 0013 (the app then works as before), null for an account without access */
    async teamMe(){ const {data, error}=await db().rpc('tareas_team_me'); if(error){ if(teamAbsentErr(error)){ missing.add('team_notices'); return {absent:true}; } throw error; } return data||null; },
    async teamDir(){ return rows(await db().rpc('tareas_team_directory')); },
    async teamList(){ return rows(await db().rpc('tareas_team_list')); },
    async teamInvite(email, name){ const {data, error}=await db().rpc('tareas_team_invite', {p_email:email, p_name:name}); if(error) throw error; return data; },
    async teamQuota(id, quota){ const {error}=await db().rpc('tareas_team_quota', {p_id:id, p_quota:quota}); if(error) throw error; },
    async teamRevoke(id){ const {error}=await db().rpc('tareas_team_revoke', {p_id:id}); if(error) throw error; },
    async teamDelete(id){ const {data, error}=await db().rpc('tareas_team_delete', {p_id:id}); if(error) throw error; return data; }, // 0021: 'deleted', 'removing' or 'gone'
    // «Avisar a…»: inserted without reading it back; the server's «too soon» comes as an error whose details say until when
    async noticeSend(row){ const {error}=await db().from('team_notices').insert(row); if(error) throw error; },
    async noticeList(uid){ return rows(await db().from('team_notices').select('id,sender_id,payload,created').eq('recipient_id', uid).is('taken', null).is('dismissed', null).order('created', {ascending:true}).limit(200)); },
    // The notices this account sent (its other devices see them too): their state only, never the payload (a copy only the recipient opens)
    async noticeSent(uid, since, cols){ return rows(await db().from('team_notices').select(cols||TEAM_SENT_COLS).eq('sender_id', uid).gte('created', since).order('created', {ascending:false}).limit(500)); },
    // Decision 78: the recipient's notices behind the given ids (their tasks 'nt-<id>'), to compare with those tasks; never the payload
    async noticeFollow(uid, ids){ return rows(await db().from('team_notices').select('id,taken,dismissed,planned,done,followed').eq('recipient_id', uid).in('id', ids)); },
    async noticeMark(id, patch){ return rows(await db().from('team_notices').update(patch).eq('id', id).select('id')); },
    async feedbackSend(row){ const {error}=await db().from('team_feedback').insert(row); if(error) throw error; },
    async feedbackList(){ return rows(await db().from('team_feedback').select('id,sender_id,kind,payload,created,status').order('created', {ascending:false}).limit(200)); },
    async feedbackMark(id, status){ return rows(await db().from('team_feedback').update({status}).eq('id', id).select('id')); },
    async keyGet(){ const res=await db().from('shortcut_keys').select('space_id,created,revoked').maybeSingle(); if(absent('shortcut_keys', res.error)) return null; if(res.error) throw res.error; return res.data||null; },
    async keyPut(row){ const res=await db().from('shortcut_keys').upsert(row, {onConflict:'owner_id'}); if(absent('shortcut_keys', res.error)) throw new Error('Falta 0010_inbox.sql'); if(res.error) throw res.error; },
    async keyPatch(owner, patch){ return rows(await db().from('shortcut_keys').update(patch).eq('owner_id', owner).select('owner_id')); },
    // A file as it is in Storage (cryptoRemote opens an encrypted one)
    async fileDownload(path, ttl){ const url=await this.fileUrl(path, ttl); const r=await fetch(url, {cache:'no-store'}); if(!r.ok) throw new Error('HTTP '+r.status+' '+(await r.text().catch(()=>'')).slice(0,200)); return r.blob(); },
    async fileUrl(path, ttl){ const {data, error}=await db().storage.from(ATT_BUCKET).createSignedUrl(path, ttl||SIGN_TTL); if(error) throw error; if(!data||!data.signedUrl) throw new Error('Sin enlace firmado'); return data.signedUrl; }
  };
}

/* ---------- Merge ---------- */
// The initial spaces get a real id: the server's space with the same name (accents and case ignored) or a new one.
// pool: the server's spaces on a first connection; otherwise the local ones that already have a real id (a restored old copy).
// On a first connection, an initial space with no namesake takes the server's space in the same place (by order) that no other took:
// a new device of an account whose Trabajo is called Deloitte opens on Deloitte, instead of a new empty Trabajo (Enric, 29 November)
function syncRemapSpaces(W, pool){ const out=[], used=new Set(), mine=W.spaces.filter(s=>INITIAL_SPACES.includes(s.id));
  const cands=(pool||W.spaces.filter(s=>!INITIAL_SPACES.includes(s.id))).slice().sort((a,b)=>(+a.order||0)-(+b.order||0)||String(a.created||'').localeCompare(String(b.created||'')));
  const pick=new Map(); mine.forEach(sp=>{ const m=cands.find(r=>!used.has(r.id) && norm(r.name).trim()===norm(sp.name).trim()); if(m){ pick.set(sp, m); used.add(m.id); } });
  // By place only for an initial space with nothing in it (a new device): local tasks or projects never land in a space they were not made for
  const empty=sp=>!W.projects.some(p=>p&&p.spaceId===sp.id&&!syncDemoId(p.id))&&!W.tasks.some(x=>x&&x.spaceId===sp.id&&!syncDemoId(x.id));
  if(pool) mine.slice().sort((a,b)=>(+a.order||0)-(+b.order||0)).forEach(sp=>{ if(pick.has(sp)||!empty(sp)) return; const m=cands.find(r=>!used.has(r.id)); if(m){ pick.set(sp, m); used.add(m.id); sp.byPlace=true; } });
  mine.forEach(sp=>{ const old=sp.id, match=pick.get(sp)||null, byPlace=!!sp.byPlace; delete sp.byPlace;
    const nid=match?match.id:uid();
    if(match && W.spaces.some(s=>s!==sp && s.id===nid)) W.spaces.splice(W.spaces.indexOf(sp),1); // already here: the copy goes
    else if(match) Object.assign(sp, match); // the server's space as it is there: same id, name and order
    else { sp.id=nid; if(!sp.modified) sp.modified=sp.created||new Date().toISOString(); }
    W.projects.forEach(p=>{ if(p.spaceId===old) p.spaceId=nid; }); W.tasks.forEach(x=>{ if(x.spaceId===old) x.spaceId=nid; });
    if(W.settings && W.settings.activeSpace===old) W.settings.activeSpace=nid;
    ['workWeek','dayHours'].forEach(k=>{ if(W.settings && W.settings[k] && old in W.settings[k]){ const w=Object.assign({}, W.settings[k]); w[nid]=w[old]; delete w[old]; W.settings[k]=w; } }); // decisions 35 and 60a: the space's calendar option and working hours follow its new id
    if(byPlace && old==='trabajo' && W.settings && !(W.settings.workWeek && nid in W.settings.workWeek)) W.settings.workWeek=Object.assign({}, W.settings.workWeek, {[nid]:true}); // Trabajo's Monday to Friday goes with it (decision 35)
    out.push({from:old, to:nid, name:sp.name, found:!!match, byPlace}); });
  return out; }
// Server rows into the working copy W, newest modified first; st.known learns what the server holds. Returns what changed here
function syncMerge(W, st, table, rows, stats){
  const list=SYNC_TABLES.find(t=>t.table===table).list, known=st.known[table], dels=st.del[table];
  const ex=shExcluded(W, table); // decision 88: a shared task (and its steps) is not this table's, whatever comes for its id
  const at=new Map(); W[list].forEach((r,i)=>{ if(r&&r.id!=null&&!(ex&&ex.rec(r))) at.set(r.id,i); });
  let removed=false;
  rows.forEach(row=>{ if(!row||row.id==null||syncDemoId(row.id)) return; const id=row.id;
    if(ex&&ex.row(row)){ known[id]=row.deleted?'x':'?'; return; } // a copy left from before it was shared: '?' so this device deletes it there
    const i=at.has(id)?at.get(id):-1, local=i>=0?W[list][i]:null;
    const remote=row.deleted?null:crUnread(table, syncFromRow(table,row), local), rsig=remote?syncSig(syncToRow(table,remote)):'x'; // decision 63a: a text that did not open
    if(!local){
      if(remote){ // known and missing here: deleted on this device and not yet sent. The later of the two wins
        const pend=known[id]!==undefined && known[id]!=='x', d=pend?(dels[id]=dels[id]||new Date().toISOString()):null;
        if(pend && syncTime(row.modified)<=syncTime(d)){ known[id]=rsig; return; }
        W[list].push(remote); at.set(id, W[list].length-1); delete dels[id]; stats.added++; }
      known[id]=rsig; return; }
    const lrow=syncToRow(table,local), lsig=syncSig(lrow);
    if(lsig===rsig){ known[id]=rsig; return; }
    const dirty=lsig!==known[id], rm=syncTime(row.modified), lm=syncTime(lrow.modified);
    // Back here after its deletion went up (Deshacer, a restored copy): that deletion is older than the return, which wins
    const takeRemote = !(known[id]==='x' && !remote) && (rm>lm || (rm===lm && !dirty));
    // A conflict only when the server holds something this device did not know, edited on both sides. Not one: its own last upload pulled
    // again (the pull overlaps the previous pass) under a newer edit here; nor two copies with the same modified, which differ only by what
    // every device does on its own without touching it (rollOver, a reminder already past marked as sent). Who wins does not change
    if(dirty && known[id]!=='x' && rsig!==known[id] && rm!==lm) stats.conflicts.push({table, id, won:takeRemote?'servidor':'local'});
    known[id]=rsig; // what the server holds now: a local copy that stays different goes up afterwards
    // Decision 56: rollOver counts without touching modified, so two copies with the same time can each hold part of the count (a device
    // closed for days counts once from its old copy). With equal times the count never goes down: the higher count and the earlier first day win (a shared task too, decision 88)
    const tally=(table==='tasks'||table==='shared_tasks')&&remote&&rm===lm ? {postponed:Math.max(+local.postponed||0, +remote.postponed||0)||null, carriedSince:[local.carriedSince, remote.carriedSince].filter(Boolean).sort()[0]||null} : null;
    if(!takeRemote){ if(tally&&(tally.postponed!==(local.postponed||null)||tally.carriedSince!==(local.carriedSince||null))){ Object.assign(W[list][i], tally); stats.updated++; } return; } // counted as a change, so the merged copy is kept
    if(!remote){ W[list][i]=null; removed=true; stats.removed++;
      if(table==='tasks'){ W.voiceNotes.forEach((v,j)=>{ if(v&&v.taskId===id){ W.voiceNotes[j]=null; } }); W.attachments.forEach((a,j)=>{ if(a&&a.taskId===id){ W.attachments[j]=null; } }); W.subtasks.forEach((s,j)=>{ if(s&&s.taskId===id){ W.subtasks[j]=null; } }); }
      if(table==='projects') W.projectNotes.forEach((n,j)=>{ if(n&&n.projectId===id){ W.projectNotes[j]=null; W.attachments.forEach((a,k)=>{ if(a&&a.taskId===n.id) W.attachments[k]=null; }); } });
      if(table==='project_notes') W.attachments.forEach((a,j)=>{ if(a&&a.taskId===id){ W.attachments[j]=null; } }); return; } // and a note its handwritten pages (js/ink.js) // a task deleted elsewhere takes its notes, attachments and steps; a project its notes (decision 47)
    const keep={}; Object.keys(local).forEach(k=>{ if(!(k in lrow) && !SYNC_FIELDS[table].some(f=>f[0]===k)) keep[k]=local[k]; }); // fields this model does not sync stay
    SYNC_FIELDS[table].forEach(([f,c,k])=>{ if(syncNullable(k)&&!(c in row)&&local[f]!=null) keep[f]=local[f]; }); // and a column the server lacks keeps the device's value
    W[list][i]=Object.assign(keep, remote, tally||{}); stats.updated++;
    if(table==='tasks'&&syncNoCol(table,'status:waiting')&&local.status==='waiting'&&remote.status==='pending'){ W[list][i].status='waiting'; if(local.waitingFor&&!W[list][i].waitingFor) W[list][i].waitingFor=local.waitingFor; } }); // so does a status it cannot hold (decision 41)
  if(removed) SYNC_TABLES.forEach(({list:l})=>{ W[l]=W[l].filter(Boolean); });
}
/* Applies server rows to the data, in one synchronous step so no tap can land in between. The result is written to storage and
   taken in by reloadFromStorage: open sheets, a focused field and typing waiting for its save are kept, and the screens redraw.
   pulled: {table: rows}; o.cursor moves the tables' cursors (a pull; realtime events do not); o.pool runs the space matching */
function syncApply(pulled, o){ o=o||{};
  const st=syncState(), stats={added:0, updated:0, removed:0, conflicts:[], remaps:[]};
  shStepsBump(DB); // decision 88: a step changed here makes its shared task newer before the merge, or a newer copy from elsewhere would take its steps away
  const W={spaces:DB.spaces.map(x=>Object.assign({},x)), projects:DB.projects.map(x=>Object.assign({},x)), tasks:DB.tasks.map(x=>Object.assign({},x)), voiceNotes:DB.voiceNotes.map(x=>Object.assign({},x)), attachments:DB.attachments.map(x=>Object.assign({},x)), subtasks:DB.subtasks.map(x=>Object.assign({},x)), projectNotes:DB.projectNotes.map(x=>Object.assign({},x)), contacts:DB.contacts.map(x=>Object.assign({},x)), shareMembers:DB.shareMembers.map(x=>Object.assign({},x)), shareComments:DB.shareComments.map(x=>Object.assign({},x)), settings:Object.assign({}, DB.settings)};
  shDerive(W); // decision 88: the shared tasks as the rows of shared_tasks and shared_views, folded back into the tasks after their merge
  if(o.pool || W.spaces.some(s=>INITIAL_SPACES.includes(s.id))) stats.remaps=syncRemapSpaces(W, o.pool||null);
  SYNC_TABLES.forEach(({table})=>{ const rows=pulled[table]||[]; if(rows.length) syncMerge(W, st, table, rows, stats);
    if(o.cursor) rows.forEach(r=>{ if(syncTime(r.server_ts)>syncTime(st.cursor[table])) st.cursor[table]=r.server_ts; });
    if(table==='shared_views') shFold(W, st, stats); });
  delete W.shareTasks; delete W.shareViews;
  const folded=stats.folded=foldVoiceNotes(W); // decision 49: voice notes that came from a device on an older version go into Notas, and up as deleted
  const changed=stats.added+stats.updated+stats.removed+stats.remaps.length+folded+(stats.shared||0);
  if(changed){ const t=todayStr(); W.tasks.forEach(x=>{ if(x.status==='pending'&&x.date&&x.date<t) Object.assign(x, rollPatch(x, t)); if(x.focus&&localDay(x.focus)<t) x.focus=null; }); dedupeSeries(W); dedupeNotices(W); // two devices made the same next task of a series offline, or added the same received task: one stays // as rollOver (a series that does not pile up goes to its next occurrence, decision 65e): never overdue, the reminder goes along (decision 25), Ahora of an earlier day emptied (decision 39), modified untouched
    if(!W.spaces.length) return stats; // never leave the app without a space (load would put Trabajo and Personal back)
    const raw=JSON.stringify(Object.assign({}, DB, W));
    try{ localStorage.setItem(KEY, raw); }catch(e){ log('error','Sincronización: no se pudieron guardar los cambios recibidos: '+(e&&e.message||e)); throw e; }
    syncWrite(st); reloadFromStorage('sync'); shNews(stats); setTimeout(cmNudgeCheck, 600); // decision 88: «Enric ha dejado de compartir…»; decision 90: a reminder's window
    stats.conflicts.forEach(c=>log('info','Conflicto resuelto: gana la copia '+(c.won==='servidor'?'del servidor':'local'), {table:c.table, id:c.id}));
    stats.remaps.forEach(r=>log('info','Espacio '+r.name+(r.found?' unido al de la cuenta':' con identificador nuevo'), r));
  } else syncWrite(st);
  return stats; }

/* ---------- Push ---------- */
// The records of a table as this device has them. Decision 88: the shared tasks are the rows of shared_tasks and shared_views (derived from the
// tasks, js/share.js), not of tasks; their steps travel inside them, not in subtasks
function syncRecs(list, table, D){ if(table==='shared_tasks') return shTaskRecs(D.tasks, D.subtasks); if(table==='shared_views') return shViewRecs(D.tasks);
  if(table==='tasks') return D.tasks.filter(x=>!x||!x.share); if(table==='subtasks'){ const ids=shIds(D.tasks); return ids.size?D.subtasks.filter(x=>!x||!ids.has(x.taskId)):D.subtasks; }
  return D[list]||[]; }
// What differs from the server now. dry: only count it (Ajustes), without marking anything
function syncCollect(dry){ const st=syncState(), now=new Date().toISOString(), up={}, del={}; let n=0, bumped=false;
  SYNC_TABLES.forEach(({list, table})=>{ const known=st.known[table], dels=st.del[table], here=new Set(); up[table]=[]; del[table]=[]; if(syncMissing(table)) return;
    if(!dry&&table==='shared_tasks') shStepsBump(DB); // decision 88: a step changed or deleted makes the shared task newer
    syncRecs(list, table, DB).forEach(rec=>{ if(!rec||rec.id==null) return; here.add(rec.id); if(syncSkip(table, rec)) return;
      if(known[rec.id]==='x' && !dry){ rec.modified=now; bumped=true; } // back after its deletion went up: this copy is the newest
      const row=syncToRow(table, rec), s=syncSig(row); if(s!==known[rec.id]){ const send=syncNoPlaceholder(table, rec, syncSendRow(table, row)); up[table].push({row:send, s, solo:send!==row&&!!rec.cxBad}); n++; }
      if(!dry) delete dels[rec.id]; });
    Object.keys(known).forEach(id=>{ if(known[id]==='x' || here.has(id) || syncDemoId(id)) return;
      if(table==='shared_tasks'&&!shMayDelete(id, dry, st)) return; // decision 88: only the owner deletes it for everyone; the others leave it
      if(table==='shared_comments'&&!cmMayDelete(id, dry, st)) return; // decision 90: a comment goes only when its author deleted it
      n++;
      if(!dry){ if(!dels[id]) dels[id]=now; del[table].push({id, ts:dels[id]}); } }); });
  if(!dry){ syncWrite(st); if(bumped){ SY.quiet=true; try{ save(); } finally{ SY.quiet=false; } } }
  return {up, del, count:n}; }
/* An upload that names a column the database lacks (repeat or focus before 0004_repeat_focus.sql) is refused whole: the column is noted
   once, logged, and the same rows go again without it. Any other error goes on as before */
const SYNC_NULLCOLS = table => SYNC_FIELDS[table].filter(([,,k])=>syncNullable(k)).map(([,c])=>c);
function syncColRefused(table, e){ const m=String(e&&(e.message||e.details||e)||'')+' '+String(e&&e.code||'');
  if(!/PGRST204|42703|column|schema cache/i.test(m)) return null; return SYNC_NULLCOLS(table).find(c=>!syncNoCol(table,c)&&new RegExp('(^|\\W)'+c+'(\\W|$)').test(m))||null; }
// The status check of 0001 (pending or done) refuses 'waiting' (decision 41) until 0004 widens it: from then on such tasks go up as pending
const syncWaitRefused = (table, e) => { const m=String(e&&(e.message||e.details||e)||'')+' '+String(e&&e.code||''); return table==='tasks'&&!syncNoCol(table,'status:waiting')&&/23514|check constraint/i.test(m)&&/status/i.test(m); };
const NOCOL_WHAT={repeat:'La repetición', focus:'Ahora', waiting_for:'Esperando a', deadline:'La fecha límite', estimate:'El tiempo estimado y las veces que se ha aplazado', closed_day:'El día cerrado', responsible:'El responsable', someday:'Algún día', review:'El día de revisión propio de las compartidas', read_at:'Los comentarios leídos'},
  NOCOL_FILE={deadline:'0007_deadline.sql', estimate:'0008_estimate_postponed.sql', postponed:'0008_estimate_postponed.sql', carried_since:'0008_estimate_postponed.sql', closed_day:'0009_closed_day.sql', responsible:'0011_contacts.sql', someday:'0015_someday.sql', review:'0018_shared_comments.sql', read_at:'0018_shared_comments.sql'}; // the migration that adds each column (0004 unless said)
async function syncUpsert(table, rows){ for(;;){ const send=rows.map(r=>{ let o=r; SYNC_NULLCOLS(table).forEach(c=>{ if(syncNoCol(table,c)&&c in o){ if(o===r) o=Object.assign({}, r); delete o[c]; } });
      if(o.status==='waiting'&&syncNoCol(table,'status:waiting')){ if(o===r) o=Object.assign({}, r); o.status='pending'; } return o; });
    try{ return await SY.remote.upsert(table, send); }
    catch(e){ if(syncWaitRefused(table, e)){ SYNC_NOCOL.add(table+'.status:waiting'); log('warn','La base de datos no admite todavía el estado Por confirmar: falta 0004_repeat_focus.sql. Esas tareas se envían como pendientes y siguen por confirmar en este dispositivo'); continue; }
      const c=syncColRefused(table, e); if(!c) throw e; SYNC_NOCOL.add(table+'.'+c);
      // decision 56: the three columns of 0008 come together, so one refused means the three are missing: one line in the log, not three
      const g=c in NOCOL_FILE&&NOCOL_FILE[c]!==NOCOL_FILE.deadline ? Object.keys(NOCOL_FILE).filter(k=>NOCOL_FILE[k]===NOCOL_FILE[c]) : [c]; g.forEach(k=>SYNC_NOCOL.add(table+'.'+k));
      log('warn','La base de datos no tiene todavía '+(g.length>1?'las columnas '+listY(g.map(k=>table+'.'+k)):'la columna '+table+'.'+c)+': falta '+(NOCOL_FILE[c]||'0004_repeat_focus.sql')+'. '+NOCOL_WHAT[g[0]]+(g.length>1?' se quedan':' se queda')+' en este dispositivo'); } } }
// Decision 63a: a text shown as CRYPTO_PLACEHOLDER (it did not open, crUnread) never goes up: the server keeps its own value for that column
function syncNoPlaceholder(table, rec, row){ const bad=(rec.cxBad||[]).filter(f=>rec[f]===CRYPTO_PLACEHOLDER); if(!bad.length) return row; const out=Object.assign({}, row);
  SYNC_FIELDS[table].forEach(([f,c])=>{ if(bad.includes(f)) delete out[c]; }); return out; }
async function syncPush(c){ const out={pushed:0, deleted:0, kept:0}; const late={};
  for(const {table} of SYNC_TABLES){
    // A row without some column (a text that did not open) goes alone: PostgREST takes the columns of a request from all its rows, and a column
    // missing from one row would be written as empty
    const all=c.up[table], parts=[]; for(let i=0, normal=all.filter(x=>!x.solo);i<normal.length;i+=SYNC_CHUNK) parts.push(normal.slice(i,i+SYNC_CHUNK)); all.filter(x=>x.solo).forEach(x=>parts.push([x]));
    for(const part of parts){
      const ok=new Set((await syncUpsert(table, part.map(x=>x.row))).map(r=>r.id)); const st=syncState();
      part.forEach(x=>{ if(ok.has(x.row.id)){ st.known[table][x.row.id]=x.s; out.pushed++; } else (late[table]=late[table]||[]).push(x.row.id); }); syncWrite(st); }
    for(let i=0;i<c.del[table].length;i+=SYNC_CHUNK){ const part=c.del[table].slice(i,i+SYNC_CHUNK);
      const ok=new Set((await SY.remote.markDeleted(table, part)).map(r=>r.id)); const st=syncState();
      part.forEach(x=>{ if(ok.has(x.id)){ st.known[table][x.id]='x'; delete st.del[table][x.id]; out.deleted++; } else (late[table]=late[table]||[]).push(x.id); }); syncWrite(st); } }
  // The server kept a newer copy of these: fetch them so the newest wins here too
  const got={}; for(const table of Object.keys(late)){ got[table]=[]; for(let i=0;i<late[table].length;i+=100){ got[table].push(...await SY.remote.byIds(table, late[table].slice(i,i+100))); } out.kept+=late[table].length; }
  if(out.kept) syncApply(got, {});
  return out; }
// v0.37.2: the tables are asked for at once, not one after another (each answer waited for the one before); the pages of one table still go in order
async function syncPull(cursor){ const out={};
  await Promise.all(SYNC_TABLES.map(async ({table})=>{ if(syncMissing(table)){ out[table]=[]; return; } let after=cursor&&cursor[table]?new Date(syncTime(cursor[table])-SYNC_OVERLAP).toISOString():null; const rows=[];
    for(;;){ const page=await SY.remote.pull(table, after, SYNC_PAGE); if(page.length<SYNC_PAGE){ rows.push(...page); break; }
      // A full page: the rows of its last instant may continue on the next one, so they are asked for again from the one before
      const last=page[page.length-1].server_ts, keep=page.filter(r=>r.server_ts!==last);
      if(!keep.length){ rows.push(...page); after=last; continue; } rows.push(...keep); after=keep[keep.length-1].server_ts; }
    out[table]=rows; }));
  return out; }

/* ---------- Runs ---------- */
function syncPaint(){ if(!SY) return; if(SY.user && !SY.running){ try{ SY.pending=syncOtherOwner()?0:syncCollect(true).count; }catch(e){} } // another account's data are never pending for this one
  if(onSettings() && !busyEditing() && !touchDrag) render(); }
function syncStatus(s){ if(!SY||SY.status===s) return; SY.status=s; syncPaint(); }
// Called by save(): the change goes up a moment after the last one
/* v0.37.2: a save that leaves nothing to send (a view setting, the filter, a change undone) runs no pass, once the last one went well: what
   other devices change arrives by realtime and on every return to the app. force: a pass was asked for while another ran (SY.again) */
function syncChanged(force){ if(!SY||!SY.user||SY.quiet||SY.switching) return; clearTimeout(SY.timer); SY.timer=setTimeout(()=>{
    if(!force&&SY.status==='ok'&&!SY.running&&!SY.again){ let n=-1; try{ n=syncCollect(true).count; }catch(e){} if(n===0){ syncPaint(); return; } }
    syncRun('cambio'); }, SYNC_DEBOUNCE); }
function syncRetry(){ clearTimeout(SY.timer); const ms=Math.min(300e3, 2000*Math.pow(2, SY.retry++)); SY.timer=setTimeout(()=>syncRun('reintento'), ms); }
// One run: pull, merge, push. Resolves true when it reached the server. Runs one at a time (and one per device with Web Locks)
function syncRun(reason){
  if(!SY||!SY.user||!SY.remote||SY.switching) return Promise.resolve(false); // switching: the device is being emptied for another account
  if(SY.running){ SY.again=true; return SY.runP; }
  if(CR.busy){ SY.again=true; return Promise.resolve(false); } // decision 63a: activating encryption or encrypting the server copy; a run follows
  clearTimeout(SY.timer);
  if(!SY.ready){ SY.authRetried=false; syncInit(); return Promise.resolve(false); }
  if(!navigator.onLine){ SY.authRetried=false; SY.status='offline'; syncPaint(); return Promise.resolve(false); }
  SY.running=true; SY.again=false; syncStatus('syncing');
  const body=async()=>{ const t0=Date.now(); const user=SY.user;
    // v0.37.1: a valid token first (an expired one after the device slept is refreshed); without an answer the pass waits, never runs as anon
    if(SY.remote.ensureSession){ const ss=await SY.remote.ensureSession();
      if(ss==='failed'){ const e=new Error('La sesión no se pudo renovar todavía'); e.authWait=true; throw e; }
      if(ss==='none') return 'nosession'; // signed out elsewhere before the event came: nothing goes as anon, the session ends here
      if(ss==='refreshed') log('info','Sesión renovada antes de sincronizar'); }
    // Decision 63b: an account without access syncs nothing (js/team.js); the server would refuse it anyway
    const tg=await teamGate(user); if(tg==='denied') return 'denied';
    // This device's data belong to another account (it synced with it before): nothing of them goes up to this one, and nothing of this one
    // comes down into them. The person chooses: start this device again for this account, or sign out (syncOtherAsk)
    if(syncOtherOwner()) return 'other';
    // Decision 63a: an account with encryption on and no key on this device neither pulls nor pushes (js/e2e.js)
    const cg=await cryptoGate(user); if(cg==='locked') return 'locked';
    if(cg==='off'&&tg==='member') return 'needkey'; // decision 71.1: a member creates the encryption password before anything syncs
    let st=syncState(); const first=st.owner!==user.id;
    if(first && st.firstFor!==user.id){ // decision 5: a local copy before anything comes in; the account's known state starts empty
      try{ flushEdits(); await BK.put(todayStr()); await refreshBackups(); log('info','Copia local antes de la primera sincronización', {tasks:DB.tasks.length, projects:DB.projects.length}); }
      catch(e){ log('warn','Copia local antes de sincronizar no disponible: '+(e&&e.message||e)); }
      st=syncState(); st.firstFor=user.id; st.known={}; st.cursor={}; st.del={}; syncWrite(st); st=syncState(); }
    // A device that pulled rows with an older version kept only the columns it knew (focus, repeat, deadline...) and its cursor moved past
    // them: when this version syncs more columns of a table than the last run did, that table is pulled whole once, so the new columns arrive
    const fsig=syncFieldsSig(); if(!first){ const old=st.fields||{}, again=Object.keys(fsig).filter(t=>old[t]!==fsig[t]&&st.cursor[t]);
      if(again.length){ again.forEach(t=>{ delete st.cursor[t]; }); syncWrite(st); st=syncState(); log('info','Sincronización completa por campos nuevos', {tablas:again}); } }
    const pulled=await syncPull(first?null:st.cursor);
    if(!SY.user || SY.user.id!==user.id) return false; // signed out meanwhile
    const pool=first?(pulled.spaces||[]).filter(r=>!r.deleted).map(r=>crUnread('spaces', syncFromRow('spaces', r), null)):null;
    const a=syncApply(pulled, {cursor:true, pool});
    await inboxPickup(); // Siri: the inbox rows become tasks, which this pass pushes (js/inbox.js)
    const cleanAt=new Date().toISOString(); // what changes after this moment is not in this upload (syncOtherPending)
    const p=await syncPush(syncCollect(false));
    await cryptoAfterPush(); // decision 63a: the Siri phrases taken leave the server once their tasks are up encrypted
    st=syncState(); st.fields=fsig; if(first){ st.owner=user.id; log('info','Primera conexión completada', {spaces:DB.spaces.length, projects:DB.projects.length, tasks:DB.tasks.length, remaps:a.remaps.length}); }
    st.lastSync=new Date().toISOString(); st.missing=SY.remote.missing?[...SY.remote.missing]:[]; // the tables this database lacks, for the unsent count of another account's sign-in (syncOtherPending)
    st.cleanAt=cleanAt; try{ const left=syncCollect(true); st.dirty=Object.keys(left.up).flatMap(t=>left.up[t].map(x=>t+':'+x.row.id)).slice(0, 2000); }catch(e){ st.dirty=[]; } // and what stayed different after it (a local copy kept, an edit during the pass)
    syncWrite(st); SY.lastSync=st.lastSync; SY.retry=0;
    log('info','Sincronización ('+reason+')', {recibidas:a.added+a.updated, eliminadas:a.removed, conflictos:a.conflicts.length, enviadas:p.pushed, borradas:p.deleted, mantenidas:p.kept, ms:Date.now()-t0});
    return true; };
  const locked=()=>(navigator.locks&&navigator.locks.request) ? navigator.locks.request('tareas-sync', body) : body();
  SY.runP=locked().then(ok=>{ SY.running=false; SY.authRetried=false; // whatever the result, the next refusal may be retried once again
    if(ok==='nosession'){ SY.status='idle'; syncSetUser(null, 'sin sesión'); return false; }
    if(ok==='locked'){ SY.status='locked'; SY.error=''; syncPaint(); cryptoAskUnlock(); return false; }
    if(ok==='other'){ SY.status='other'; SY.error=''; syncPaint(); syncOtherAsk(); return false; }
    if(ok==='denied'){ SY.status='denied'; SY.error=''; syncPaint(); teamDeniedPaint(); return false; } // decision 63b
    if(ok==='needkey'){ SY.status='needkey'; SY.error=''; syncPaint(); teamAskKey(); return false; } // decision 71.1
    if(ok){ SY.status='ok'; SY.error=''; pushFlush(); attFlushSoon(0); syncResubscribe(); cryptoResume(); teamAfter(); sweepAfterSync(); } syncPaint(); if(SY.again) syncChanged(true); return !!ok; }, e=>{
    SY.running=false;
    // v0.37.1: an expired or missing token (a 401, «JWT expired», «permission denied for function», or a refusal of the row rules while the
    // token is not fresh) is no lost access: the session is refreshed and the pass repeated once, quietly. A second failure goes on as usual
    if(SY.remote.ensureSession&&!SY.authRetried&&syncAuthCandidate(e)) return syncAuthLike(e).then(auth=>{ if(!auth) return syncFail(e, reason);
      SY.authRetried=true; log('info','Sincronización: la sesión había caducado; se renueva y se repite');
      return SY.remote.ensureSession(true).catch(()=>'failed').then(()=>syncRun(reason)); });
    return syncFail(e, reason); });
  return SY.runP; }
// What a failed pass does (cryptoFailed and teamRefused first; then offline or error, retried)
function syncFail(e, reason){ SY.authRetried=false;
  // auth-js keeps a failed refresh for 60 s: the next try comes after that, not after the usual 2, 4, 8 s
  if(e&&e.authWait){ SY.status='offline'; SY.error=''; if(Date.now()-(SY.authWaitAt||0)>60e3){ SY.authWaitAt=Date.now(); log('info','Sincronización en espera: la sesión no se pudo renovar todavía'); }
    clearTimeout(SY.timer); const ms=Math.max(60e3, Math.min(300e3, 2000*Math.pow(2, SY.retry++))); SY.timer=setTimeout(()=>syncRun('reintento'), ms); syncPaint(); return false; }
  if(cryptoFailed(e)){ syncRetry(); syncPaint(); return false; } // decision 63a: encrypted rows and no key, or plain text refused by the server
  if(teamRefused(e)){ syncRetry(); syncPaint(); return false; } // decision 63b: refused by the team's rules (access removed): the next pass reads the account again
  const off=syncOffline(e); SY.status=off?'offline':'error'; SY.error=String(e&&(e.message||e.code)||e);
  log(off?'warn':'error', 'Sincronización falló ('+reason+'): '+SY.error); syncRetry(); syncPaint(); return false; }
const SESSION_MARGIN=4*60e3; // a token that expires within 4 minutes counts as expired
const syncErrText = e => String(e&&(e.message||e.code)||e)+' '+String(e&&e.code||'')+' '+String(e&&e.status||'');
// An answer that is about the token itself, or a refusal of the row rules (which a request made as anon also gets)
const SYNC_AUTH=/\b401\b|PGRST30[123]|JWT|jwt expired|token.*expired|permission denied for function/i;
const syncAuthCandidate = e => SYNC_AUTH.test(syncErrText(e)) || /row-level security|42501/i.test(syncErrText(e));
async function syncAuthLike(e){ if(SYNC_AUTH.test(syncErrText(e))) return true;
  try{ return (await SY.remote.sessionState())!=='fresh'; }catch(err){ return false; } }
// The realtime channel leaves out a table the database lacks (attachments before 0003): once a run finds it missing, the channel is made again
const syncMissingKey = () => SY&&SY.remote&&SY.remote.missing?[...SY.remote.missing].join():'';
function syncResubscribe(){ if(SY.unsub&&SY.subKey!==syncMissingKey()){ SY.unsub(); SY.unsub=null; syncSubscribe(); } }
// The channel made again (a heal after a refused token): the old one is left, the new one has a topic of its own (syncTopic)
function syncRenewChannel(){ if(!SY.unsub) return; SY.unsub(); SY.unsub=null; syncSubscribe(); }
// A realtime topic per subscription: leaving a channel ends later, and a channel asked for with the same topic meanwhile is the one leaving
let SYNC_TOPIC_N=0;
function syncTopic(uid){ return 'tareas-'+uid+'-'+(++SYNC_TOPIC_N); }
/* v0.37.1: realtime trouble. A socket closed while the app was away or the network changed (1000, 1001, 1005, 1006, a heartbeat timeout,
   a closed channel, and since v0.37.2 the «transport failure» iOS gives for a socket it dropped in the background) is normal: said as info, at most once a minute. Three failures in a row, or anything else, as a warning (again after 10
   minutes at most). A token that has expired: the session is refreshed and the channel made again with the new one */
function syncRtTrouble(st, err){ const m=st+(err?' '+(err.message||err):''); SY.rtFails=(SY.rtFails||0)+1;
  const token=/JWT|token.*expired/i.test(m), normal=token||document.visibilityState==='hidden'||/\b(1000|1001|1005|1006)\b|heartbeat|timeout|TIMED_OUT|closed|No channels|transport failure/i.test(m);
  const away=document.visibilityState==='hidden'||Date.now()-(SY.shownAt||0)<15e3; // v0.44.0: the socket iOS dropped in the background; the «vuelta» pass already says the app came back
  if(!normal||SY.rtFails>=3){ if(Date.now()-(SY.rtWarnAt||0)>600e3){ SY.rtWarnAt=Date.now(); log('warn','Tiempo real: '+m+(SY.rtFails>=3?' ('+SY.rtFails+' fallos seguidos)':'')); } }
  else if(!away&&Date.now()-(SY.rtInfoAt||0)>60e3){ SY.rtInfoAt=Date.now(); log('info','Tiempo real: '+m); }
  if(token) syncRtHeal(); }
// At most once every 5 minutes: realtime retries every few seconds, and a refusal that keeps coming must not become a refresh every few seconds
function syncRtHeal(){ if(SY.rtHealing||!SY.user||!SY.remote.ensureSession||Date.now()-(SY.rtHealAt||0)<300e3) return; SY.rtHealing=true; SY.rtHealAt=Date.now();
  SY.remote.ensureSession(true).then(s=>{ if(s==='refreshed'||s==='ok'){ syncRenewChannel(); log('info','Tiempo real: sesión renovada, canal de nuevo'); } }).catch(()=>{}).finally(()=>{ SY.rtHealing=false; }); }
function syncSubscribe(){ if(SY.unsub||!SY.user||!SY.remote.subscribe) return; SY.subKey=syncMissingKey();
  let was=false; SY.unsub=SY.remote.subscribe(SY.user.id, (table,row)=>{ if(table==='team_notices'){ teamRecvSoon(); return; } if(table==='inbox'){ clearTimeout(SY.ibT); SY.ibT=setTimeout(()=>syncRun('Siri'), 300); return; } SY.rt.push([table,row]); clearTimeout(SY.rtT); SY.rtT=setTimeout(syncRealtime, 250); }, (st, err)=>{
    if(st==='SUBSCRIBED'){ SY.rtFails=0; if(was) syncRun('tiempo real'); was=true; } // back after a cut: catch up with what came meanwhile
    else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT') syncRtTrouble(st, err); }); }
// Changes from another device, a few at a time, through the same merge
function syncRealtime(){ const ev=SY.rt.splice(0); if(!ev.length||!SY.user) return;
  if(cryptoLocked()) return; // decision 63a: nothing from the server is merged without the key; the run after unlocking pulls it
  if(syncState().owner!==SY.user.id){ SY.again=true; return; } // the first connection is still matching the spaces: a run afterwards picks these up
  const pulled={}; ev.forEach(([t,row])=>{ (pulled[t]=pulled[t]||[]).push(row); });
  try{ const a=syncApply(pulled, {}); const n=a.added+a.updated+a.removed; if(n) log('info','Cambios recibidos en tiempo real', {recibidas:a.added+a.updated, eliminadas:a.removed, conflictos:a.conflicts.length}); if(n||a.conflicts.length||a.folded) syncChanged(); }
  catch(e){ log('error','Tiempo real: '+(e&&e.message||e)); } }
function syncSetUser(user, why){
  const st=syncState();
  SY.otherAsked=false; // the question about another account's data is asked again for each sign-in
  if(user){ const changed=!SY.user||SY.user.id!==user.id; SY.user={id:user.id, email:user.email||''}; st.user=SY.user; st.lost=null; syncWrite(st); SY.lostShown=false;
    if(changed) log('info','Sesión iniciada', SY.user.email);
    syncSubscribe(); if(changed || why==='inicio') syncRun(why==='inicio'?'inicio':'sesión'); }
  else if(SY.user){ const asked=SY.signingOut||why==='user'||cryptoSignOutRecent(); SY.user=null; st.user=null; teamReset(null); teamDeniedPaint(); // cryptoSignOutRecent: «Cerrar sesión» in another window
    // A session that ends without «Cerrar sesión» (revoked or expired elsewhere, such as a global sign-out from another app of the project):
    // said in the log, in a notice and in Ajustes until the next sign-in. The encryption key stays; the next sign-in checks it against the account
    if(asked){ log('info','Sesión cerrada'); CR.key=null; CR.kid=null; CR.owner=null; } else { st.lost=new Date().toISOString(); CR.force=true; log('warn','La sesión se ha cerrado sin pedirlo: se deja de sincronizar', why); }
    syncWrite(st); if(SY.unsub){ SY.unsub(); SY.unsub=null; } clearTimeout(SY.timer); SY.status='idle'; if(!asked) syncLostNotice(); }
  syncPaint(); }
// The notice of a session ended without asking: once per app session (Ajustes keeps saying it until the next sign-in)
function syncLostNotice(){ if(!SY||SY.user||SY.lostShown||!syncState().lost) return; SY.lostShown=true; toast('Se ha cerrado la sesión. Inicia sesión para sincronizar'); }
// Loads the client and reads the session. Offline at start a known session is kept: it is checked when the connection returns
function syncInit(){ if(!SY||!SY.remote||SY.initP) return; SY.initP=SY.remote.init().then(user=>{ SY.ready=true;
    if(!SY.authBound){ SY.authBound=true; SY.remote.onAuth((u, ev)=>syncSetUser(u, ev)); }
    if(user) syncSetUser(user, 'inicio'); else if(SY.user && !navigator.onLine) syncStatus('offline'); else { syncSetUser(null, 'inicio'); syncLostNotice(); } }, e=>{
    log('warn','Sincronización no disponible: '+(e&&e.message||e)); SY.status=syncOffline(e)?'offline':'error'; syncPaint(); })
  .finally(()=>{ SY.initP=null; }); }
// The project URL as stored in the repository secret, written in any usual form: the full URL, without https://, with a path
// such as /auth/v1/callback or /rest/v1, in quotes, or only the project ref. Returns the origin or null.
function normSupabaseUrl(v){ let u=String(v||'').trim().replace(/^["']|["']$/g,'').trim(); if(!u) return null;
  if(!/^https?:\/\//i.test(u)) u=/^[a-z0-9]{15,30}$/i.test(u)?'https://'+u+'.supabase.co':'https://'+u;
  try{ const x=new URL(u); return /\./.test(x.hostname)?x.origin:null; }catch(e){ return null; } }
function syncBoot(){
  const cfg=window.TAREAS_CONFIG, fake=window.__tareasRemote; // __tareasRemote: a test's stand-in for the server
  const url=cfg&&normSupabaseUrl(cfg.url), key=cfg&&cfg.anonKey&&String(cfg.anonKey).trim().replace(/^["']|["']$/g,'');
  if(cfg&&cfg.url&&!url) log('warn','La dirección de Supabase guardada no es válida', {length:String(cfg.url).length});
  const raw=fake||(url&&key?supabaseRemote({url, anonKey:key}):null); if(!raw) return; // no config: local only, as before
  const remote=window.__noCrypto?raw:cryptoRemote(raw); // decision 63a: every adapter goes through the encryption layer (__noCrypto: a test's device on an older version)
  const st=syncState();
  SY={remote, user:st.user||null, status:'idle', error:'', ready:false, running:false, again:false, runP:null, timer:0, retry:0, pending:0, unsub:null, rt:[], rtT:0, quiet:false, lastSync:st.lastSync||null, initP:null, authBound:false};
  window.addEventListener('online', ()=>{ SY.retry=0; UQ.retry=0; if(!SY.ready) syncInit(); else syncRun('conexión'); }); // the run uploads the attachments waiting (attFlush) once it reaches the server
  window.addEventListener('offline', ()=>syncStatus('offline'));
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState!=='visible') return; SY.shownAt=Date.now(); if(SY.user) syncRun('vuelta'); });
  setInterval(()=>{ if(onSettings() && SY.user && !busyEditing()) render(); }, 6e4); // "hace 3 min" stays true
  cryptoBoot(); teamBoot(); syncInit(); if(onSettings()) render(); }
async function syncSignIn(){ if(!SY) return; if(!navigator.onLine){ toast('Sin conexión'); return; }
  try{ if(!SY.ready){ syncInit(); await SY.initP; } flushHeld(true); flushEdits(); log('info','Inicio de sesión con Google'); await SY.remote.signIn(); }
  catch(e){ log('error','Inicio de sesión falló: '+(e&&e.message||e)); toast('No se pudo iniciar sesión'); } }
function syncSignOutSheet(){ const dev=UI.wide?'este dispositivo':'este iPhone';
  confirmSheet('Cerrar sesión', 'Los datos se quedan en '+dev+' y dejan de sincronizarse.', syncSignOut); }
// signingOut: the SIGNED_OUT event this causes is the user's own, not a session lost. Only this sign-out forgets the encryption key (decision 63a).
// Also the only button of an account without access (decision 63b)
async function syncSignOut(){ if(!SY||!SY.user) return; SY.signingOut=true; try{ localStorage.setItem(CR_OUT, String(Date.now())); }catch(e){}
  try{ await pushSignOut(); try{ await SY.remote.signOut(); }catch(e){ log('warn','Cerrar sesión: '+(e&&e.message||e)); } syncSetUser(null, 'user'); await cryptoSignedOut(); }
  finally{ SY.signingOut=false; } toast('Sesión cerrada'); }

/* ---------- Another account's data on this device ----------
   A device that synced with account A keeps A's data after A signs out (or its session ends). Signing in there with account B never merges
   them (decision 5's merge is only for a device that never synced with an account): A's rows would go up into B, and their ids, which are
   global, would be refused anyway. Instead, «Continuar»: a local backup (marked as A's, so it never restores into B), then this device is
   emptied (data, files, the team's copy, the encryption state and keys of A) and the app starts again, and B's data come down. Or «Cerrar
   sesión». The same happens when A signs in again after B */
// The account this device's data belong to: the one it synced with, or the one whose first pass began here and never ended (its pulled rows
// are already merged in). Null: a device that never synced, whose data go into the first account that signs in (decision 5)
const syncPrevOwner = () => { const st=syncState(); return st.owner||st.firstFor||null; };
const syncOtherOwner = () => { if(!SY||!SY.user) return false; const o=syncPrevOwner(); return !!o&&o!==SY.user.id; };
// A promise that gives up: IndexedDB can hang (Safari); null then means «unknown»
const syncWithin = (p, ms) => Promise.race([p, new Promise(r=>setTimeout(()=>r(null), ms))]);
/* What of the old account this device has not sent: rows the server never saw, rows changed (modified) after its last pass, deletions not sent,
   and the photos or recordings of its live tasks whose file is waiting here. Not counted: what rollOver changes without touching modified,
   demo data, attachments of tasks that are gone, files of attachments that are gone, and tables its database lacks (st.missing, kept by its
   last pass). Returns the number, or -1 when the files cannot be read (unknown: treated as unsent) */
// A row that differs from what the server holds counts when it changed after the last clean moment of a pass (cleanAt, with 5 s of margin),
// when it was still different at the end of that pass (st.dirty), or always when the clock is now before that moment (moved back)
async function syncOtherPending(){ const st=syncState(), clean=syncTime(st.cleanAt||st.lastSync), since=clean-5000, missing=new Set(st.missing||[]), dirty=new Set(st.dirty||[]), firstOnly=!st.owner||Date.now()<clean; let n=0;
  SYNC_TABLES.forEach(({list, table})=>{ if(missing.has(table)) return; const known=(st.known||{})[table]||{}, here=new Set();
    syncRecs(list, table, DB).forEach(rec=>{ if(!rec||rec.id==null) return; here.add(rec.id); if(syncSkip(table, rec)) return; const k=known[rec.id];
      if(k===undefined||k==='x'){ n++; return; } // never seen by the server, or back after its deletion went up
      if(firstOnly||dirty.has(table+':'+rec.id)||syncTime(rec.modified)>since){ if(syncSig(syncToRow(table, rec))!==k) n++; } });
    Object.keys(known).forEach(id=>{ if(known[id]!=='x'&&!here.has(id)&&!syncDemoId(id)) n++; }); }); // deleted here, not sent
  const waiting=new Set(DB.attachments.filter(a=>a&&!a.path&&!syncDemoId(a.id)&&!syncDemoId(a.taskId)&&inkHost(a.taskId)).map(a=>a.id));
  if(waiting.size){ const metas=await syncWithin(FS.allMeta().catch(()=>null), 3000); if(!metas) return -1;
    metas.forEach(m=>{ if(m&&m.pending&&waiting.has(m.id)) n++; }); }
  return n; }
// Nothing of the person's own: the device can start again without asking (when in doubt, it asks)
const syncLocalEmpty = () => !DB.tasks.length&&!DB.projects.length&&!DB.projectNotes.length&&!DB.contacts.length&&!DB.attachments.length&&!DB.voiceNotes.length&&!DB.subtasks.length
  && DB.spaces.length<=2 && DB.spaces.every(sp=>['trabajo','personal'].includes(norm(sp.name||'').trim()));
/* The question. Something unsent (N, or unknown): «Cerrar sesión» (the old account sends it first; the default, Intro on the desktop) or, behind
   a confirmation, «Vaciar de todos modos» (what was unsent stays only in this device's copy). Nothing unsent: «Continuar» or «Cerrar
   sesión»; on the desktop Intro is «Cerrar sesión», Continuar takes a click */
async function syncOtherAsk(force){ if(!syncOtherOwner()||SY.switching||SY.otherBusy) return; SY.otherBusy=true; let n=-1;
  try{ n=await syncOtherPending(); }catch(e){ n=-1; } finally{ SY.otherBusy=false; } if(!syncOtherOwner()||SY.switching) return;
  if(!n&&syncLocalEmpty()){ syncSwitchAccount(); return; }
  if(SY.otherAsked&&!force) return; if(!force&&(sheet.classList.contains('on')||asheet.classList.contains('on')||menuOpen()||touchDrag)){ clearTimeout(SY.otherT); SY.otherT=setTimeout(()=>syncOtherAsk(), 1500); return; }
  SY.otherAsked=true; const dev=UI.wide?'este dispositivo':'este iPhone';
  if(n){ const title='Este dispositivo tiene cambios sin enviar de otra cuenta'+(n>0?' ('+n+')':''), text='Entra con esa cuenta para enviarlos antes de usar aquí otra.';
    log('info','Cambios sin enviar de otra cuenta: no se puede usar aquí esta cuenta', {n});
    if(UI.wide){ macAlert({title, text, ok:'Cerrar sesión', red:false, fn:syncSignOut, more:[{label:'Vaciar de todos modos', red:true, fn:()=>setTimeout(()=>syncEmptyAnyway(n), 50)}]}); return; }
    actionSheet(title+'. '+text, [{label:'Cerrar sesión', fn:syncSignOut}, {label:'Vaciar de todos modos', red:true, fn:()=>setTimeout(()=>syncEmptyAnyway(n), 50)}]); return; }
  const title='Este dispositivo tiene datos de otra cuenta';
  const text='Ya están todos en esa cuenta. Para usar '+(SY.user.email||'esta cuenta')+' aquí, se guarda una copia local de lo que hay en '+dev+' y se vacía; después llegan los datos de esta cuenta.';
  log('info','Datos de otra cuenta en este dispositivo: no se sincroniza');
  if(UI.wide){ macAlert({title, text, ok:'Cerrar sesión', red:false, fn:syncSignOut, more:[{label:'Continuar', fn:()=>syncSwitchAccount()}]}); return; }
  actionSheet(title+'. '+text, [{label:'Continuar', fn:()=>syncSwitchAccount()}, {label:'Cerrar sesión', red:true, fn:syncSignOut}]); }
// «Vaciar de todos modos»: confirmed apart; Intro and the first button stay on the safe side
function syncEmptyAnyway(n){ if(!syncOtherOwner()||SY.switching) return;
  const text='Los cambios sin enviar de la otra cuenta'+(n>0?' ('+n+')':'')+' solo quedarán en una copia de este dispositivo. Las fotos y audios sin subir se perderán.';
  if(UI.wide){ macAlert({title:'Vaciar este dispositivo', text, ok:'Cerrar sesión', red:false, fn:syncSignOut, more:[{label:'Vaciar', red:true, fn:()=>syncSwitchAccount(true)}]}); return; }
  actionSheet(text, [{label:'Vaciar', red:true, fn:()=>syncSwitchAccount(true)}]); }
/* «Continuar» (and «Vaciar de todos modos», force). From the start nothing syncs or saves here (SY.switching) or in another window (the
   marker SWITCH_KEY, which save() checks and which makes the other windows start again), and a screen covers the app; pending typing and
   marked rows are written first and, without force, the unsent check is made again. Then the backup (its own key, never over another copy),
   the sync state for the new account (written first: if that fails nothing is touched; if the data cannot be blanked after it, the old
   account's state comes back), the blank data in memory and on the device, the old account's files, team copy, encryption state and keys,
   push subscription and log gone, and a reload, which checks the data are still blank (syncSwitchBoot) */
const SWITCH_KEY='tareas-switching', SWITCHED_KEY='tareas-switched'; // SWITCHED_KEY (sessionStorage): this tab emptied the device; its restart says so in its own log
async function syncSwitchAccount(force){ if(!syncOtherOwner()||SY.switching) return; const user=SY.user, prev=syncPrevOwner();
  clearTimeout(SY.timer); try{ flushHeld(true); flushEdits(); }catch(e){}
  if(!force){ const n=await syncOtherPending().catch(()=>-1); if(n){ SY.otherAsked=false; syncOtherAsk(true); return; } } // something arrived meanwhile: the old account sends it first
  if(SY.switching||!syncOtherOwner()) return; SY.switching=true; clearTimeout(SY.timer); syncCover(true);
  const fail=msg=>{ try{ localStorage.removeItem(SWITCH_KEY); }catch(e){} SY.switching=false; syncCover(false); toast(msg); };
  try{ await BK.tagOwnerless(prev); }catch(e){ log('warn','Copias locales sin marcar: '+(e&&e.message||e)); }
  if(!syncLocalEmpty()){ try{ await BK.put(todayStr(), prev, true); await refreshBackups(); }catch(e){ log('error','Copia local antes de cambiar de cuenta no disponible: '+(e&&e.message||e)); fail('No se pudo guardar la copia local. No se ha cambiado nada'); return; } }
  try{ localStorage.setItem(SWITCH_KEY, JSON.stringify({to:user.id, at:new Date().toISOString()})); }catch(e){ fail('No se pudo cambiar de cuenta. No se ha cambiado nada'); return; }
  LOG=[]; try{ localStorage.removeItem(LOGKEY); }catch(e){} // the old account's log (with its email) goes, after the marker: no window writes it back
  const prevSync=localStorage.getItem(SYNC_KEY);
  // the account's sync state starts empty, as a first connection that has nothing to merge (and needs no backup: the device will be empty)
  if(!syncWrite({user:{id:user.id, email:user.email||''}, firstFor:user.id, known:{}, cursor:{}, del:{}})){ fail('No se pudo cambiar de cuenta. No se ha cambiado nada'); return; }
  const keep={}, s=DB.settings||{}; ['theme','eink','tipsSeen','colWidths','paneWidth','hap','weekMode','weekTray','calMode','pitFold'].forEach(k=>{ if(k in s) keep[k]=s[k]; });
  const fresh=blank(); Object.assign(fresh.settings, keep);
  try{ localStorage.setItem(KEY, JSON.stringify(fresh)); }
  catch(e){ // the data stay the old account's: so does its sync state (or one that only knows the owner: its next pass then only sends)
    let back=false; try{ localStorage.setItem(SYNC_KEY, prevSync||'{}'); back=true; }catch(x){} if(!back) try{ localStorage.setItem(SYNC_KEY, JSON.stringify({owner:prev, firstFor:prev})); }catch(x){}
    fail('No se pudo cambiar de cuenta. No se ha cambiado nada'); log('error','No se pudo vaciar el dispositivo: '+(e&&e.message||e)); return; } // logged once the marker is gone, so it is kept
  DB=fresh; // nothing of the old account stays in memory either
  [TEAM_KEY, CR_FLAG, CR_FILES, 'tareas-inbox'].forEach(k=>{ try{ localStorage.removeItem(k); }catch(e){} });
  try{ localStorage.setItem(BK_SKIP, todayStr()); }catch(e){} // no daily copy of the empty device today: the account's data are on the server
  let dropped=null; try{ dropped=pushDrop(); localStorage.removeItem(PUSH_KEY); }catch(e){} // the old account's notifications stop reaching this device
  await syncWithin(Promise.resolve(dropped).catch(()=>{}), 3000);
  await syncWithin(FS.tx(['files','thumbs','meta'], 'readwrite', (f,t,m)=>{ f.clear(); t.clear(); m.clear(); }).catch(()=>{}), 5000);
  await syncWithin(Promise.all([cryptoKeyForget().catch(()=>{}), cryptoKdbDo('readwrite', st=>st.delete('ecdh')).catch(()=>{}), shKeysForget().catch(()=>{})]), 5000);
  try{ sessionStorage.setItem(SWITCHED_KEY, '1'); }catch(e){}
  location.reload(); }
// The screen over the app while the device is emptied
function syncCover(on){ let el=document.getElementById('switching'); app.inert=!!on||teamDenied();
  if(!on){ if(el) el.remove(); return; } if(el) return; el=document.createElement('div'); el.id='switching'; el.className='noaccess'; el.setAttribute('role','alert');
  el.innerHTML='<div class="na-box"><h1>Vaciando este dispositivo</h1><p>Un momento.</p></div>'; document.body.appendChild(el); if(sheet.classList.contains('on')) closeSheet(); }
// At start: a switch was under way. Its sync state already for the new account: the data must be blank (a window that wrote the old data back
// meanwhile is undone). Otherwise it never got that far: the marker stays while it is fresh (another window may be switching now), and goes once older than a minute
function syncSwitchBoot(){ let m=null, done=false; try{ m=JSON.parse(localStorage.getItem(SWITCH_KEY)||'null'); done=!!sessionStorage.getItem(SWITCHED_KEY); sessionStorage.removeItem(SWITCHED_KEY); }catch(e){}
  if(!m){ if(done) log('info','Dispositivo vaciado para otra cuenta'); return; }
  LOG=[]; try{ localStorage.removeItem(LOGKEY); }catch(e){} // whatever this window read of the log is the old account's
  const st=syncState(); let msg=null; // logged once the marker is gone (no window writes the log while it is there)
  if(st.firstFor===m.to&&!st.owner){ // it got as far as the new account's sync state: finish what an interruption may have left of the old one
    FS.tx(['files','thumbs','meta'], 'readwrite', (f,t,x)=>{ f.clear(); t.clear(); x.clear(); }).catch(()=>{}); cryptoKeyForget().catch(()=>{}); cryptoKdbDo('readwrite', s=>s.delete('ecdh')).catch(()=>{}); shKeysForget().catch(()=>{});
    if(!syncLocalEmpty()){ const s=DB.settings||{}, fresh=blank(); ['theme','tipsSeen'].forEach(k=>{ if(k in s) fresh.settings[k]=s[k]; });
      try{ localStorage.setItem(KEY, JSON.stringify(fresh)); DB=fresh; syncWrite({user:st.user||null, firstFor:m.to, known:{}, cursor:{}, del:{}, missing:st.missing||[]}); // and nothing the new account already had here is taken for deleted
        msg=['warn','Datos de otra cuenta escritos durante el cambio: se vacía de nuevo']; }catch(e){} }
    else if(done) msg=['info','Dispositivo vaciado para otra cuenta']; }
  else if(Date.now()-(Date.parse(m.at)||0)<60e3) return; // still under way in another window (this one restarted on its marker): it ends it
  try{ localStorage.removeItem(SWITCH_KEY); }catch(e){} if(msg) log(msg[0], msg[1]); else if(done) log('info','Dispositivo vaciado para otra cuenta'); }
// Another window started emptying the device: this one starts again too, so it never writes the old account's data back
window.addEventListener('storage', e=>{ if(e.key===SWITCH_KEY&&e.newValue) location.reload(); });

/* ---------- Ajustes, Cuenta ---------- */
function syncAgo(iso){ const t=syncTime(iso); if(!t) return ''; const m=Math.floor((Date.now()-t)/6e4);
  if(m<1) return 'hace un momento'; if(m<60) return 'hace '+m+' min';
  const d=localDay(iso); if(d===todayStr()) return 'hoy a las '+fmtTime(iso); if(d===addDays(todayStr(),-1)) return 'ayer a las '+fmtTime(iso);
  const x=new Date(iso); return 'el '+x.getDate()+' '+MESES[x.getMonth()]+' a las '+fmtTime(iso); }
function syncLine(){ if(!SY||!SY.user) return '';
  if(SY.status==='locked') return 'Falta la contraseña de cifrado'; // decision 63a
  if(SY.status==='denied') return 'Esta cuenta no tiene acceso'; // decision 63b
  if(SY.status==='other') return 'Este dispositivo tiene datos de otra cuenta';
  if(SY.status==='needkey') return 'Falta crear la contraseña de cifrado'; // decision 71.1
  if(SY.status==='error'&&CRYPTO_REFUSED.test(SY.error)) return 'Actualiza la app: el cifrado está activado';
  if(SY.status==='offline') return 'Sin conexión. Se sincronizará al volver';
  if(SY.status==='syncing') return 'Sincronizando';
  if(SY.status==='error') return 'No se pudo sincronizar. Se volverá a intentar';
  return SY.lastSync?'Sincronizado '+syncAgo(SY.lastSync):'Pendiente de la primera sincronización'; }
function syncAccountHTML(dev){
  if(!SY) return '<div class="group-title">Cuenta</div><div class="group"><div class="cell"><span class="lbl">Sincronización</span><span class="val">Solo en '+dev+'</span></div></div>'+
    '<div class="footnote">Sincronización no disponible en esta versión.</div>';
  if(!SY.user) return '<div class="group-title">Cuenta</div><div class="group sync-acc">'+(syncState().lost?'<div class="cell"><span class="lbl sync-line warn">Se ha cerrado la sesión. Inicia sesión para sincronizar</span></div>':'')+'<button class="cell link" data-act="signIn"><span class="lbl">Iniciar sesión con Google</span></button></div>'+
    '<div class="footnote">'+(SY.status==='offline'?'Sin conexión. ':'')+'Al iniciar sesión, tus tareas se guardan en tu cuenta y llegan a tus otros dispositivos. Lo que ya hay en '+dev+' se conserva.</div>';
  const n=SY.pending||0, line=syncLine();
  return '<div class="group-title">Cuenta</div><div class="group sync-acc"><div class="cell"><span class="lbl">Cuenta</span><span class="val">'+esc(SY.user.email||'Google')+'</span></div>'+
    '<div class="cell"><span class="lbl sync-line'+(SY.status==='error'||SY.status==='offline'||SY.status==='locked'||SY.status==='denied'||SY.status==='needkey'||SY.status==='other'?' warn':'')+'">'+esc(line)+'</span></div>'+
    (SY.status==='other'?'<button class="cell link" data-act="syncSwitch"><span class="lbl">Usar este dispositivo con esta cuenta</span></button>':'')+
    '<div class="cell"><span class="lbl">Cambios pendientes</span><span class="val">'+(n?n:'Ninguno')+'</span></div>'+
    '<button class="cell link" data-act="syncNow"'+(SY.status==='syncing'?' disabled':'')+'><span class="lbl">Sincronizar ahora</span></button>'+
    '<button class="cell" data-act="signOut"><span class="lbl" style="color:var(--red)">Cerrar sesión</span></button></div>'+
    '<div class="footnote">Al cerrar sesión, los datos se quedan en '+dev+' y dejan de sincronizarse.</div>'; }
