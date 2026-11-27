require('./lib/out.js'); // outputs (screenshots, downloads) go to tests/out
// Decision 88: shared tasks between members of the team (0016_shared.sql, js/share.js). Port 8837. Screenshots in tests/out/SH.
//  1. SQL (PGlite): runs twice and creates and removes nothing; the texts sealed with the task key; only the owner adds people, members of
//     the team, with sealed keys; who reads what; any participant edits and completes, an older copy is ignored, only the owner deletes;
//     events (completed, postponed with a newer modified; never the start of a day); the person leaves, the owner removes and adds again
//     (the task touched, told again); each person's own part; all.sql twice and check.sql OK.
//  2. The app against the team's fake server: Enric (admin, desktop) shares a task with steps with Víctor (member, iPhone): «Compartir con…»
//     instead of «Avisar a…», what the server keeps (sealed texts, keys for each, his own part, the old rows gone), Recibidas on Víctor's
//     iPhone, «Añadir a mis tareas», the common part both ways (title, date, steps, completed), the own part never shared (reminder,
//     project), the events, leaving, «No, gracias», removed by the owner and deleted by the owner (with their notices), the restrictions.
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const TF = require('./lib/team-fake.js'); const { until, synced, settled, sheetIn, signIn, activate, tk, seed, today } = TF;
const { pgSetup, strip, MIGS } = require('./rm-TM.js');
const ROOT = path.resolve(__dirname, '..'), PORT = 8837, OUT = path.join(__dirname, 'out', 'SH'); fs.mkdirSync(OUT, {recursive:true});
const r={}, fails=[], errors=[]; const check=(name, ok, info)=>{ r[name]=ok?true:(info===undefined?false:info); if(!ok) fails.push(name); };
const shot=(page, name)=>page.screenshot({path:path.join(OUT, name+'.png')});
const addDays=(d,n)=>{ const x=new Date(d+'T12:00:00'); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10); };

