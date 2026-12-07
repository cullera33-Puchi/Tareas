require('./lib/out.js'); // outputs (screenshots, downloads) go to tests/out
// v0.37.2, batch A of the usability and performance review. Port 8833. Against the team's fake (tests/lib/team-fake.js).
//  1. The tables of a pass are asked for at once: more than one pull is in flight together.
//  2. A save with nothing to send (a view setting) runs no pass once the last one went well; a real change still goes up.
//  3. Realtime: «transport failure», the cut iOS gives on coming back from the background, is logged as info (v0.44.0: not at all right
//     after coming back; three in a row still warn).
//  4. iPhone, keyboard up: a bottom sheet is held to the height that shows (--vvh) and the person list of Por confirmar is 134 px.
//  5. Detail: empty notes open at two lines, take the usual height on focus and do not shrink on leaving.
//  6. Desktop calendar: done tasks go after the open ones of the day, also in Mes's choice of what shows.
//  7. Batch B (U1, U2): on the iPhone the grey line keeps the deadline, the estimate and the steps whole, the project capsule shrinks
//     first; the steps and the small icons are in the grey line and the right keeps only the priority; a row with nothing else keeps them
//     on the right, in one line.
//  8. Batch C (decision 84): Tareas opens with the search field tucked under the bar; Ajustes is an index whose cells open subscreens,
//     with Atrás back to it; the long-press menu keeps Mover a otro espacio, Duplicar and Seleccionar under Más.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const TF = require('./lib/team-fake.js'); const { until, synced, signIn, tk, seed } = TF;
const PORT = 8833, OUT = path.join(__dirname, 'out', 'LA'); fs.mkdirSync(OUT, {recursive:true});
const r={}, fails=[], errors=[]; const check=(name, ok, info)=>{ r[name]=ok?true:(info===undefined?false:info); if(!ok) fails.push(name); };

