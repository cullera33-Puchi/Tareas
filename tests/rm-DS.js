require('./lib/out.js'); // outputs (screenshots, downloads) go to tests/out
// v0.43.0 (Enric, 30 November): completed tasks go 30 days after they were completed and last changed, once a day after the day's local copy,
// with their steps and attachments; shared tasks stay. v0.44.0: signed in, only right after a pass that went well. Port 8841.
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
    // v0.44.0 (Enric's log of 4 December): signed in, the sweep waits for a pass that went well (the data just pulled, so a task reopened on
    // another device is not deleted with a stale copy); without a fresh pass it does nothing and leaves the day to do
    x = await ev(page, ()=>{ const ago=d=>new Date(Date.now()-d*864e5).toISOString(); DB.tasks.push(Object.assign({}, DB.tasks.find(o=>o.id==='edited'), {id:'old2', completed:ago(40), modified:ago(40)})); DB.settings.doneSweep='2000-01-01';
      const had=SY; if(!SY) SY={user:null, remote:null, timer:null}; const u=SY.user, rm=SY.remote, ok=SY.okAt; SY.user={id:'u-test', email:''}; SY.remote=rm||{}; // without config.js there is no SY: a stand-in
      SY.okAt=0; const a=sweepDone(), markA=DB.settings.doneSweep; SY.okAt=Date.now()-3*60e3; const b=sweepDone(), markB=DB.settings.doneSweep;
      SY.okAt=Date.now(); const c=sweepDone(), markC=DB.settings.doneSweep; clearTimeout(SY.timer); SY.user=u; SY.remote=rm; SY.okAt=ok; if(!had) SY=null;
      return {a, markA, b, markB, c, markC:markC===todayStr(), tasks:DB.tasks.map(o=>o.id).sort()}; });
    check('sweep_after_pull', x.a===0 && x.markA==='2000-01-01' && x.b===0 && x.markB==='2000-01-01' && x.c===1 && x.markC && x.tasks.join()==='edited,open,shared', x);
    // and a pass that went well runs it (after the day's copy), once
    x = await ev(page, ()=>{ const ago=d=>new Date(Date.now()-d*864e5).toISOString(); DB.tasks.push(Object.assign({}, DB.tasks.find(o=>o.id==='edited'), {id:'old3', completed:ago(40), modified:ago(40)})); DB.settings.doneSweep='2000-01-01'; const had=SY; if(!SY) SY={user:null, remote:null}; sweepAfterSync(); const okd=SY.okAt>Date.now()-5000; if(!had) SY=null; return okd; });
    const after = await until(page, ()=>DB.settings.doneSweep===todayStr()&&!DB.tasks.some(o=>o.id==='old3'), null, 8000);
    check('sweep_after_sync_runs', x && after, await ev(page, ()=>({mark:DB.settings.doneSweep, tasks:DB.tasks.map(o=>o.id)})));
    await ctx.close();
  }catch(e){ fails.push('exception'); errors.push(String(e&&e.stack||e)); }
  console.log(JSON.stringify({r, fails, errors}, null, 1));
  await browser.close(); srv.close(); process.exit(fails.length||errors.length?1:0);
})();