/* ======================= 1. SQL ======================= */
const SE='00000000-0000-4000-8000-0000000000e1', SV='00000000-0000-4000-8000-0000000000e5', SX='00000000-0000-4000-8000-0000000000e3', SA='00000000-0000-4000-8000-0000000000e6';
async function sqlTests(){
  const rd=f=>fs.readFileSync(path.join(ROOT,'supabase/migrations',f),'utf8'), mig=rd('0016_shared.sql');
  const mig17=rd('0017_shared_fix.sql'), mig18=rd('0018_shared_comments.sql'), mig19=rd('0019_shared_delete_fix.sql'), mig20=rd('0020_shared_comment_upsert.sql'); // v0.39.1; v0.40.0; v0.40.1 (0019 and 0020)
  const body=(mig+'\n'+mig17+'\n'+mig18+'\n'+mig19+'\n'+mig20).split('\n').filter(l=>!/^\s*--/.test(l)).join('\n').replace(/on delete cascade/gi,'');
  check('sql_no_drop_delete', !/\b(drop|delete|truncate)\b/i.test(body), body.match(/.*\b(drop|delete|truncate)\b.*/gi));
  let db=await pgSetup(); for(const f of MIGS) await db.exec(strip(rd(f)));
  await db.exec(`insert into auth.users (id,email,email_confirmed_at,created_at,raw_user_meta_data) values ('${SE}','enric@example.com',now(),'2026-10-01','{}'),('${SV}','victor@example.com',now(),'2026-11-05','{}'),('${SA}','ana@example.com',now(),'2026-11-05','{}'),('${SX}','x@example.com',now(),'2026-11-05 10:00','{}')`);
  await db.exec(rd('0013_team.sql')); await db.exec(rd('0014_notice_follow.sql')); await db.exec(rd('0015_someday.sql'));
  let err=null; try{ await db.exec(mig); await db.exec(mig); await db.exec(mig17); await db.exec(mig17); await db.exec(mig18); await db.exec(mig18); await db.exec(mig19); await db.exec(mig19); await db.exec(mig20); await db.exec(mig20); }catch(e){ err=e.message; } check('sql_runs_twice', !err, err);
  const q=async s=>(await db.query(s)).rows, tryq=async s=>{ try{ return {rows:await q(s)}; }catch(e){ return {error:e.message}; } };
  const as=async(uid,fn)=>{ await db.exec(`set test.uid='${uid}'; set role authenticated;`); try{ return await fn(); } finally{ await db.exec(`reset role; reset test.uid;`); } };
  await as(SE,()=>q(`select public.tareas_team_invite('victor@example.com','Víctor')`)); await as(SE,()=>q(`select public.tareas_team_invite('ana@example.com','Ana')`));
  for(const u of [SV,SA]) await as(u,()=>q(`select public.tareas_team_me()`));
  for(const u of [SE,SV,SA]) await as(u,()=>q(`insert into public.crypto_keys (owner_id,kid,salt,iterations,wrapped) values ('${u}','k','s',1,'w')`));
  const plain=await as(SE,()=>tryq(`insert into public.shared_tasks (id,title,modified) values ('t1','Hola',now())`));
  const ins=await as(SE,()=>tryq(`insert into public.shared_tasks (id,title,notes,steps,date,status,modified,created) values ('t1','s1:aaa','s1:bbb','s1:ccc','2026-11-20','pending','2026-11-18T10:00:00Z',now()) returning owner_id`));
  check('sql_task_insert', /tareas_plaintext_refused/.test(plain.error||'') && ins.rows&&ins.rows[0].owner_id===SE, {plain, ins});
  const m0=await as(SE,()=>tryq(`insert into public.shared_members (id,task_id,user_id,key,modified,created) values ('t1:${SE}','t1','${SE}','t1:k0',now(),now()),('t1:${SV}','t1','${SV}','t1:k1',now(),now()) returning id, pushed`));
  const mx=await as(SE,()=>tryq(`insert into public.shared_members (id,task_id,user_id,key,modified) values ('t1:${SX}','t1','${SX}','t1:kx',now())`));
  const mp=await as(SE,()=>tryq(`insert into public.shared_members (id,task_id,user_id,key,modified) values ('t1:${SA}','t1','${SA}','plainkey',now())`));
  const mv=await as(SV,()=>tryq(`insert into public.shared_members (id,task_id,user_id,key,modified) values ('t1:${SA}','t1','${SA}','t1:ka',now())`));
  check('sql_members_insert', m0.rows&&m0.rows.length===2&&!!m0.rows.find(x=>x.id==='t1:'+SE).pushed&&m0.rows.find(x=>x.id==='t1:'+SV).pushed===null && !!mx.error && /plaintext_refused/.test(mp.error||'') && !!mv.error, {m0, mx, mp, mv});
  const rv=await as(SV,()=>q(`select id from public.shared_tasks`)), rvm=await as(SV,()=>q(`select id from public.shared_members order by id`)), ra=await as(SA,()=>q(`select id from public.shared_tasks`)), rx=await as(SX,()=>q(`select id from public.shared_tasks`));
  check('sql_read_rules', rv.length===1 && rvm.length===2 && ra.length===0 && rx.length===0, {rv, rvm, ra, rx});
  await as(SV,()=>q(`update public.shared_tasks set title='s1:zzz', status='done', completed=now(), modified='2026-11-18T11:00:00Z' where id='t1'`));
  await as(SV,()=>q(`update public.shared_tasks set title='s1:old', modified='2026-11-18T09:00:00Z' where id='t1'`));
  await as(SV,()=>q(`update public.shared_tasks set deleted=now(), modified='2026-11-18T11:30:00Z' where id='t1'`));
  let t=(await q(`select title, status, deleted from public.shared_tasks where id='t1'`))[0], ev=await q(`select task_id, actor_id, kind from public.shared_events`);
  check('sql_edit_complete_event', t.title==='s1:zzz'&&t.status==='done'&&t.deleted===null && ev.length===1&&ev[0].actor_id===SV&&ev[0].kind==='done', {t, ev});
  await as(SE,()=>q(`update public.shared_tasks set status='pending', completed=null, modified='2026-11-18T12:00:00Z' where id='t1'`));
  await as(SE,()=>q(`update public.shared_tasks set date='2026-11-21', carried=true where id='t1'`));
  await as(SE,()=>q(`update public.shared_tasks set date='2026-11-25', modified='2026-11-18T13:00:00Z' where id='t1'`));
  ev=await q(`select kind, actor_id from public.shared_events order by id`);
  check('sql_events_later', ev.length===2&&ev[1].kind==='later'&&ev[1].actor_id===SE, ev);
  await as(SV,()=>q(`update public.shared_members set key='t1:hack', removed=now(), modified=now() where id='t1:${SV}'`));
  let mrow=(await q(`select key, removed from public.shared_members where id='t1:${SV}'`))[0];
  await as(SV,()=>q(`update public.shared_members set left_at=now(), modified=now() where id='t1:${SV}'`));
  const afterLeave=await as(SV,()=>q(`select id from public.shared_tasks`)), ownRow=await as(SV,()=>q(`select id, left_at from public.shared_members`));
  check('sql_member_rules', mrow.key==='t1:k1'&&mrow.removed===null && afterLeave.length===0 && ownRow.length===1&&!!ownRow[0].left_at, {mrow, afterLeave, ownRow});
  const ts0=(await q(`select server_ts from public.shared_tasks where id='t1'`))[0].server_ts;
  await as(SA,()=>q(`update public.shared_members set left_at=null, modified=now() where id='t1:${SV}'`)); // a third person: no row to touch
  const stillLeft=(await q(`select left_at from public.shared_members where id='t1:${SV}'`))[0].left_at;
  await as(SE,()=>q(`update public.shared_members set left_at=null, modified=now() + interval '1 second' where id='t1:${SV}'`)); // the owner adds him again
  const back1=await as(SV,()=>q(`select id from public.shared_tasks`)), ts1=(await q(`select server_ts from public.shared_tasks where id='t1'`))[0].server_ts;
  await as(SE,()=>q(`update public.shared_members set removed=now(), modified=now() + interval '2 second' where id='t1:${SV}'`));
  const rem=await as(SV,()=>q(`select id from public.shared_tasks`));
  await as(SE,()=>q(`update public.shared_members set removed=null, modified=now() + interval '3 second' where id='t1:${SV}'`));
  const back=await as(SV,()=>q(`select id from public.shared_tasks`)), pushed=(await q(`select pushed from public.shared_members where id='t1:${SV}'`))[0].pushed;
  // v0.39.1: send-reminders (the service role, no person signed in) marks the notification as sent; a participant still cannot
  await as(SV,()=>q(`update public.shared_members set pushed=now(), modified=now() + interval '4 second' where id='t1:${SV}'`));
  const pv=(await q(`select pushed from public.shared_members where id='t1:${SV}'`))[0].pushed;
  await q(`update public.shared_members set pushed=now() where id='t1:${SV}' and pushed is null`);
  const ps=(await q(`select pushed from public.shared_members where id='t1:${SV}'`))[0].pushed;
  check('sql_pushed_by_service', pv===null && !!ps, {pv, ps});
  check('sql_remove_readd', !!stillLeft && back1.length===1 && ts1>ts0 && rem.length===0 && back.length===1 && pushed===null, {stillLeft, back1, ts0, ts1, rem, back, pushed});
  await as(SV,()=>q(`insert into public.shared_views (id,task_id,space_id,reminder,reminder_sent,modified) values ('t1:${SV}','t1','s1','2026-11-20T08:00:00Z',now(),now())`));
  const vE=await as(SE,()=>q(`select id from public.shared_views`)), vV=await as(SV,()=>q(`select id from public.shared_views`));
  await as(SV,()=>q(`update public.shared_views set reminder='2026-11-21T08:00:00Z', modified=now()+interval '1 second' where id='t1:${SV}'`));
  const rs=(await q(`select reminder_sent from public.shared_views where id='t1:${SV}'`))[0].reminder_sent;
  const pr=await as(SV,()=>tryq(`update public.shared_views set responsible='Luis', modified=now()+interval '2 second' where id='t1:${SV}'`));
  await as(SV,()=>q(`update public.shared_views set waiting=true, modified=now()+interval '3 second' where id='t1:${SV}'`));
  const vw=(await q(`select waiting from public.shared_views where id='t1:${SV}'`))[0].waiting; // v0.39.1: Por confirmar, each person's own
  check('sql_views', vw===true&&vE.length===0&&vV.length===1&&rs===null&&/plaintext_refused/.test(pr.error||''), {vE, vV, rs, pr});
  await as(SE,()=>q(`update public.shared_tasks set deleted=now(), modified=now()+interval '1 hour' where id='t1'`));
  const del=(await q(`select deleted from public.shared_tasks where id='t1'`))[0].deleted, evr=await as(SV,()=>tryq(`select * from public.shared_events`));
  check('sql_owner_deletes', !!del && !!evr.error, {del, evr});
  /* v0.40.0 (decision 90, 0018_shared_comments.sql): comments and reminders */
  await as(SE,()=>q(`insert into public.shared_tasks (id,title,status,modified,created) values ('t2','s1:x','pending',now(),now())`));
  await as(SE,()=>q(`insert into public.shared_members (id,task_id,user_id,key,modified,created) values ('t2:${SE}','t2','${SE}','t1:k0',now(),now()),('t2:${SV}','t2','${SV}','t1:k1',now(),now())`));
  const cplain=await as(SV,()=>tryq(`insert into public.shared_comments (id,task_id,kind,body,modified,created) values ('c0','t2','comment','hola',now(),now())`));
  const cok=await as(SV,()=>tryq(`insert into public.shared_comments (id,task_id,kind,body,modified,created) values ('c1','t2','comment','s1:aa',now(),now()) returning owner_id`));
  const cout=await as(SA,()=>tryq(`insert into public.shared_comments (id,task_id,kind,body,modified,created) values ('c2','t2','comment','s1:bb',now(),now())`));
  const nself=await as(SE,()=>tryq(`insert into public.shared_comments (id,task_id,kind,body,to_user,modified,created) values ('n0','t2','nudge','s1:cc','${SE}',now(),now())`));
  const nok=await as(SE,()=>tryq(`insert into public.shared_comments (id,task_id,kind,body,to_user,group_id,modified,created) values ('n1','t2','nudge','s1:dd','${SV}','g1',now(),now())`));
  check('sql_comments_insert', /plaintext_refused/.test(cplain.error||'') && cok.rows&&cok.rows[0].owner_id===SV && !!cout.error && /tareas_nudge_to/.test(nself.error||'') && !nok.error, {cplain, cok, cout, nself, nok});
  const rE=await as(SE,()=>q(`select id from public.shared_comments order by id`)), rA=await as(SA,()=>q(`select id from public.shared_comments`));
  await as(SE,()=>q(`update public.shared_comments set body='s1:hack', deleted=now(), modified=now()+interval '1 second' where id='c1'`)); // not his
  await as(SV,()=>q(`update public.shared_comments set seen=now(), body='s1:hack', modified=now()+interval '1 second' where id='n1'`)); // the person reminded: seen only
  await as(SE,()=>q(`update public.shared_comments set seen=null, modified=now()+interval '2 second' where id='n1'`)); // the author never unmarks it
  const c1=(await q(`select body, deleted from public.shared_comments where id='c1'`))[0], n1=(await q(`select body, seen from public.shared_comments where id='n1'`))[0];
  await as(SV,()=>q(`update public.shared_comments set deleted=now(), modified=now()+interval '3 second' where id='c1'`));
  const c1d=(await q(`select deleted from public.shared_comments where id='c1'`))[0].deleted;
  check('sql_comments_rules', rE.length===2 && rA.length===0 && c1.body==='s1:aa' && !c1.deleted && n1.body==='s1:dd' && !!n1.seen && !!c1d, {rE, rA, c1, n1, c1d});
  await as(SV,()=>q(`insert into public.shared_views (id,task_id,space_id,review,read_at,modified) values ('t2:${SV}','t2','s1','2026-12-01',now(),now())`));
  const vr=(await q(`select review, read_at from public.shared_views where id='t2:${SV}'`))[0];
  /* v0.40.1 (0019): a deletion mark as the app sends it (upsert with id, deleted and modified only) on the three tables */
  const up=(t, id, d)=>`insert into public.${t} (id, deleted, modified) values ('${id}', ${d}, now()+interval '9 second') on conflict (id) do update set deleted = excluded.deleted, modified = excluded.modified`;
  const dv=await as(SV,()=>tryq(up('shared_views', 't2:'+SV, 'now()')));
  const dc=await as(SV,()=>tryq(up('shared_comments', 'c1', 'now()')));
  const dm=await as(SE,()=>tryq(up('shared_members', 't2:'+SV, 'null')));
  const dx=await as(SE,()=>tryq(up('shared_comments', 'n1', 'now()'))); // his own reminder: he may delete it
  const after=(await q(`select (select deleted from public.shared_views where id='t2:${SV}') v, (select task_id from public.shared_views where id='t2:${SV}') vt, (select deleted from public.shared_comments where id='n1') n`))[0];
  check('sql_delete_marks', !dv.error && !dc.error && !dm.error && !dx.error && !!after.v && after.vt==='t2' && !!after.n, {dv, dc, dm, dx, after});
  /* 0020: the app sends a whole row as an upsert; the trigger before insert runs on it even when it ends as an update (Jorge's log) */
  await as(SE,()=>q(`insert into public.shared_comments (id,task_id,kind,body,to_user,group_id,modified,created) values ('n2','t2','nudge','s1:ee','${SV}','g2',now(),now())`));
  const cols='id,task_id,kind,body,to_user,group_id,seen,created,modified,deleted';
  const full=(id, body, to, seen, plus)=>`insert into public.shared_comments (${cols}) values ('${id}','t2','${id[0]==='n'?'nudge':'comment'}','${body}',${to?`'${to}'`:'null'},${id[0]==='n'?"'g2'":'null'},${seen},now(),now()+interval '${plus} second',null) on conflict (id) do update set ${cols.split(',').slice(1).map(c=>c+' = excluded.'+c).join(', ')}`;
  const useen=await as(SV,()=>tryq(full('n2','s1:ee',SV,'now()',20))); // the person reminded marks it seen
  const uhack=await as(SV,()=>tryq(full('n2','s1:hack',SV,'now()',21))); // and cannot change its text
  const uback=await as(SE,()=>tryq(full('n2','s1:ee',SV,'null',22))); // the author sends it again: seen stays
  const uedit=await as(SV,()=>tryq(full('c3','s1:ff',null,'null',0)));
  const uedit2=await as(SV,()=>tryq(full('c3','s1:gg',null,'null',23))); // the author edits a comment
  const uplain=await as(SV,()=>tryq(full('c3','hola',null,'null',24)));
  const n2=(await q(`select body, seen, owner_id, to_user from public.shared_comments where id='n2'`))[0], c3=(await q(`select body, owner_id from public.shared_comments where id='c3'`))[0];
  check('sql_comment_upsert', !useen.error && !uhack.error && !uback.error && !uedit.error && !uedit2.error && /plaintext_refused/.test(uplain.error||'') && !!n2.seen && n2.body==='s1:ee' && n2.owner_id===SE && n2.to_user===SV && c3.body==='s1:gg' && c3.owner_id===SV, {useen, uhack, uback, uedit, uedit2, uplain, n2, c3});
  check('sql_views_review', String(vr.review).length>0 && !!vr.read_at, vr);
  await db.close();
  db=await pgSetup(); const all=strip(fs.readFileSync(path.join(ROOT,'supabase/all.sql'),'utf8')); err=null; try{ await db.exec(all); await db.exec(all); }catch(e){ err=e.message; }
  let rows=[]; try{ rows=(await db.query(fs.readFileSync(path.join(ROOT,'supabase/check.sql'),'utf8'))).rows; }catch(e){ err=err||e.message; }
  check('sql_all_check', !err && /0001 a 00\d\d/.test(all.split('\n')[0]) && rows.length>=54 && rows.every(x=>x.Estado==='OK') && rows.filter(x=>/\(0016\)/.test(x.Pieza)).length===3, {err, bad:rows.filter(x=>x.Estado!=='OK')});
  await db.close();
}