async function syncTests(browser){
  const fake = new TF.Fake();
  const UE = fake.user('9b2f6d3e-0000-4000-8000-0000000000f1', 'enric@example.com', 'Enric Vidal');
  fake.bootstrap();
  const E = await TF.device(browser, fake, {tag:'E', user:UE, seed:seed([tk('a1', {title:'Primera'}), tk('a2', {title:'Segunda', notes:''})])}, PORT, errors); const p=E.page;
  await signIn(p, false); check('signed_in', await synced(p));

  /* 1. Pulls in flight together */
  const inflight = await p.evaluate(async()=>{ const R=SY.remote, orig=R.pull; let now=0, max=0;
    R.pull=async(...a)=>{ now++; max=Math.max(max, now); try{ await new Promise(r=>setTimeout(r, 30)); return await orig.apply(R, a); } finally{ now--; } };
    try{ await syncRun('prueba'); } finally{ R.pull=orig; } return max; });
  check('pulls_parallel', inflight>1, {inflight});
  await synced(p);

  /* 2. No pass for a save with nothing to send */
  const passes = () => p.evaluate(()=>LOG.filter(e=>/^Sincronización \(/.test(e.m)).length);
  const n0 = await passes();
  await p.evaluate(()=>{ DB.settings.filter='todas'; save(); render(); }); await p.waitForTimeout(2600);
  const n1 = await passes();
  check('no_empty_pass', n1===n0, {before:n0, after:n1});
  await p.evaluate(()=>{ updTask('a1', {title:'Primera, cambiada'}); }); await p.waitForTimeout(2600); await synced(p);
  check('change_still_goes_up', (await passes())>n1 && fake.t.tasks.get('a1').title==='Primera, cambiada', {passes:await passes(), srv:fake.t.tasks.get('a1').title});

  /* 3. transport failure as info */
  const lv = await p.evaluate(()=>{ SY.rtFails=0; SY.rtInfoAt=0; SY.rtWarnAt=0; const n=LOG.length; syncRtTrouble('CHANNEL_ERROR', new Error('channel error: transport failure')); return LOG.slice(n).map(e=>e.l+' '+e.m); });
  check('transport_failure_info', lv.length===1 && /^info /.test(lv[0]), lv);
  // v0.44.0 (Enric's log of 4 December): just back from the background (or still hidden) the cut is not logged at all; three in a row still warn
  const lq = await p.evaluate(()=>{ SY.rtFails=0; SY.rtInfoAt=0; SY.rtWarnAt=0; SY.shownAt=Date.now(); const n=LOG.length; syncRtTrouble('CHANNEL_ERROR', new Error('channel error: transport failure')); const one=LOG.slice(n).length;
    syncRtTrouble('CHANNEL_ERROR', new Error('channel error: transport failure')); syncRtTrouble('CHANNEL_ERROR', new Error('channel error: transport failure')); const out={one, after:LOG.slice(n).map(e=>e.l+' '+e.m)}; SY.shownAt=0; SY.rtFails=0; return out; });
  check('transport_failure_back_quiet', lq.one===0 && lq.after.length===1 && /^warn .*3 fallos seguidos/.test(lq.after[0]), lq);

  /* 4. Sheet held to what shows with the keyboard up */
  const sh = await p.evaluate(async()=>{ document.documentElement.classList.add('kbup'); document.documentElement.style.setProperty('--vvh', '416px');
    waitingSheet('a2'); await new Promise(r=>setTimeout(r, 700)); const s=document.getElementById('sheet'), l=s.querySelector('.pplist');
    const out={max:getComputedStyle(s).maxHeight, h:Math.round(s.getBoundingClientRect().height), list:l?getComputedStyle(l).maxHeight:null};
    closeSheet(); document.documentElement.classList.remove('kbup'); await new Promise(r=>setTimeout(r, 600)); return out; });
  const top = await p.evaluate(()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('padding-top'))||0);
  check('sheet_held_to_visible', parseFloat(sh.max)<=416-12-top+0.5 && sh.h<=416 && sh.list==='134px', sh);

  /* 5. Empty notes at two lines until tapped */
  await p.evaluate(()=>openDetail('a2')); await p.waitForTimeout(700);
  const h = async () => p.evaluate(()=>Math.round(document.querySelector('.pushed-screen [data-role=notes]').getBoundingClientRect().height));
  const hClosed = await h();
  await p.evaluate(()=>document.querySelector('.pushed-screen [data-role=notes]').focus()); await p.waitForTimeout(150); const hOpen = await h();
  await p.evaluate(()=>document.querySelector('.pushed-screen [data-role=notes]').blur()); await p.waitForTimeout(150); const hLeft = await h();
  check('empty_notes_two_lines', hClosed<=80 && hClosed<hOpen && hOpen>=100 && hLeft>=100, {hClosed, hOpen, hLeft});
  await p.evaluate(()=>pop()); await p.waitForTimeout(600);
  await p.screenshot({path:path.join(OUT, 'iphone.png')});
  await E.ctx.close();
}

async function calendarTests(browser){
  const fake = new TF.Fake();
  const d = new Date(); const t = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const D = await TF.device(browser, fake, {tag:'D', desk:true, user:null, seed:seed([])}, PORT, errors); const p=D.page;
  const res = await p.evaluate(t=>{ const now=new Date().toISOString();
    const P=[{id:'pa', spaceId:DB.settings.activeSpace, name:'Alfa', color:'#007AFF', order:0, archived:false, created:now, modified:now}, {id:'pb', spaceId:DB.settings.activeSpace, name:'Beta', color:'#34C759', order:1, archived:false, created:now, modified:now}];
    const mk=(id, pid, done)=>({id, title:id, spaceId:DB.settings.activeSpace, projectId:pid, date:t, reminder:null, priority:'none', status:done?'done':'pending', notes:'', carried:false, created:now, modified:now, completed:done?now:null});
    const xs=[mk('d1','pa',true), mk('o1','pa',false), mk('d2','pb',true), mk('o2','pb',false), mk('o3','pb',false)];
    DB.projects.push(...P);
    return {sort:calSort(xs).map(x=>x.id), pick:calPick(xs, 3).map(x=>x.id)}; }, t);
  check('cal_done_last', res.sort.join()==='o1,o2,o3,d1,d2', res.sort);
  check('cal_pick_open_first', res.pick.join()==='o1,o2,o3', res.pick);
  await D.ctx.close();
}

