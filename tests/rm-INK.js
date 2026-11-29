require('./lib/out.js'); // outputs (screenshots, downloads) go to tests/out
// Enric, 29 November (Boox Note Air4 C): the e-ink setting, «Nota a mano» written with the pen, and what another app shares with Tareas
// (share target of the manifest, through the real service worker). Port 8839. Screenshots in tests/out/INK.
const H = require('./lib/pdharness.js'); const { ev, until, settle } = H;
const fs = require('fs'); const path = require('path');
const PORT = 8839, OUT = path.join(__dirname, 'out', 'INK'); fs.mkdirSync(OUT, {recursive:true});
const r={}, fails=[], errors=[]; const check=(name, ok, info)=>{ r[name]=ok?true:(info===undefined?false:info); if(!ok) fails.push(name); };
const shot=(page, name)=>page.screenshot({path:path.join(OUT, name+'.png')});
const NOW = new Date(2026, 10, 30, 10, 0, 0); // Monday 30 November 2026, 10:00
const T0 = '2026-11-01T08:00:00.000Z';
const SEED = () => ({ spaces:[{id:'trabajo',name:'Trabajo',order:0,created:T0},{id:'personal',name:'Personal',order:1,created:T0}],
  projects:[{id:'p1', spaceId:'trabajo', name:'Comité FLC', color:'#007AFF', order:0, archived:false, created:T0, modified:T0}],
  tasks:[{id:'t1', title:'Preparar comité', spaceId:'trabajo', projectId:null, date:'2026-11-30', reminder:null, priority:'none', status:'pending', notes:'', carried:false, created:T0, modified:T0, completed:null}],
  voiceNotes:[], attachments:[], subtasks:[], projectNotes:[], contacts:[], settings:{tipsSeen:true} });
const toastText = page => ev(page, ()=>document.querySelector('#toast.on #toastText')?.textContent||'');
// A stroke as the pen or a finger would draw it, in coordinates of the canvas
const stroke = (page, type, pts, id) => ev(page, ([type, pts, id])=>{ const cv=document.querySelector('#ink canvas'), b=cv.getBoundingClientRect();
  const fire=(t, p)=>cv.dispatchEvent(new PointerEvent(t, {bubbles:true, cancelable:true, pointerId:id, pointerType:type, isPrimary:true, button:0, buttons:t==='pointerup'?0:1, pressure:type==='pen'?0.7:0.5, clientX:b.left+p[0], clientY:b.top+p[1]}));
  fire('pointerdown', pts[0]); pts.slice(1).forEach(p=>fire('pointermove', p)); fire('pointerup', pts[pts.length-1]); }, [type, pts, id]);
const inkAt = (page, x, y) => ev(page, ([x, y])=>{ const cv=document.querySelector('#ink canvas'), d=Math.min(window.devicePixelRatio||1,3), g=cv.getContext('2d');
  const px=g.getImageData(Math.round(x*d)-3, Math.round(y*d)-3, 7, 7).data; let a=0; for(let i=0;i<px.length;i+=4) a=Math.max(a, 255-Math.min(px[i], px[i+1], px[i+2])); return a; }, [x, y]);