/* ======================= 2. The app ======================= */
async function appTests(browser){
  const fake=new TF.Fake(); fake.shared=true;
  const UE=fake.user('9b2f6d3e-0000-4000-8000-0000000000e1','enric@example.com','Enric Vidal'), UV=fake.user('9b2f6d3e-0000-4000-8000-0000000000e5','victor@example.com','Víctor Sanz');
  fake.bootstrap(); fake.members.push({id:'m-v', email:'victor@example.com', name:null, role:'member', quota:52428800, invited:new Date().toISOString(), revoked:null, last_access:null, user_id:null});
  const dev=o=>TF.device(browser, fake, o, PORT, errors), D2=addDays(today(),2), D4=addDays(today(),4);
  const E=await dev({tag:'E', desk:true, user:UE, seed:seed([tk('e1', {title:'Preparar SteerCo', notes:'Repasar el informe de riesgos', date:D2, priority:'high', projectId:'pe'}), tk('e2', {title:'Revisar SOW'})],
    {projects:[{id:'pe', spaceId:'trabajo', name:'FLC', color:'#007AFF', order:0, archived:false, created:TF.T0, modified:TF.T0}], subtasks:[{id:'s1', taskId:'e1', title:'Agenda', done:true, order:1024, created:TF.T0, modified:TF.T0},{id:'s2', taskId:'e1', title:'Riesgos', done:false, order:2048, created:TF.T0, modified:TF.T0}]})}); const ep=E.page;
  await signIn(ep, true); await synced(ep); await activate(ep, 'Clave de Enric 2026!'); await ep.evaluate(()=>{ if(document.querySelector('#sheet.on')) closeSheet(); });
  check('E_ready', await until(ep, ()=>!!TM.priv&&SY.status==='ok', null, 20000));
  const V=await dev({tag:'V', user:UV, seed:seed([tk('v1', {title:'Tarea de Víctor'})], {projects:[{id:'pv', spaceId:'trabajo', name:'OCA', color:'#34C759', order:0, archived:false, created:TF.T0, modified:TF.T0}]})}); const vp=V.page;
  await signIn(vp); await until(vp, ()=>SY.status==='needkey'); await vp.evaluate(()=>{ if(document.querySelector('#sheet.on')) closeSheet(); }); await settled(vp);
  await activate(vp, 'Victor sanz #2026x'); await vp.evaluate(()=>{ if(document.querySelector('#sheet.on')) closeSheet(); });
  check('V_ready', await until(vp, ()=>!!TM.priv&&SY.status==='ok', null, 25000));
  await ep.evaluate(()=>{ TM.dirAt=0; return syncRun('prueba'); }); await until(ep, ()=>TM.dir.length===2&&TM.dir.every(m=>m.pub));
  await vp.evaluate(()=>{ TM.dirAt=0; return syncRun('prueba'); }); await until(vp, ()=>TM.dir.length===2);
  await vp.evaluate(()=>{ UI.stack.forEach(x=>x.el.remove()); UI.stack=[]; UI.tab='tareas'; DB.settings.filter='todas'; render(); });
  let x;
  /* ---------- Enric: «Compartir con…» replaces «Avisar a…» ---------- */
  x=await ep.evaluate(()=>{ const labels=m=>m.groups.flat().map(i=>i.label); return {desk:labels(deskTaskMenu('e1')), on:shOn(), can:canShare(task('e1'))}; });
  check('E_menu', x.on && x.can && x.desk.includes('Compartir con…') && !x.desk.some(l=>/Avisar/.test(l)), x);
  await ep.evaluate(()=>openDetail('e1')); await ep.waitForTimeout(500);
  x=await ep.evaluate(()=>{ const b=document.querySelector('#desk .pane [data-act=tmShare]'); return b&&b.textContent; });
  check('E_inspector_cell', x==='Compartir con…', x);
  await ep.click('#desk .pane [data-act=tmShare]'); await sheetIn(ep);
  x=await ep.evaluate(()=>[...document.querySelectorAll('#sheet .pprow')].map(b=>b.textContent));
  check('E_sheet', x.length===1 && /^Víctor/.test(x[0]), x);
  await ep.click('#sheet .pprow'); await shot(ep, 'e1-compartir');
  await ep.click('#sheet .hbtn.ok'); await until(ep, ()=>!document.querySelector('#sheet.on')&&!!task('e1').share);
  await synced(ep);
  const st=fake.t.shared_tasks.get('e1'), mm=[...fake.t.shared_members.values()], vw=[...fake.t.shared_views.values()], oldTask=fake.t.tasks.get('e1'), oldSteps=['s1','s2'].map(id=>fake.t.subtasks.get(id));
  check('E_server', !!st && /^s1:/.test(st.title) && /^s1:/.test(st.notes) && /^s1:/.test(st.steps) && st.owner_id===UE.uid && st.priority==='high' && st.date===D2 && !/SteerCo|riesgos|Agenda/i.test(JSON.stringify(st))
    && mm.length===2 && mm.every(m=>/^t1:/.test(m.key)) && vw.length===1 && vw[0].owner_id===UE.uid && vw[0].project_id==='pe'
    && !!(oldTask&&oldTask.deleted) && oldSteps.every(s=>s&&s.deleted), {st, mm:mm.length, vw, oldTask:oldTask&&oldTask.deleted, oldSteps:oldSteps.map(s=>s&&s.deleted)});
  await ep.evaluate(()=>{ setDeskView('todas'); openDetail('e1'); }); await ep.waitForTimeout(500);
  x=await ep.evaluate(()=>{ const t=document.querySelector('#desk .main .row[data-id=e1] .rc-per .shtag'); return {cell:(document.querySelector('#desk .pane [data-act=tmShare]')||{}).textContent, tag:t&&t.textContent, title:t&&t.title}; });
  check('E_shared_marks', x.cell==='Compartida con Víctor' && x.tag==='Víctor' && x.title==='Compartida con Víctor', x); // v0.39.1: the name on the row
  await shot(ep, 'e2-compartida');
  /* ---------- Víctor: Recibidas, then his task ---------- */
  await vp.evaluate(()=>syncRun('prueba')); await until(vp, ()=>recvCount()===1, null, 15000);
  await vp.evaluate(()=>{ DB.settings.filter='hoy'; render(); }); await vp.waitForTimeout(300);
  x=await vp.evaluate(()=>({n:recvCount(), pend:shPendingList().map(t=>t.title), inLists:pendingFor('todas').some(t=>t.id==='e1'), ban:(document.querySelector('.recvban .lbl')||{}).textContent}));
  check('V_received', x.n===1 && x.pend[0]==='Preparar SteerCo' && !x.inLists && x.ban==='1 tarea recibida', x);
  await vp.evaluate(()=>recvSheet()); await sheetIn(vp);
  x=await vp.evaluate(()=>({h:(document.querySelector('#sheet .shrecv .rv-h b')||{}).textContent, t:(document.querySelector('#sheet .shrecv .rv-t')||{}).textContent, m:(document.querySelector('#sheet .shrecv .rv-m')||{}).textContent}));
  check('V_card', x.h==='Enric ha compartido contigo' && x.t==='Preparar SteerCo' && /2 pasos/.test(x.m||''), x);
  await shot(vp, 'v1-recibidas');
  await vp.click('#sheet [data-act=tmShAdd]'); await until(vp, ()=>menuOpen()&&!menuFresh());
  await vp.locator('#pmenu .pm-it').filter({hasText:'OCA'}).first().click();
  await until(vp, ()=>!!task('e1')&&!!task('e1').spaceId); await vp.evaluate(()=>{ if(document.querySelector('#sheet.on')) closeSheet(); }); await settled(vp); await synced(vp);
  x=await vp.evaluate(()=>{ const t=task('e1'); return {title:t.title, notes:t.notes, steps:stepsOf('e1').map(s=>s.title+(s.done?'*':'')).join(), p:t.projectId, pri:t.priority, date:t.date, share:t.share, inList:pendingFor('todas').some(y=>y.id==='e1'), recv:recvCount()}; });
  check('V_added', x.title==='Preparar SteerCo' && x.notes==='Repasar el informe de riesgos' && x.steps==='Agenda*,Riesgos' && x.p==='pv' && x.pri==='high' && x.date===D2 && x.share===UE.uid && x.inList && x.recv===0, x);
  check('V_view_server', [...fake.t.shared_views.values()].some(v=>v.owner_id===UV.uid&&v.project_id==='pv'));
  await vp.evaluate(()=>openDetail('e1')); await vp.waitForTimeout(600);
  x=await vp.evaluate(()=>({cell:(document.querySelector('.pushed-screen [data-act=tmShare] .lbl')||{}).textContent, menu:shareItems(task('e1')).map(i=>i.label)}));
  check('V_detail', x.cell==='Compartida por Enric' && x.menu[0]==='Personas de la tarea', x);
  await shot(vp, 'v2-detalle');
  /* ---------- The common part both ways; the own part never ---------- */
  await vp.evaluate(()=>{ updTask('e1', {title:'Preparar SteerCo de diciembre'}); toggleStep('s2'); updTask('e1', {reminder:new Date(Date.now()+86400e3).toISOString()}); });
  await synced(vp); await ep.evaluate(()=>syncRun('prueba')); await until(ep, ()=>task('e1').title==='Preparar SteerCo de diciembre');
  x=await ep.evaluate(()=>({t:task('e1').title, steps:stepsOf('e1').map(s=>s.title+(s.done?'*':'')).join(), rem:task('e1').reminder||null, p:task('e1').projectId}));
  check('E_sees_common', x.t==='Preparar SteerCo de diciembre' && x.steps==='Agenda*,Riesgos*' && x.rem===null && x.p==='pe', x);
  await ep.evaluate(()=>{ addStep('e1', 'Enviar convocatoria'); updTask('e1', {priority:'mid'}); }); await synced(ep);
  await vp.evaluate(()=>syncRun('prueba')); await until(vp, ()=>stepsOf('e1').length===3&&task('e1').priority==='mid');
  check('V_sees_step', await vp.evaluate(()=>stepsOf('e1').map(s=>s.title).join()==='Agenda,Riesgos,Enviar convocatoria'&&!!task('e1').reminder));
  /* v0.39.1: who is in it, on the iPhone's row and in Por persona; Por confirmar is each person's own */
  x=await vp.evaluate(()=>{ const d=document.createElement('div'); d.innerHTML=rowHTML(task('e1')); const t=d.querySelector('.row-meta .shn'); return t&&t.textContent; }); // the iPhone's row (the detail is on top)
  check('V_row_people', x==='Enric', x);
  x=await ep.evaluate(()=>({grp:personGroups('Víctor').shared.map(t=>t.id), people:peopleList().map(p=>p.name+':'+p.n)}));
  check('E_person_shared', x.grp.includes('e1') && x.people.includes('Víctor Sanz:1'), x);
  await ep.evaluate(()=>setWaiting('e1', 'Víctor')); await synced(ep);
  const stw=fake.t.shared_tasks.get('e1'), vwE=[...fake.t.shared_views.values()].find(v=>v.task_id==='e1'&&v.owner_id===UE.uid);
  await vp.evaluate(()=>syncRun('prueba')); await vp.waitForTimeout(800);
  const vst=await vp.evaluate(()=>task('e1').status), est=await ep.evaluate(()=>({s:task('e1').status, wait:personGroups('Víctor').wait.map(t=>t.id), shared:personGroups('Víctor').shared.map(t=>t.id)}));
  check('waiting_own', stw.status==='pending' && !!vwE && vwE.waiting===true && vst==='pending' && est.s==='waiting' && est.wait.includes('e1') && !est.shared.includes('e1'), {st:stw.status, vw:vwE&&vwE.waiting, vst, est});
  await ep.evaluate(()=>unWait('e1')); await synced(ep);
  check('waiting_back', [...fake.t.shared_views.values()].find(v=>v.task_id==='e1'&&v.owner_id===UE.uid).waiting===false && await ep.evaluate(()=>task('e1').status==='pending'));
  /* v0.40.0: the review day is Enric's own; the common date stays for Víctor */
  const cd0=fake.t.shared_tasks.get('e1').date, R5=addDays(today(),5);
  await ep.evaluate(d=>setWaiting('e1', 'Víctor', d), R5); await synced(ep);
  await vp.evaluate(()=>syncRun('prueba')); await vp.waitForTimeout(600);
  const vwR=[...fake.t.shared_views.values()].find(v=>v.task_id==='e1'&&v.owner_id===UE.uid);
  x={common:fake.t.shared_tasks.get('e1').date, review:vwR.review, eDate:await ep.evaluate(()=>task('e1').date), eC:await ep.evaluate(()=>task('e1').cdate), vDate:await vp.evaluate(()=>task('e1').date), ev:(fake.sharedEvents||[]).filter(e=>e.kind==='later'&&e.actor_id===UE.uid).length};
  check('review_own', x.common===cd0 && x.review===R5 && x.eDate===R5 && x.eC===cd0 && x.vDate===cd0, x);
  await ep.evaluate(()=>unWait('e1')); await synced(ep);
  x={eDate:await ep.evaluate(()=>task('e1').date), cdate:await ep.evaluate(()=>'cdate' in task('e1')), common:fake.t.shared_tasks.get('e1').date, review:[...fake.t.shared_views.values()].find(v=>v.task_id==='e1'&&v.owner_id===UE.uid).review||null};
  check('review_back', x.eDate===cd0 && !x.cdate && x.common===cd0 && x.review===null, x);
  /* v0.40.0 (decision 90): comments, both ways; the count of unread ones on the row; opening the task reads them */
  await ep.evaluate(()=>addComment('e1', 'He hablado con el cliente')); await synced(ep);
  const cs=[...fake.t.shared_comments.values()];
  check('cm_sealed', cs.length===1 && /^s1:/.test(cs[0].body) && cs[0].owner_id===UE.uid, cs);
  await vp.evaluate(()=>{ UI.stack.forEach(x=>x.el.remove()); UI.stack=[]; render(); return syncRun('prueba'); }); await until(vp, ()=>DB.shareComments.length===1);
  x=await vp.evaluate(()=>{ const d=document.createElement('div'); d.innerHTML=rowHTML(task('e1')); const b=d.querySelector('.icm b'); return {n:cmUnread(task('e1')), badge:b&&b.textContent, body:DB.shareComments[0].body}; });
  check('cm_unread', x.n===1 && x.badge==='1' && x.body==='He hablado con el cliente', x);
  await vp.evaluate(()=>openDetail('e1')); await vp.waitForTimeout(1200);
  x=await vp.evaluate(()=>({n:cmUnread(task('e1')), rows:[...document.querySelectorAll('.pushed-screen .cmts .cmt .cmb')].map(e=>e.textContent)}));
  await synced(vp);
  const vV=[...fake.t.shared_views.values()].find(v=>v.task_id==='e1'&&v.owner_id===UV.uid);
  check('cm_read', x.n===0 && x.rows[0]==='He hablado con el cliente' && !!(vV&&vV.read_at), {x, read:vV&&vV.read_at});
  await vp.evaluate(()=>{ const c=document.querySelector('.pushed-screen .cmts'); if(c) c.scrollIntoView({block:'center'}); }); await vp.waitForTimeout(200); await shot(vp, 'v4-comentarios');
  await vp.evaluate(()=>{ const ta=document.querySelector('.pushed-screen [data-role=cmtadd]'); ta.value='Perfecto, gracias'; ta.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true})); });
  await synced(vp); await ep.evaluate(()=>syncRun('prueba')); await until(ep, ()=>DB.shareComments.length===2);
  x=await ep.evaluate(()=>({n:cmUnread(task('e1')), by:DB.shareComments.map(c=>c.body)}));
  check('cm_reply', x.n===1 && x.by.includes('Perfecto, gracias'), x);
  const vc=await vp.evaluate(()=>DB.shareComments.find(c=>c.body==='Perfecto, gracias').id);
  await ep.evaluate(id=>deleteComment(id), vc); await synced(ep); // not his: nothing happens
  await vp.evaluate(id=>deleteComment(id), vc); await synced(vp);
  check('cm_delete_own', !fake.t.shared_comments.get(vc)||!!fake.t.shared_comments.get(vc).deleted ? !!fake.t.shared_comments.get(vc).deleted : false, fake.t.shared_comments.get(vc));
  /* The reminder through the app: «En Tareas» first in the sheet, the window on Víctor's side once, seen on Enric's */
  x=await ep.evaluate(()=>({vias:remindVias('Víctor Sanz', [task('e1')]).map(v=>v.kind), people:taskPeople(task('e1'))}));
  check('nudge_via', x.vias[0]==='app' && x.people.length>=1, x);
  x=await ep.evaluate(()=>[cmNudge('Víctor Sanz', '¿Cómo va?', [task('e1')]), cmNudge('Víctor Sanz', 'Otra vez', [task('e1')])]); await synced(ep);
  const nu=[...fake.t.shared_comments.values()].filter(c=>c.kind==='nudge');
  check('nudge_sent', x[0]===1 && x[1]===0 && nu.length===1 && nu[0].to_user===UV.uid && /^s1:/.test(nu[0].body), {x, nu});
  await vp.evaluate(()=>{ if(UI.stack.length) pop(); }); await vp.waitForTimeout(700);
  await vp.evaluate(()=>syncRun('prueba')); const shown=await until(vp, ()=>!!document.querySelector('#sheet.on .nudgesheet'), null, 8000);
  x=await vp.evaluate(()=>({t:(document.querySelector('#sheet .nudgesheet .nh')||{}).textContent, b:(document.querySelector('#sheet .nudgesheet .nb')||{}).textContent, task:(document.querySelector('#sheet .nudgesheet [data-ntask]')||{}).textContent}));
  check('nudge_window', shown && /Enric te ha recordado esta tarea/.test(x.t||'') && x.b==='«¿Cómo va?»' && /SteerCo/.test(x.task||''), x);
  await sheetIn(vp); await vp.waitForTimeout(400); await shot(vp, 'v5-recordatorio');
  await vp.click('#sheet [data-x=ok]'); await settled(vp); await synced(vp);
  await ep.evaluate(()=>syncRun('prueba')); await until(ep, ()=>DB.shareComments.some(c=>c.kind==='nudge'&&c.seen));
  x=await ep.evaluate(()=>{ const c=DB.shareComments.find(c=>c.kind==='nudge'); const d=document.createElement('div'); d.innerHTML=cmRowHTML(c); return (d.querySelector('.cms')||{}).textContent; });
  await ep.evaluate(()=>{ openDetail('e1'); }); await ep.waitForTimeout(600); await ep.evaluate(()=>{ const c=document.querySelector('#desk .pane .cmts'); if(c) c.scrollIntoView({block:'center'}); }); await ep.waitForTimeout(200); await shot(ep, 'e5-comentarios');
  check('nudge_seen', x==='visto' && !!nu[0].id && !!fake.t.shared_comments.get(nu[0].id).seen && await vp.evaluate(()=>!cmNudgesForMe().length&&!nudgeBannerHTML()), x);
  /* v0.40.2: the corrections of the review of 19 November */
  // A comment stamped by a clock ahead of this one: no endless marking while the detail is open, and a comment that comes after reading
  // from a clock that is right is never hidden (v0.40.3: read up to this device's time, nothing written when there is nothing new)
  x=await vp.evaluate(()=>{ const t=task('e1'), now=Date.now(), r0=t.readAt; t.readAt=new Date(now).toISOString(); // what was here is read
    const mk=(id, c)=>({id, taskId:'e1', kind:'comment', body:'x', toUser:null, groupId:null, seen:null, addedBy:t.share, created:c, modified:c});
    DB.shareComments.push(mk('cmfut', new Date(now+120e3).toISOString())); const v0=t.vmod;
    const a=cmUnread(t), m1=cmMarkRead(t), v1=t.vmod;
    while(Date.now()<now+3){} DB.shareComments.push(mk('cmnow', new Date(now+1).toISOString())); const m2=cmMarkRead(t), b=cmUnread(t), m3=cmMarkRead(t);
    DB.shareComments.push(mk('cmlater', new Date(Date.parse(t.readAt)+1).toISOString())); const c=cmUnread(t);
    DB.shareComments=DB.shareComments.filter(o=>!/^cm(fut|now|later)$/.test(o.id)); t.readAt=r0; save(); return {a, m1, same:v1===v0, m2, b, m3, c}; });
  check('fix_read_clock', x.a===1 && x.m1===false && x.same && x.m2===true && x.b===1 && x.m3===false && x.c===2, x);
  // This person's own review day leaves the common part (and its Aplazada mark) alone; Deshacer of a completion gives it back
  x=await vp.evaluate(rd=>{ const t=task('e1'), m0=t.modified, c0=!!t.carried, d0=t.date; updTask('e1', {status:'waiting', date:rd, waitingFor:null});
    const a={m:t.modified===m0, c:!!t.carried===c0, st:t.status, d:t.date, cd:t.cdate};
    completeTask('e1'); const done={st:t.status, d:t.date}; undoFn(); const b={st:t.status, d:t.date, cd:t.cdate};
    unWait('e1'); return {a, done, b, back:{st:t.status, d:t.date}, d0}; }, addDays(today(),3));
  check('fix_review_own', x.a.m && x.a.c && x.a.st==='waiting' && x.a.d===addDays(today(),3) && x.a.cd===x.d0 && x.done.st==='done' && x.done.d===x.d0 && x.b.st==='waiting' && x.b.d===addDays(today(),3) && x.b.cd===x.d0 && x.back.st==='pending' && x.back.d===x.d0, x);
  await synced(vp);
  // A deletion of several says what happens to the shared ones among them
  x={own:await ep.evaluate(()=>shDeleteText([task('e1')])), got:await vp.evaluate(()=>shDeleteText([task('e1')]))};
  check('fix_delete_text', /se eliminará también para Víctor/.test(x.own) && /^Saldrás de ".*", que te compartió Enric/.test(x.got), x);
  // A text that did not open never goes up in place of the real one
  x=await ep.evaluate(()=>{ const r=shTaskRecs([Object.assign({}, task('e1'), {cxBad:['title'], title:CRYPTO_PLACEHOLDER})], [])[0], row=syncNoPlaceholder('shared_tasks', r, syncToRow('shared_tasks', r)); return {t:r.title, has:'title' in row, notes:'notes' in row}; });
  check('fix_unreadable', x.t==='(texto no legible)' && !x.has && x.notes, x);
  // A text that did not open, written here again (the detail types through saveEdit), goes up; the one still unreadable does not
  x=await ep.evaluate(()=>{ const y=Object.assign({}, task('e1'), {cxBad:['title','notes'], notes:CRYPTO_PLACEHOLDER, title:'Escrito aquí'});
    const r=shTaskRecs([y], [])[0], z=Object.assign({}, task('e1'), {cxBad:['notes'], notes:CRYPTO_PLACEHOLDER});
    saveEdit(z, {notes:'Notas nuevas'}); clearTimeout(editSaveT); editSaveT=null; editPatch=null;
    return {title:r.title, notes:r.notes, bad:r.cxBad, cleared:!z.cxBad, sent:shTaskRecs([z], [])[0].notes}; });
  check('fix_unreadable_typed', x.title==='Escrito aquí' && x.notes==='(texto no legible)' && JSON.stringify(x.bad)==='["notes"]' && x.cleared && x.sent==='Notas nuevas', x);
  // A step ticked here is not taken away by an older-looking copy from elsewhere merged before the upload
  x=await ep.evaluate(()=>{ const t=task('e1'), st0=DB.subtasks.filter(s=>s.taskId==='e1'), rec=shTaskRecs([t], st0)[0], now=new Date().toISOString();
    const row=Object.assign(syncToRow('shared_tasks', Object.assign({}, rec, {title:'Título de otro', modified:new Date(Date.parse(now)-1).toISOString()})), {server_ts:now});
    DB.subtasks.push({id:'stfix', taskId:'e1', title:'Paso nuevo', done:false, order:9999, created:now, modified:now}); SY.quiet=true; save(); SY.quiet=false;
    syncApply({shared_tasks:[row]}, {}); const kept=DB.subtasks.some(s=>s.id==='stfix'), title=task('e1').title;
    DB.subtasks=DB.subtasks.filter(s=>s.id!=='stfix'); stepTouch('e1'); save(); return {kept, title}; });
  check('fix_steps_merge', x.kept && x.title!=='Título de otro', x);
  await synced(ep);
  // Two copies with the same time: the postponed count of a shared task never goes down
  x=await ep.evaluate(()=>{ const t=task('e1'), rec=shTaskRecs([t], DB.subtasks.filter(s=>s.taskId==='e1'))[0];
    const row=Object.assign(syncToRow('shared_tasks', Object.assign({}, rec, {postponed:3, carriedSince:addDays(todayStr(),-5)})), {server_ts:new Date().toISOString()});
    t.postponed=1; SY.quiet=true; save(); SY.quiet=false; syncApply({shared_tasks:[row]}, {}); const r={p:task('e1').postponed, cs:task('e1').carriedSince};
    updTask('e1', {postponed:null, carriedSince:null}); return r; });
  check('fix_tally', x.p===3 && x.cs===addDays(today(),-5), x);
  await synced(ep); await vp.evaluate(()=>syncRun('prueba')); await synced(vp);
  /* v0.40.3 (Enric's log of 27 November): at start the task keys are not in memory and two pulls need them at once; the second waited for
     nothing and failed the pass («Las claves del equipo no están todavía en este dispositivo») */
  x=await vp.evaluate(async()=>{ SHK.raw.clear(); SHK.key.clear(); TM.priv=null; TM.keyP=null;
    const ids=[...new Set(DB.shareMembers.filter(m=>m&&m.userId===shMe()&&m.key).map(m=>m.taskId))];
    const r=await Promise.allSettled([shKeysFor(null, ids), shKeysFor(null, ids)]);
    return {n:ids.length, st:r.map(o=>o.status), err:r.filter(o=>o.status==='rejected').map(o=>String(o.reason&&o.reason.message||o.reason)), keys:ids.filter(id=>SHK.key.has(id)).length}; });
  check('fix_keys_race', x.n>0 && x.st.every(s=>s==='fulfilled') && x.keys===x.n, x);
  // An opening of the team's key for an account that is gone (teamReset moves keyGen on) writes nothing; the next one opens it
  x=await vp.evaluate(async()=>{ TM.priv=null; TM.keyP=null; const p=teamKeys(); TM.keyGen++; await p; const gone=TM.priv===null; await teamKeys(); return {gone, back:!!TM.priv}; });
  check('fix_keys_gone', x.gone && x.back, x);
  // Deshacer of a completion leaves alone a date changed meanwhile (only a waiting task gets its own review day back)
  x=await vp.evaluate(d6=>{ const y=addTask({title:'Prueba de Deshacer', date:todayStr()}); completeTask(y.id); task(y.id).date=d6; undoFn();
    const r={st:task(y.id).status, d:task(y.id).date}; DB.tasks=DB.tasks.filter(o=>o.id!==y.id); save(); return r; }, addDays(today(),6));
  check('fix_undo_date', x.st==='pending' && x.d===addDays(today(),6), x);
  // Víctor postpones it (a later day): an event by him
  await vp.evaluate(d=>{ const t=task('e1'); updTask('e1', dayPatch(t, d)); }, D4); await synced(vp);
  check('event_later', (fake.sharedEvents||[]).some(e=>e.kind==='later'&&e.actor_id===UV.uid), fake.sharedEvents);
  /* ---------- Restrictions ---------- */
  x=await vp.evaluate(()=>({some:canSomeday(task('e1')), rep:(setRepeat('e1','D1'), task('e1').repeat||null), share:canShare(task('e1'))}));
  check('restrictions', x.some===false && x.rep===null && x.share===false, x);
  /* ---------- Víctor leaves; Enric adds him again; «No, gracias» ---------- */
  await vp.evaluate(()=>shLeave('e1')); await synced(vp);
  check('V_left', await vp.evaluate(()=>!task('e1')) && !!fake.t.shared_members.get('e1:'+UV.uid).left_at && !fake.t.shared_tasks.get('e1').deleted);
  await ep.evaluate(()=>syncRun('prueba')); await until(ep, ()=>shOthers(task('e1')).length===0);
  await ep.evaluate(uid=>shShare('e1', [uid]), UV.uid); await synced(ep);
  await vp.evaluate(()=>syncRun('prueba')); check('V_back_pending', await until(vp, ()=>recvCount()===1&&!!task('e1')&&!task('e1').spaceId, null, 15000));
  await vp.evaluate(()=>shLeave('e1')); await synced(vp);
  check('V_declined', await vp.evaluate(()=>!task('e1')&&recvCount()===0) && !!fake.t.shared_members.get('e1:'+UV.uid).left_at);
  /* ---------- Removed by the owner, then deleted by the owner ---------- */
  await ep.evaluate(()=>syncRun('prueba')); await ep.evaluate(uid=>shShare('e1', [uid]), UV.uid); await synced(ep);
  await vp.evaluate(()=>syncRun('prueba')); await until(vp, ()=>recvCount()===1); await vp.evaluate(()=>shAccept('e1', null)); await synced(vp);
  await ep.evaluate(uid=>shRemove('e1', uid), UV.uid); await synced(ep);
  await vp.evaluate(()=>syncRun('prueba')); await until(vp, ()=>!task('e1'));
  x=await vp.evaluate(()=>document.getElementById('toastText').textContent);
  check('V_removed_notice', x==='Enric ha dejado de compartir «Preparar SteerCo de diciembre»', x);
  await ep.evaluate(uid=>shShare('e1', [uid]), UV.uid); await synced(ep);
  await vp.evaluate(()=>syncRun('prueba')); await until(vp, ()=>recvCount()===1); await vp.evaluate(()=>shAccept('e1', null)); await synced(vp);
  x=await ep.evaluate(()=>{ confirmDelete('e1'); const a=document.querySelector('#asheet.on, .alert, #sheet.on'); return a&&a.textContent; }); await ep.waitForTimeout(300);
  check('E_delete_text', /también para Víctor/.test(x||''), x);
  await ep.evaluate(()=>{ closeSheet(); deleteTask('e1'); }); await synced(ep);
  check('E_deleted_server', !!fake.t.shared_tasks.get('e1').deleted);
  await vp.evaluate(()=>syncRun('prueba')); await until(vp, ()=>!task('e1'));
  x=await vp.evaluate(()=>document.getElementById('toastText').textContent);
  check('V_deleted_notice', x==='Enric ha eliminado «Preparar SteerCo de diciembre»', x);
  /* ---------- A participant's delete is a leave ---------- */
  await ep.evaluate(()=>{ addTask({id:'e3', title:'Llamar al cliente', date:todayStr()}); }); await ep.evaluate(uid=>shShare('e3', [uid]), UV.uid); await synced(ep);
  await vp.evaluate(()=>syncRun('prueba')); await until(vp, ()=>recvCount()===1); await vp.evaluate(()=>shAccept('e3', null)); await synced(vp);
  x=await vp.evaluate(()=>{ confirmDelete('e3'); const a=document.querySelector('#asheet.on'); return a&&a.textContent; });
  check('V_delete_is_leave', /desaparecerá de tus tareas/.test(x||'') && /Salir de la tarea/.test(x||''), x);
  await vp.evaluate(()=>closeSheet());
  // Completed by Víctor: an event; Enric sees it done
  await vp.evaluate(()=>completeTask('e3')); await vp.waitForTimeout(1800); await synced(vp);
  check('event_done', (fake.sharedEvents||[]).some(e=>e.kind==='done'&&e.actor_id===UV.uid&&e.task_id==='e3'));
  await ep.evaluate(()=>syncRun('prueba')); check('E_sees_done', await until(ep, ()=>task('e3').status==='done'));
  await E.ctx.close(); await V.ctx.close();
}

(async()=>{
  try{ await sqlTests(); }catch(e){ fails.push('sql_exception'); errors.push('sql: '+String(e&&e.stack||e)); }
  const srv=await TF.serve(PORT); const browser=await chromium.launch();
  try{ await appTests(browser); }catch(e){ fails.push('app_exception'); errors.push('app: '+String(e&&e.stack||e)); }
  console.log(JSON.stringify({r, fails, errors}, null, 1));
  await browser.close(); srv.close(); process.exit(fails.length||errors.length?1:0);
})();