async function iphoneRowTests(browser){
  const d = new Date(); const t = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const tm = (()=>{ const x=new Date(d); x.setDate(x.getDate()+1); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); })();
  const now=new Date().toISOString();
  const projects=[{id:'pl', spaceId:'trabajo', name:'Transformación digital del área financiera', color:'#FF9500', order:0, archived:false, created:now, modified:now}];
  const s=seed([tk('l1', {title:'Revisar SOW con legal', projectId:'pl', date:t, deadline:tm, estimate:30, priority:'high', notes:'algo'}), tk('l2', {title:'Solo con notas', date:t, notes:'algo'})], {projects});
  s.subtasks=[{id:'s1', taskId:'l1', title:'Uno', done:true, order:1000, created:now, modified:now},{id:'s2', taskId:'l1', title:'Dos', done:false, order:2000, created:now, modified:now}];
  const P = await TF.device(browser, new TF.Fake(), {tag:'P', user:null, seed:s}, PORT, errors); const p=P.page; await p.waitForTimeout(500);
  const x = await p.evaluate(()=>{ const row=document.querySelector('.screen.root[data-root=tareas] .group .row[data-id=l1]'), m=row.querySelector('.row-meta'), mr=m.getBoundingClientRect();
    const box=sel=>{ const e=m.querySelector(sel); if(!e) return null; const b=e.getBoundingClientRect(); return {l:Math.round(b.left), r:Math.round(b.right), w:Math.round(b.width), cut:e.scrollWidth>e.clientWidth+1}; };
    const two=document.querySelector('.screen.root[data-root=tareas] .group .row[data-id=l2]');
    return {meta:Math.round(mr.right), tag:box('.tag'), dl:box('.dl'), est:box('.est'), steps:box('.sprog'), icons:!!m.querySelector('.micons svg'), right:[...row.querySelectorAll('.row-content > .inds, .row-content > .pri')].map(e=>e.className),
      l2meta:!!two.querySelector('.row-meta'), l2right:!!two.querySelector('.row-content > .inds svg'), l2h:Math.round(two.getBoundingClientRect().height)}; });
  check('iphone_line_order', x.tag&&x.tag.cut && x.dl&&!x.dl.cut&&x.dl.r<=x.meta && x.est&&x.est.r<=x.meta && x.steps&&x.steps.r<=x.meta+1 && x.icons, x);
  check('iphone_right_only_priority', x.right.join()==='pri high', x.right);
  check('iphone_no_extra_line', !x.l2meta && x.l2right && x.l2h<=53, x);
  await p.screenshot({path:path.join(OUT, 'iphone-rows.png')});
  await P.ctx.close();
}