(async()=>{
  const srv = await H.server(PORT); const browser = await H.chromium.launch();
  try{
    const {ctx, page} = await H.open(browser, {tag:'M', port:PORT, now:NOW, seed:SEED()}, errors); let x;
    /* 1. Pantalla de tinta electrónica */
    await ev(page, ()=>switchTab('ajustes')); await settle(page);
    await page.tap('[data-act=einkToggle]'); await settle(page);
    x = await ev(page, ()=>({cls:document.documentElement.classList.contains('eink'), th:document.documentElement.getAttribute('data-theme'), rm:RM.matches, set:DB.settings.eink,
      tr:getComputedStyle(document.querySelector('#sheet')).transitionDuration, sw:!!document.querySelector('[data-act=einkToggle] .switch.on')}));
    await shot(page, 'm1-ajustes');
    check('eink_on', x.cls && x.th==='light' && x.rm && x.set===true && /^0s/.test(x.tr) && x.sw, x);
    /* 2. Nota a mano */
    await ev(page, ()=>{ switchTab('tareas'); openDetail('t1'); }); await settle(page);
    x = await ev(page, ()=>!!document.querySelector('.pushed-screen [data-act=attInk]'));
    check('ink_button', x);
    await page.tap('.pushed-screen [data-act=attInk]'); await settle(page);
    check('ink_open', await ev(page, ()=>!!document.querySelector('#ink canvas')&&INK.on));
    await ev(page, ()=>document.querySelector('#ink [data-ink=save]').click()); await settle(page);
    check('ink_blank', await toastText(page)==='La hoja está en blanco' && await ev(page, ()=>INK.on), await toastText(page));
    await stroke(page, 'pen', [[40,60],[80,70],[120,90],[160,95],[200,120]], 5);
    await stroke(page, 'touch', [[60,300],[120,320],[180,340]], 6); // the palm, once a pen has written: no mark
    x = {pen:await inkAt(page, 120, 90), palm:await inkAt(page, 120, 320)};
    await shot(page, 'm2-nota');
    check('ink_pen_only', x.pen>200 && x.palm===0, x);
    await ev(page, ()=>document.querySelector('#ink [data-ink=save]').click());
    const saved = await until(page, ()=>!INK.on && DB.attachments.some(a=>a.taskId==='t1'&&a.kind==='photo'), null, 10000);
    check('ink_saved', saved && /Nota a mano guardada/.test(await toastText(page)), {saved, toast:await toastText(page), att:await ev(page, ()=>DB.attachments.length)});
    // Cancelar with something written asks once in the bar; without anything, it closes at once
    await page.tap('.pushed-screen [data-act=attInk]'); await settle(page);
    await stroke(page, 'mouse', [[50,50],[90,90]], 7);
    await ev(page, ()=>document.querySelector('#ink [data-ink=cancel]').click());
    x = await ev(page, ()=>({open:INK.on, armed:document.querySelector('#ink [data-ink=cancel]').classList.contains('armed'), tip:document.querySelector('#ink .ink-tip').hidden?'':document.querySelector('#ink .ink-tip').textContent}));
    await ev(page, ()=>document.querySelector('#ink [data-ink=cancel]').click());
    check('ink_cancel_asks', x.open && x.armed && x.tip==='Toca otra vez para descartar' && await ev(page, ()=>!INK.on&&!document.querySelector('#ink')&&DB.attachments.length===1), x);
    /* 2b. Tools and colours, the page opened again to go on writing, the Goma */
    const pageOf = id => ev(page, async id=>{ const a=DB.attachments.find(o=>o.taskId===id&&isInk(o)); if(!a) return null; const f=await attFile(a); const s=f&&inkParse(await f.text()); return {id:a.id, created:a.created, s:s&&s.map(o=>o.t+' '+o.c), n:DB.attachments.filter(o=>o.taskId===id).length}; }, id);
    const p0 = await pageOf('t1');
    x = await ev(page, ()=>{ const b=document.querySelector('.pushed-screen .att-ph.inkp'); return !!b && !!document.querySelector('.pushed-screen [data-act=inkClaude]'); });
    check('ink_tile', x && p0 && p0.s && p0.s[0]==='pen #000000', p0);
    await ev(page, ()=>document.querySelector('.pushed-screen .att-ph.inkp').click()); await until(page, ()=>INK.on&&!!document.querySelector('#ink [data-ink=del]'), null, 8000); await settle(page);
    x = {old:await inkAt(page, 120, 90)};
    await ev(page, ()=>{ document.querySelector('#ink [data-ink-t=fountain]').click(); document.querySelector('#ink [data-ink-c="#D81F26"]').click(); });
    await stroke(page, 'pen', [[60,200],[120,210],[180,230]], 8);
    await ev(page, ()=>{ document.querySelector('#ink [data-ink-t=hl]').click(); document.querySelector('#ink [data-ink-c="#6EC6FF"]').click(); });
    await stroke(page, 'pen', [[40,400],[200,400]], 9);
    await ev(page, ()=>document.querySelector('#ink [data-ink-t=eraser]').click());
    await stroke(page, 'pen', [[120,400],[121,401]], 10); // the Goma takes the highlighter line away
    x.hl = await inkAt(page, 60, 400); x.red = await inkAt(page, 120, 210);
    x.pref = await ev(page, ()=>DB.settings.ink);
    await shot(page, 'm2b-herramientas');
    await ev(page, ()=>document.querySelector('#ink [data-ink=save]').click());
    await until(page, ()=>!INK.on, null, 8000); await settle(page);
    const p1 = await pageOf('t1');
    check('ink_reopen', x.old>200 && x.red>100 && x.hl===0 && p1 && p1.id!==p0.id && p1.created===p0.created && p1.n===1 && JSON.stringify(p1.s)===JSON.stringify(['pen #000000','fountain #D81F26']) && x.pref.t==='hl' && x.pref.c==='#D81F26' && x.pref.h==='#6EC6FF', {x, p0, p1});
    /* 2c. A handwritten note in a project, and the Acta con Claude */
    await ev(page, ()=>{ while(UI.stack.length) pop(); }); await settle(page);
    await ev(page, ()=>{ window.__sh=null; navigator.canShare=()=>true; navigator.share=async o=>{ window.__sh={n:o.files.length, type:o.files[0]&&o.files[0].type, text:o.text}; };
      try{ Object.defineProperty(navigator, 'clipboard', {value:{writeText:async t=>{ window.__clip=t; }}, configurable:true}); }catch(e){} });
    const nn0 = await ev(page, ()=>DB.projectNotes.length);
    await ev(page, ()=>newInkNote('p1')); await until(page, ()=>INK.on, null, 8000); await settle(page);
    await ev(page, ()=>document.querySelector('#ink [data-ink=cancel]').click()); await settle(page); // nothing written: the note made for it goes
    x = await ev(page, ()=>({n:DB.projectNotes.length, on:INK.on}));
    check('note_fresh_dropped', x.n===nn0 && !x.on, x);
    await ev(page, ()=>newInkNote('p1')); await until(page, ()=>INK.on, null, 8000); await settle(page);
    await ev(page, ()=>document.querySelector('#ink [data-ink-t=pen]').click());
    await stroke(page, 'pen', [[50,80],[150,90],[250,120]], 11);
    await ev(page, ()=>document.querySelector('#ink [data-ink=save]').click()); await until(page, ()=>!INK.on, null, 8000); await settle(page);
    const nid = await ev(page, ()=>{ const n=DB.projectNotes.find(o=>/^Nota a mano/.test(o.title)); return n&&n.id; });
    x = await ev(page, id=>({tile:!!document.querySelector('.screen .nink[data-note="'+id+'"] .att-ph.inkp'), pages:DB.attachments.filter(a=>a.taskId===id).length, prev:notePreview(noteRec(id)).prev}), nid);
    await shot(page, 'm2c-nota-proyecto');
    check('note_ink', !!nid && x.tile && x.pages===1 && x.prev==='Nota a mano', x);
    await ev(page, id=>document.querySelector('.screen [data-note="'+id+'"] [data-act=inkClaude]').click(), nid);
    await until(page, ()=>!!window.__sh, null, 8000);
    x = await ev(page, ()=>window.__sh);
    check('acta_share', x && x.n===1 && x.type==='image/png' && /Proyecto: Comité FLC/.test(x.text) && /«Tareas»/.test(x.text) && /Acción \(Responsable\) día/.test(x.text), x);
    // The actions pasted back: the name in brackets is the Responsable
    x = await ev(page, ()=>{ const ids=addMany(['Enviar la propuesta revisada (Jorge) viernes', 'Revisar el SII (urgente)'], {date:null, projectId:'p1', priority:'none'}); return ids.map(id=>{ const t=task(id); return {title:t.title, who:t.responsible||null, date:!!t.date}; }); });
    check('acta_lines', x[0].title==='Enviar la propuesta revisada' && x[0].who==='Jorge' && x[0].date && x[1].title==='Revisar el SII (urgente)' && !x[1].who, x);
    // Deleting the note takes its pages; Deshacer brings them back
    await ev(page, id=>deleteNote(id), nid); await settle(page);
    x = {gone:await ev(page, id=>!noteRec(id)&&!DB.attachments.some(a=>a.taskId===id), nid)};
    await ev(page, ()=>document.querySelector('#toastBtn').click()); await settle(page);
    x.back = await ev(page, id=>!!noteRec(id)&&DB.attachments.filter(a=>a.taskId===id).length===1, nid);
    check('note_delete_pages', x.gone && x.back, x);
    /* 3. Shared from another app, through the service worker */
    await ev(page, ()=>navigator.serviceWorker.ready.then(()=>true));
    await page.reload(); await until(page, ()=>!!navigator.serviceWorker.controller&&typeof DB!=='undefined'); await settle(page);
    const post = (files, title, text) => ev(page, async ([files, title, text])=>{ const fd=new FormData(); if(title) fd.append('title', title); if(text) fd.append('text', text);
      for(const f of files){ let blob; if(f.type==='image/png'){ const c=document.createElement('canvas'); c.width=300; c.height=200; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,300,200); g.fillStyle='#000'; g.fillRect(20,20,200,10); blob=await new Promise(r=>c.toBlob(r,'image/png')); } else blob=new Blob(['%PDF-1.4'], {type:f.type});
        fd.append('files', new File([blob], f.name, {type:f.type})); }
      const res=await fetch('./?share-target', {method:'POST', body:fd}); return {url:res.url, redirected:res.redirected}; }, [files, title, text]);
    x = await post([{type:'image/png', name:'pagina.png'}], 'Acta del comité', 'Puntos: uno');
    check('share_redirect', /\?shared=[a-z0-9]+$/.test(x.url), x); // the service worker's redirect, followed by fetch
    await page.goto(x.url); await until(page, ()=>!!document.querySelector('#sheet.on [data-role=shtitle]'), null, 8000); await settle(page);
    x = await ev(page, ()=>({h:document.querySelector('#sheet h2').textContent, title:document.querySelector('#sheet [data-role=shtitle]').value, list:[...document.querySelectorAll('#sheet [data-shto]')].map(b=>b.dataset.shto), url:location.search}));
    await shot(page, 'm3-recibida');
    check('share_sheet', x.h==='Nota recibida' && x.title==='Acta del comité' && x.list.includes('t1') && x.url==='', x);
    await ev(page, ()=>document.querySelector('#sheet [data-x=ok]').click());
    const made = await until(page, ()=>{ const t=DB.tasks.find(o=>o.title==='Acta del comité'); return !!t && DB.attachments.some(a=>a.taskId===t.id); }, null, 10000);
    x = await ev(page, ()=>{ const t=DB.tasks.find(o=>o.title==='Acta del comité'); return {notes:t&&t.notes, detail:detailTaskId()===(t&&t.id)}; });
    check('share_new_task', made && x.notes==='Puntos: uno' && x.detail, x);
    // Into a task already there
    await ev(page, ()=>{ while(UI.stack.length) pop(); }); await settle(page);
    x = await post([{type:'image/png', name:'otra.png'}], '', '');
    await page.goto(x.url); await until(page, ()=>!!document.querySelector('#sheet.on [data-shto="t1"]'), null, 8000); await settle(page);
    await ev(page, ()=>document.querySelector('#sheet [data-shto="t1"]').click());
    check('share_into_task', await until(page, ()=>DB.attachments.filter(a=>a.taskId==='t1').length===2, null, 10000), await ev(page, ()=>DB.attachments.map(a=>a.taskId)));
    // A PDF: asked again as an image
    x = await post([{type:'application/pdf', name:'pagina.pdf'}], '', '');
    await page.goto(x.url); await until(page, ()=>!!document.querySelector('#toast.on'), null, 8000);
    check('share_pdf', /Solo se pueden recibir imágenes/.test(await toastText(page)) && await ev(page, ()=>!document.querySelector('#sheet.on')), await toastText(page));
    // Back to the usual screen
    await ev(page, ()=>{ DB.settings.eink=false; save(); applyTheme(); });
    check('eink_off', await ev(page, ()=>!document.documentElement.classList.contains('eink')&&!RM.matches));
    await ctx.close();
  }catch(e){ fails.push('exception'); errors.push(String(e&&e.stack||e)); }
  console.log(JSON.stringify({r, fails, errors}, null, 1));
  await browser.close(); srv.close(); process.exit(fails.length||errors.length?1:0);
})();
