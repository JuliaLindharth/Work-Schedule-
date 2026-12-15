'use strict';
// Browser controller for workbook loading, schedule editing, and exports.
(function(){
  const E = window.VagtEngine;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Keep the loaded workbook, parsed data, and editable schedule together.
  const S = { wb: null, rows: null, mailRows: null, parsed: null, plan: null, seed: 1 };

  function toast(t){ const el=$('toast'); el.textContent=t; el.classList.add('on'); clearTimeout(toast.h); toast.h=setTimeout(()=>el.classList.remove('on'),2200); }
  function showErr(m){ const e=$('loadErr'); e.hidden=!m; e.textContent=m||''; }
  const fmt = (iso) => iso.slice(8,10)+'-'+iso.slice(5,7)+'-'+iso.slice(0,4);

  // ---------- loading ----------
  function build(rows, mailRows, keepSeed){
    try{
      showErr('');
      S.rows=rows; S.mailRows=mailRows;
      S.parsed = E.parseAvailability(rows, mailRows);
      if(!keepSeed) S.seed=1;
      generate();
      $('settings').hidden=false;
      $('result').hidden=false;
      $('exports').hidden=false;
    }catch(e){ showErr(e.message); }
  }
  function generate(){
    const res = E.schedule(S.parsed, { seed: S.seed });
    S.plan = res.assignments;
    render();
  }
  // S.wb is the list of sheets from read-excel-file: [{ sheet: 'Navn', data: [[cell, ...], ...] }, ...]
  function sheetRows(name){ const s=S.wb.find(x=>x.sheet===name); return s ? s.data : []; }
  async function loadFile(file){
    try{
      if(!/\.xlsx$/i.test(file.name)) throw new Error('Vælg en .xlsx-fil. I Google Sheets: Filer → Download → Microsoft Excel (.xlsx).');
      // Avoid worker restrictions when the app is opened directly from disk.
      S.wb = await readXlsxFile(file, { worker: false });
      const names = S.wb.map(s=>s.sheet);
      if(!names.length) throw new Error('Filen har ingen faner.');
      const mail = names.find(n=>/mail/i.test(n)) || '';
      // Prefer the sheet containing the Dato header, otherwise use the first non-email sheet.
      const avail = names.find(n=>n!==mail && sheetRows(n).some(r=>r.some(c=>String(c==null?'':c).trim().toLowerCase()==='dato'))) || names[0];
      fillSelect($('tabAvail'), names, avail);
      fillSelect($('tabMail'), ['(ingen)'].concat(names), mail || '(ingen)');
      $('tabs').hidden=false;
      fromTabs();
    }catch(e){ showErr('Kunne ikke læse filen: '+e.message); }
  }
  function fillSelect(sel, list, val){ sel.innerHTML=list.map(n=>'<option'+(n===val?' selected':'')+'>'+esc(n)+'</option>').join(''); }
  function fromTabs(){
    const a=$('tabAvail').value, m=$('tabMail').value;
    build(sheetRows(a), m==='(ingen)'?null:sheetRows(m));
  }
  // ---------- render ----------
  function render(){
    const sum = E.recompute(S.parsed, S.plan);
    const P = S.parsed.people;
    $('rangeLbl').textContent = fmt(S.plan[0].date)+' til '+fmt(S.plan[S.plan.length-1].date)+' · '+S.plan.length+' dage';

    // issues
    const iss = sum.issues;
    $('issues').innerHTML = (iss.length ? iss : [{level:'ok',text:'Alle dage er dækket som ønsket.'}])
      .concat(S.parsed.warnings.map(w=>({level:'warn',text:w})))
      .map(i=>'<li class="'+i.level+'">'+esc(i.text)+'</li>').join('');

    // people
    const vals = Object.values(sum.counts), max = Math.max(1, ...vals);
    const total = S.plan.reduce((s,o)=>s+o.people.length,0);
    const avg = total / P.length;
    $('people').innerHTML = '<h3>Vagter pr. person</h3>' + P.map(p=>{
      const c=sum.counts[p.name], av=sum.availDays[p.name];
      return '<div class="person"><span class="nm">'+esc(p.name)+'</span><span class="ct">'+c+'</span>'
        +'<div class="bar" aria-hidden="true"><i style="width:'+(c/max*100)+'%"></i><b style="left:'+(avg/max*100)+'%" title="gennemsnit"></b></div>'
        +'<div class="meta"><span>Kan '+av+' dage</span><span>'+(p.email?esc(p.email):'<em>mangler email</em>')+'</span></div></div>';
    }).join('') + '<p class="muted small">Stregen viser gennemsnittet ('+avg.toFixed(1).replace('.',',')+' vagter).</p>';

    // rows
    $('rows').innerHTML = S.plan.map((o,i)=>{
      const we = o.dow===0||o.dow===6;
      const chips = o.people.map(n=>'<span class="chip'+(o.available.includes(n)?'':' bad')+'">'+esc(n)
        +'<button type="button" data-rm="'+i+'" data-n="'+esc(n)+'" aria-label="Fjern '+esc(n)+'">&times;</button></span>').join('');
      const rest = P.filter(p=>!o.people.includes(p.name));
      const can = rest.filter(p=>o.available.includes(p.name)), cant = rest.filter(p=>!o.available.includes(p.name));
      const sel = rest.length ? '<select class="addsel" data-add="'+i+'" aria-label="Tilføj person til '+fmt(o.date)+'"><option value="">+ Tilføj</option>'
        +(can.length?'<optgroup label="Kan">'+can.map(p=>'<option>'+esc(p.name)+'</option>').join('')+'</optgroup>':'')
        +(cant.length?'<optgroup label="Har sagt nej">'+cant.map(p=>'<option>'+esc(p.name)+'</option>').join('')+'</optgroup>':'')
        +'</select>' : '';
      const need = '<select data-need="'+i+'" aria-label="Antal på vagt">'+[1,2,3,4].map(n=>'<option'+(n===o.need?' selected':'')+'>'+n+'</option>').join('')+'</select>';
      return '<tr class="'+(we?'we ':'')+(o.people.length?'':'empty')+'"><td class="d">'+fmt(o.date)+'<span>'+o.weekday.slice(0,3)+'</span></td>'
        +'<td class="n">'+need+'</td><td><div class="chips">'+chips+(o.people.length?'':'<span class="none">Ingen på vagt</span>')+sel+'</div></td></tr>';
    }).join('');
  }

  // ---------- edits ----------
  // Delegate events because the editable rows are rebuilt after each change.
  $('rows').addEventListener('click', (e)=>{
    const b=e.target.closest('[data-rm]'); if(!b) return;
    const o=S.plan[+b.dataset.rm]; o.people=o.people.filter(n=>n!==b.dataset.n); render();
  });
  $('rows').addEventListener('change', (e)=>{
    const t=e.target;
    if(t.dataset.add!==undefined){ if(t.value){ S.plan[+t.dataset.add].people.push(t.value); render(); } }
    else if(t.dataset.need!==undefined){
      const i=+t.dataset.need, n=+t.value; S.plan[i].need=n; S.parsed.days[i].need=n; render();
    }
  });
  $('regen').onclick=()=>{ S.seed++; generate(); toast('Ny fordeling lavet'); };
  $('tabAvail').onchange=fromTabs; $('tabMail').onchange=fromTabs;
  $('file').onchange=(e)=>{ const f=e.target.files[0]; if(f) loadFile(f); };
  const drop=$('drop');
  ['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,(e)=>{e.preventDefault();drop.classList.add('over');}));
  ['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,(e)=>{e.preventDefault();drop.classList.remove('over');}));
  drop.addEventListener('drop',(e)=>{ const f=e.dataTransfer.files[0]; if(f) loadFile(f); });

  // ---------- export ----------
  const names = (o)=>o.people.join(' & ');
  function download(name, text, type){
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type})); a.download=name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  $('dlIcs').onclick=()=>{ const r=E.toIcs(S.plan, S.parsed.people, { start:$('tStart').value||'14:00', end:$('tEnd').value||'21:00' }); download('vagtplan.ics',r.text,'text/calendar'); toast(r.n+' vagter i filen'); };
  $('dlCsv').onclick=()=>{
    const q=(s)=>'"'+String(s).replace(/"/g,'""')+'"';
    const lines=['Dato;Ugedag;Antal;På vagt;Emails'].concat(S.plan.map(o=>{
      const em=o.people.map(n=>(S.parsed.people.find(p=>p.name===n)||{}).email||'').filter(Boolean).join(', ');
      return [fmt(o.date),o.weekday,o.people.length,q(names(o)),q(em)].join(';');
    }));
    download('vagtplan.csv','\ufeff'+lines.join('\r\n'),'text/csv'); toast('CSV hentet');
  };
  $('cpText').onclick=()=>{
    const t=S.plan.map(o=>fmt(o.date)+' '+o.weekday+': '+(names(o)||'(ingen)')).join('\n');
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Kopieret'),()=>{
      const ta=document.createElement('textarea'); ta.value=t; document.body.appendChild(ta); ta.select();
      try{document.execCommand('copy');toast('Kopieret');}catch(e){toast('Kunne ikke kopiere');} ta.remove();
    });
  };

  window.__vagt = { S }; // used by the browser test
})();
