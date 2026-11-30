require('./lib/out.js'); // outputs (screenshots, downloads) go to tests/out
// v0.43.0 (Enric, 30 November): completed tasks go 30 days after they were completed and last changed, once a day after the day's local copy,
// with their steps and attachments; shared tasks stay. Port 8841.
const H = require('./lib/pdharness.js'); const { ev, until, settle } = H;
const PORT = 8841;
const r={}, fails=[], errors=[]; const check=(name, ok, info)=>{ r[name]=ok?true:(info===undefined?false:info); if(!ok) fails.push(name); };
const NOW = new Date(2026, 11, 15, 10, 0, 0); // Tuesday 15 December 2026, 10:00
const iso = days => new Date(NOW.getTime()-days*864e5).toISOString();
const T0 = '2026-10-01T08:00:00.000Z';
const t = (id, o) => Object.assign({id, title:id, spaceId:'trabajo', projectId:null, date:null, reminder:null, priority:'none', status:'pending', notes:'', carried:false, created:T0, modified:T0, completed:null}, o);
const SEED = () => ({ spaces:[{id:'trabajo',name:'Trabajo',order:0,created:T0},{id:'personal',name:'Personal',order:1,created:T0}], projects:[],
  tasks:[
    t('old', {status:'done', completed:iso(40), modified:iso(40)}),                 // goes
    t('recent', {status:'done', completed:iso(10), modified:iso(10)}),              // stays: completed 10 days ago
    t('edited', {status:'done', completed:iso(40), modified:iso(5)}),               // stays: changed 5 days ago
    t('shared', {status:'done', completed:iso(60), modified:iso(60), share:'u-other'}), // stays: shared
    t('open', {created:iso(90), modified:iso(90)}) ],                              // stays: not completed
  voiceNotes:[], subtasks:[{id:'s1', taskId:'old', title:'paso', done:true, order:0, created:T0, modified:T0}, {id:'s2', taskId:'recent', title:'paso', done:true, order:0, created:T0, modified:T0}],
  attachments:[{id:'a1', taskId:'old', kind:'photo', path:null, mime:'image/jpeg', size:10, width:1, height:1, durationMs:null, created:T0, modified:T0}],
  projectNotes:[], contacts:[], settings:{tipsSeen:true} });

(async()=>{
  const srv = await H.server(PORT); const browser = await H.chromium.launch();
  try{
    const {ctx, page} = await H.open(browser, {tag:'M', port:PORT, now:NOW, seed:SEED()}, errors);
    const swept = await until(page, ()=>DB.settings.doneSweep===todayStr(), null, 8000);
    let x = await ev(page, ()=>({tasks:DB.tasks.map(o=>o.id).sort(), steps:DB.subtasks.map(o=>o.id), att:DB.attachments.map(o=>o.id),
      saved:JSON.parse(localStorage.getItem('tareas-v1')).tasks.map(o=>o.id).sort(), log:LOG.some(l=>/Completadas de hace más de 30 días eliminadas/.test(l.msg||l.m||JSON.stringify(l)))}));
    check('sweep_once', swept && x.tasks.join()==='edited,open,recent,shared' && x.saved.join()==='edited,open,recent,shared' && x.steps.join()==='s2' && !x.att.length && x.log, x);
    // A second run on the same day does nothing; the next day a task that has turned 30 days goes
    x = await ev(page, ()=>{ const a=sweepDone(); DB.tasks.find(o=>o.id==='recent').completed=new Date(Date.now()-31*864e5).toISOString(); DB.tasks.find(o=>o.id==='recent').modified=DB.tasks.find(o=>o.id==='recent').completed; const b=sweepDone(); DB.settings.doneSweep='2000-01-01'; const c=sweepDone(); return {a, b, c, tasks:DB.tasks.map(o=>o.id).sort()}; });
    check('sweep_daily', x.a===0 && x.b===0 && x.c===1 && x.tasks.join()==='edited,open,shared', x);
    await ctx.close();
  }catch(e){ fails.push('exception'); errors.push(String(e&&e.stack||e)); }
  console.log(JSON.stringify({r, fails, errors}, null, 1));
  await browser.close(); srv.close(); process.exit(fails.length||errors.length?1:0);
})();
