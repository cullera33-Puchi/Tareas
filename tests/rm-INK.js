require('./lib/out.js'); // outputs (screenshots, downloads) go to tests/out
// Enric, 29 November (Boox Note Air4 C): the e-ink setting, notes from the Boox as PDF (v0.42.0: «Importar PDF» into a project note, and a PDF
// shared from another app), the pages written with the old editor (gone in v0.42.0) still shown, «Acta con Claude», the actions pasted back with
// their Responsable, and what another app shares with Tareas (share target of the manifest, through the real service worker).
// Port 8839. Screenshots in tests/out/INK.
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
  voiceNotes:[], attachments:[], subtasks:[], projectNotes:[], contacts:[{id:'c-jorge', name:'Jorge', email:null, phone:null, created:T0, modified:T0}], settings:{tipsSeen:true} });
const toastText = page => ev(page, ()=>document.querySelector('#toast.on #toastText')?.textContent||'');
// A PDF of two A4 pages, each with a line drawn on it (as Boox Notes exports a handwritten page)
function pdfBytes(){ const objs=['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>'];
  const page=c=>'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents '+c+' 0 R >>', stream=t=>'<< /Length '+t.length+' >>\nstream\n'+t+'\nendstream';
  objs.push(page(4), stream('q 6 w 60 760 m 420 700 l S Q'), page(6), stream('q 6 w 60 400 m 420 380 l S Q'));
  let out='%PDF-1.4\n'; const off=[]; objs.forEach((o,i)=>{ off.push(out.length); out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'; });
  const x=out.length; out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+off.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';
  return Buffer.from(out, 'latin1'); }
const PDF = pdfBytes();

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
    /* 2. v0.42.0: no handwriting editor; a page written with it before still shows and opens as an image */
    await ev(page, async ()=>{ const s=[{t:'pen', c:'#000000', p:[100,100,0.5, 300,140,0.5, 500,200,0.5]}], blob=new Blob([inkSVG(s)], {type:INK_MIME}), id='old-page';
      await FS.putFile(id, blob, {pending:false}); DB.attachments.push({id, taskId:'t1', kind:'photo', path:null, mime:INK_MIME, size:blob.size, width:INK_W, height:INK_H, durationMs:null, created:'2026-11-29T09:00:00.000Z', modified:'2026-11-29T09:00:00.000Z'}); save(); });
    await ev(page, ()=>{ switchTab('tareas'); openDetail('t1'); }); await settle(page);
    await until(page, ()=>!!document.querySelector('.pushed-screen .att-ph.inkp img[src]'), null, 8000);
    x = await ev(page, ()=>({editor:!!document.querySelector('[data-act=attInk]'), tile:!!document.querySelector('.pushed-screen .att-ph.inkp img[src]'), acta:!!document.querySelector('.pushed-screen [data-act=inkClaude]')}));
    check('no_editor', !x.editor && x.tile && x.acta, x);
    await ev(page, ()=>document.querySelector('.pushed-screen .att-ph.inkp').click()); await settle(page);
    check('old_page_viewer', await until(page, ()=>!!document.querySelector('.viewer'), null, 5000) && await ev(page, ()=>typeof inkSheet==='undefined'));
    await ev(page, ()=>closeViewer(true)); await ev(page, ()=>{ while(UI.stack.length) pop(); }); await settle(page);
    /* 3. Importar PDF in a project's notes */
    await ev(page, ()=>{ switchTab('proyectos'); push('project', 'p1'); }); await settle(page);
    await ev(page, ()=>setProjTab('p1','notes')); await settle(page);
    x = await ev(page, ()=>({pdf:!!document.querySelector('.pushed-screen [data-act=importPdf]'), ink:!!document.querySelector('[data-act=newInkNote]')}));
    check('import_button', x.pdf && !x.ink, x);
    await shot(page, 'm3-notas');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), ev(page, ()=>document.querySelector('.pushed-screen [data-act=importPdf]').click())]);
    await chooser.setFiles({name:'Comité 30 nov.pdf', mimeType:'application/pdf', buffer:PDF});
    const imported = await until(page, ()=>{ const n=DB.projectNotes.find(o=>o.title==='Comité 30 nov'); return !!n && DB.attachments.filter(a=>a.taskId===n.id).length===2 && !!document.querySelector('.screen .nink img[src]'); }, null, 30000);
    const nid = await ev(page, ()=>{ const n=DB.projectNotes.find(o=>o.title==='Comité 30 nov'); return n&&n.id; });
    x = await ev(page, id=>{ const ps=DB.attachments.filter(a=>a.taskId===id), n=noteRec(id);
      return {pages:ps.map(a=>a.mime+' '+a.width+'x'+a.height), order:ps.map(a=>a.created).join()===ps.map(a=>a.created).sort().join(), tiles:document.querySelectorAll('.screen .nink[data-note="'+id+'"] .att-ph').length,
        prev:notePreview(n).prev, top:(UI.stack[UI.stack.length-1]||{}).kind, project:n.projectId, toast:document.querySelector('#toast.on #toastText')?.textContent||''}; }, nid);
    await shot(page, 'm3-pdf-importado');
    check('pdf_import', imported && x.pages.length===2 && x.pages.every(p=>/^image\/jpeg \d+x\d+$/.test(p)) && x.order && x.tiles===2 && x.prev==='2 páginas' && x.top==='note' && x.project==='p1' && /2 páginas importadas/.test(x.toast), x);
    // The page drawn: dark marks on a white page, about 2048 px on its long side
    x = await ev(page, async id=>{ const a=DB.attachments.filter(o=>o.taskId===id)[0], f=await attFile(a), b=await createImageBitmap(f), c=document.createElement('canvas'); c.width=b.width; c.height=b.height;
      const g=c.getContext('2d'); g.drawImage(b,0,0); const d=g.getImageData(0,0,c.width,c.height).data; let dark=0, white=0; for(let i=0;i<d.length;i+=4){ const v=d[i]+d[i+1]+d[i+2]; if(v<200) dark++; else if(v>740) white++; }
      return {w:b.width, h:b.height, dark, white, px:d.length/4}; }, nid);
    check('pdf_render', Math.max(x.w, x.h)>=2000 && x.dark>500 && x.white>x.px*0.9, x);
    /* 4. Acta con Claude from the note */
    await ev(page, ()=>{ window.__sh=null; navigator.canShare=()=>true; navigator.share=async o=>{ window.__sh={n:o.files.length, type:o.files[0]&&o.files[0].type, text:o.text}; };
      try{ Object.defineProperty(navigator, 'clipboard', {value:{writeText:async t=>{ window.__clip=t; }}, configurable:true}); }catch(e){} });
    await ev(page, id=>document.querySelector('.screen .nink[data-note="'+id+'"] [data-act=inkClaude]').click(), nid);
    await until(page, ()=>!!window.__sh, null, 8000);
    x = await ev(page, ()=>window.__sh);
    check('acta_share', x && x.n===2 && x.type==='image/jpeg' && /Reunión: Comité 30 nov/.test(x.text) && /Proyecto: Comité FLC/.test(x.text) && /«Tareas»/.test(x.text) && /Acción \(Responsable\) día/.test(x.text), x);
    // The actions pasted back: the name in brackets is the Responsable
    x = await ev(page, ()=>{ const ids=addMany(['Enviar la propuesta revisada (Jorge) viernes', 'Revisar el SII (urgente)', 'Revisar el cuadro (Excel)'], {date:null, projectId:'p1', priority:'none'}); return ids.map(id=>{ const t=task(id); return {title:t.title, who:t.responsible||null, date:!!t.date}; }); });
    check('acta_lines', x[0].title==='Enviar la propuesta revisada' && x[0].who==='Jorge' && x[0].date && x[1].title==='Revisar el SII (urgente)' && !x[1].who && x[2].title==='Revisar el cuadro (Excel)' && !x[2].who && await ev(page, ()=>DB.contacts.length===1), x); // v0.43.0: only a known person; no contact is made
    // Deleting the note takes its pages; Deshacer brings them back
    await ev(page, id=>deleteNote(id), nid); await settle(page);
    x = {gone:await ev(page, id=>!noteRec(id)&&!DB.attachments.some(a=>a.taskId===id), nid), saved:await ev(page, id=>{ const d=JSON.parse(localStorage.getItem('tareas-v1')); return !d.projectNotes.some(n=>n.id===id)&&!d.attachments.some(a=>a.taskId===id); }, nid)}; // v0.42.0: the deletion is saved at once
    await ev(page, ()=>document.querySelector('#toastBtn').click()); await settle(page);
    x.back = await ev(page, id=>!!noteRec(id)&&DB.attachments.filter(a=>a.taskId===id).length===2, nid);
    check('note_delete_pages', x.gone && x.saved && x.back, x);
    await ev(page, ()=>{ while(UI.stack.length) pop(); switchTab('tareas'); }); await settle(page);
    /* 5. Shared from another app, through the service worker */
    await ev(page, ()=>navigator.serviceWorker.ready.then(()=>true));
    await page.reload(); await until(page, ()=>!!navigator.serviceWorker.controller&&typeof DB!=='undefined'); await settle(page);
    const post = (files, title, text) => ev(page, async ([files, title, text])=>{ const fd=new FormData(); if(title) fd.append('title', title); if(text) fd.append('text', text);
      for(const f of files){ let blob; if(f.type==='image/png'){ const c=document.createElement('canvas'); c.width=300; c.height=200; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,300,200); g.fillStyle='#000'; g.fillRect(20,20,200,10); blob=await new Promise(r=>c.toBlob(r,'image/png')); }
        else if(f.b64){ blob=new Blob([Uint8Array.from(atob(f.b64), ch=>ch.charCodeAt(0))], {type:f.type}); } else blob=new Blob(['x'], {type:f.type});
        fd.append('files', new File([blob], f.name, {type:f.type})); }
      const res=await fetch('./?share-target', {method:'POST', body:fd}); return {url:res.url, redirected:res.redirected}; }, [files, title, text]);
    x = await post([{type:'image/png', name:'pagina.png'}], 'Acta del comité', 'Puntos: uno');
    check('share_redirect', /\?shared=[a-z0-9]+$/.test(x.url), x); // the service worker's redirect, followed by fetch
    await page.goto(x.url); await until(page, ()=>!!document.querySelector('#sheet.on [data-role=shtitle]'), null, 8000); await settle(page);
    x = await ev(page, ()=>({h:document.querySelector('#sheet h2').textContent, title:document.querySelector('#sheet [data-role=shtitle]').value, list:[...document.querySelectorAll('#sheet [data-shto]')].map(b=>b.dataset.shto), url:location.search}));
    await shot(page, 'm5-recibida');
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
    // A PDF from Boox Notes: the project for its note
    x = await post([{type:'application/pdf', name:'Steering 1 dic.pdf', b64:PDF.toString('base64')}], '', '');
    await page.goto(x.url); await until(page, ()=>!!document.querySelector('#sheet.on [data-pdfto="p1"]'), null, 8000); await settle(page);
    x = await ev(page, ()=>({h:document.querySelector('#sheet h2').textContent, hint:document.querySelector('#sheet .hint').textContent}));
    await shot(page, 'm5-pdf-recibido');
    await ev(page, ()=>document.querySelector('#sheet [data-pdfto="p1"]').click());
    const sharedPdf = await until(page, ()=>{ const n=DB.projectNotes.find(o=>o.title==='Steering 1 dic'); return !!n && n.projectId==='p1' && DB.attachments.filter(a=>a.taskId===n.id).length===2; }, null, 30000);
    check('share_pdf', sharedPdf && x.h==='Importar notas' && /Steering 1 dic/.test(x.hint), x);
    // Another kind of file: only images and PDF
    x = await post([{type:'application/zip', name:'nota.note'}], '', '');
    await page.goto(x.url); await until(page, ()=>!!document.querySelector('#toast.on'), null, 8000);
    check('share_other', /Solo se pueden recibir imágenes y PDF/.test(await toastText(page)) && await ev(page, ()=>!document.querySelector('#sheet.on')), await toastText(page));
    // Back to the usual screen
    await ev(page, ()=>{ DB.settings.eink=false; save(); applyTheme(); });
    check('eink_off', await ev(page, ()=>!document.documentElement.classList.contains('eink')&&!RM.matches));
    await ctx.close();
  }catch(e){ fails.push('exception'); errors.push(String(e&&e.stack||e)); }
  console.log(JSON.stringify({r, fails, errors}, null, 1));
  await browser.close(); srv.close(); process.exit(fails.length||errors.length?1:0);
})();