async function batchCTests(browser){
  const d = new Date(); const t = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const s=seed(Array.from({length:14}, (_,i)=>tk('c'+i, {title:'Tarea '+i, date:t})));
  s.spaces.push({id:'otro', name:'Otro', order:2});
  const P = await TF.device(browser, new TF.Fake(), {tag:'C', user:null, seed:s}, PORT, errors); const p=P.page; await p.waitForTimeout(600);
  const tuck = await p.evaluate(()=>{ const sc=document.querySelector('.screen.root[data-root=tareas] .scroll'), b=sc.querySelector('.tlist > .searchbar').getBoundingClientRect(), top=sc.getBoundingClientRect().top; return {st:sc.scrollTop, hidden:b.bottom<=top+1}; });
  check('search_tucked', tuck.st>0 && tuck.hidden, tuck);
  await p.evaluate(()=>{ document.querySelector('.screen.root[data-root=tareas] .scroll').scrollTop=0; }); await p.waitForTimeout(100);
  check('search_shows_at_top', await p.evaluate(()=>{ const sc=document.querySelector('.screen.root[data-root=tareas] .scroll'), b=sc.querySelector('.tlist > .searchbar').getBoundingClientRect(); return b.top>=sc.getBoundingClientRect().top-1; }));
  await p.tap('[data-tab=ajustes]'); await p.waitForTimeout(500);
  const idx = await p.evaluate(()=>({cells:[...document.querySelectorAll('.screen.root[data-root=ajustes] [data-settings]')].map(c=>c.dataset.settings), backup:!!document.querySelector('.screen.root[data-root=ajustes] [data-act=backupNow]'), theme:!!document.querySelector('.screen.root[data-root=ajustes] button[data-theme]'), news:!!document.querySelector('.screen.root[data-root=ajustes] [data-act=news]')}));
  check('settings_index', idx.cells.join()==='cuenta,espacios,contactos,archivados,datos,registro' && !idx.backup && idx.theme && idx.news, idx);
  await p.tap('.screen.root[data-root=ajustes] [data-settings=datos]'); await p.waitForTimeout(800);
  const sub = await p.evaluate(()=>{ const s=document.querySelector('.screen.pushed-screen.settings'); return s&&{title:s.querySelector('.nav-title').textContent, back:s.querySelector('[data-act=back]').textContent, backup:!!s.querySelector('[data-act=backupNow]'), exp:!!s.querySelector('[data-act=exportFile]')}; });
  check('settings_subscreen', !!sub && sub.title==='Datos y copias' && /Ajustes/.test(sub.back) && sub.backup && sub.exp, sub);
  await p.tap('.screen.pushed-screen.settings [data-act=back]'); await p.waitForTimeout(800);
  check('settings_back', await p.evaluate(()=>!UI.stack.length && !!document.querySelector('.screen.root[data-root=ajustes] [data-settings=datos]')));
  await p.tap('[data-tab=tareas]'); await p.waitForTimeout(500);
  await p.evaluate(()=>rowMenu('c1', {row:visibleRow('c1'), x:200, y:300})); await p.waitForTimeout(600);
  const m1 = await p.evaluate(()=>[...document.querySelectorAll('#pmenu .pm-it .pm-l')].map(e=>e.textContent));
  await p.evaluate(()=>{ const it=[...document.querySelectorAll('#pmenu .pm-it')].find(e=>e.querySelector('.pm-l').textContent==='Más'); it.click(); }); await p.waitForTimeout(600);
  const m2 = await p.evaluate(()=>[...document.querySelectorAll('#pmenu .pm-it .pm-l')].map(e=>e.textContent));
  check('menu_mas', m1.includes('Más') && !m1.includes('Duplicar') && !m1.includes('Seleccionar') && !m1.includes('Mover a otro espacio') && ['Mover a otro espacio','Duplicar','Seleccionar'].every(k=>m2.includes(k)), {m1, m2});
  await P.ctx.close();
}

(async()=>{
  const srv = await TF.serve(PORT); const browser = await chromium.launch();
  try { await syncTests(browser); } catch(e){ errors.push('sync: '+(e.stack||e.message)); }
  try { await calendarTests(browser); } catch(e){ errors.push('calendar: '+(e.stack||e.message)); }
  try { await iphoneRowTests(browser); } catch(e){ errors.push('iphone rows: '+(e.stack||e.message)); }
  try { await batchCTests(browser); } catch(e){ errors.push('batch C: '+(e.stack||e.message)); }
  await browser.close(); srv.close();
  console.log(JSON.stringify({r, fails, errors}, null, 1)); process.exit(fails.length||errors.length?1:0);
})();
