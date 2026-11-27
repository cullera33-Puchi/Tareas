require('./lib/out.js'); // outputs (screenshots, downloads) go to tests/out
// Enric, 27 November: closing the day on a Friday in a space with the working week on (Trabajo) proposes Monday. Port 8838.
// iPhone at 19:30 on Friday 20 November 2026: the sheet says «Todo al lunes» and «El lunes empieza con…», the tasks go to Monday 23,
// the closed Hoy shows Monday («Día cerrado. Lunes 23», segment «Lunes»), the evening rule proposes Monday, the walk one by one offers
// «Lunes». In Personal (no working week) it stays tomorrow. Screenshots in tests/out/FV.
const H = require('./lib/pdharness.js'); const { ev, calm, sheetUp, settle } = H;
const fs = require('fs'); const path = require('path');
const PORT = 8838, OUT = path.join(__dirname, 'out', 'FV'); fs.mkdirSync(OUT, {recursive:true});
const r={}, fails=[], errors=[]; const check=(name, ok, info)=>{ r[name]=ok?true:(info===undefined?false:info); if(!ok) fails.push(name); };
const shot=(page, name)=>page.screenshot({path:path.join(OUT, name+'.png')});
const NOW = new Date(2026, 10, 20, 19, 30, 0); // Friday 20 November 2026, 19:30
const T0 = '2026-10-01T08:00:00.000Z';
const tk = (id, o) => Object.assign({id, title:id.toUpperCase(), spaceId:'trabajo', projectId:null, date:null, reminder:null, priority:'none', status:'pending', notes:'', carried:false, created:T0, modified:T0, completed:null}, o);
const SEED = () => ({ spaces:[{id:'trabajo',name:'Trabajo',order:0,created:T0},{id:'personal',name:'Personal',order:1,created:T0}], projects:[],
  tasks:[ tk('f1', {title:'Preparar comité', date:'2026-11-20', priority:'high'}), tk('f2', {title:'Correo a Francia', date:'2026-11-20'}), tk('f3', {title:'Plan de pruebas', date:'2026-11-20'}),
    tk('m1', {title:'Reunión del lunes', date:'2026-11-23'}), tk('p1', {title:'Comprar pan', date:'2026-11-20', spaceId:'personal'}) ],
  voiceNotes:[], attachments:[], subtasks:[], projectNotes:[], contacts:[], settings:{tipsSeen:true, activeSpace:'trabajo'} });
const sheetText = page => ev(page, ()=>({acts:[...document.querySelectorAll('#sheet .cdacts .lbl')].map(e=>e.textContent), foot:[...document.querySelectorAll('#sheet .cdfoot')].map(e=>e.textContent).join(' | ')}));

(async()=>{
  const srv = await H.server(PORT); const browser = await H.chromium.launch();
  try{
    const {ctx, page} = await H.open(browser, {tag:'M', port:PORT, now:NOW, seed:SEED()}, errors); let x;
    x = await ev(page, ()=>({od:nextOpenDay(), add:hoyAddDate()}));
    check('next_monday', x.od==='2026-11-23' && x.add==='2026-11-23', x);
    // The walk one by one from Cerrar el día offers Monday in place of tomorrow
    await ev(page, ()=>reviewStart('close')); await sheetUp(page); await settle(page);
    x = await ev(page, ()=>[...document.querySelectorAll('#sheet button')].map(b=>b.textContent.trim()));
    check('walk_monday', x.includes('Lunes') && !x.includes('Mañana'), x);
    await ev(page, ()=>closeSheet()); await settle(page);
    // The sheet and its way out
    await ev(page, ()=>closeDaySheet()); await sheetUp(page); await settle(page);
    x = await sheetText(page); await shot(page, 'm1-cerrar');
    check('sheet_monday', x.acts[0]==='Todo al lunes' && /El lunes empieza con 1 tarea\./.test(x.foot), x);
    await page.tap('#sheet [data-cd=all]'); await settle(page);
    x = await ev(page, ()=>({d:['f1','f2','f3'].map(id=>task(id).date), toast:document.querySelector('#toastText').textContent, closed:isClosed(),
      head:(document.querySelector('.screen.root[data-root=tareas] .dayclosed .dcl')||{}).textContent, seg:(document.querySelector('.screen.root[data-root=tareas] [data-filter=hoy]')||{}).firstChild?.textContent,
      list:closedHoyList().map(t=>t.id).sort().join()}));
    await shot(page, 'm2-cerrado');
    check('moved_monday', x.d.every(d=>d==='2026-11-23') && x.toast==='3 tareas pasadas al lunes, día cerrado' && x.closed, x);
    check('closed_shows_monday', x.head==='Día cerrado. Lunes 23' && x.seg==='Lunes' && x.list==='f1,f2,f3,m1', x);
    // Personal has no working week: tomorrow, as before
    x = await ev(page, ()=>{ DB.settings.activeSpace='personal'; save(); render(); return {od:nextOpenDay()}; }); await settle(page);
    await ev(page, ()=>closeDaySheet()); await sheetUp(page); await settle(page);
    const y = await sheetText(page); await ev(page, ()=>closeSheet()); await settle(page);
    check('personal_tomorrow', x.od==='2026-11-21' && y.acts[0]==='Todo a mañana' && /Mañana empieza/.test(y.foot), {x, y});
    await ctx.close();
  }catch(e){ fails.push('exception'); errors.push(String(e&&e.stack||e)); }
  console.log(JSON.stringify({r, fails, errors}, null, 1));
  await browser.close(); srv.close(); process.exit(fails.length||errors.length?1:0);
})();
