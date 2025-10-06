// index.tsx — Single-file App (Canvas-freundlich: Default-Export, kein createRoot)
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Pencil, Trophy, LockKeyhole, LogIn, X, CheckCircle2, Sparkles, Eye, EyeOff } from "lucide-react";

// ------- Types
type DailyEntry = { id:string; date:string; steps:number; pushups:number; pullups:number; note?:string };
type Achievement = { id:string; title:string; description:string; unlockedAt:string };

// ------- Storage & theme
const LS_ENTRIES = "mq.entries.v1"; const LS_ACH = "mq.achievements.v1"; const SS_AUTH = "mq.auth.session";
const COMIC = { cream:'#F3E5AB', blue:'#009DE0', yellow:'#FFD800', green:'#008C8C', dark:'#2C2A29' } as const;

// ------- Utils
const readEntries=():DailyEntry[]=>{ try{const r=localStorage.getItem(LS_ENTRIES); return r? JSON.parse(r):[];}catch{return[]}};
const writeEntries=(v:DailyEntry[])=> localStorage.setItem(LS_ENTRIES, JSON.stringify(v));
const readAchievements=():Achievement[]=>{ try{const r=localStorage.getItem(LS_ACH); return r? JSON.parse(r):[];}catch{return[]}};
const writeAchievements=(v:Achievement[])=> localStorage.setItem(LS_ACH, JSON.stringify(v));
const uid=()=> Math.random().toString(36).slice(2)+Date.now().toString(36);
const isoToday=()=> new Date().toISOString().slice(0,10);
const fmt=(n:number)=> new Intl.NumberFormat('de-DE').format(n);
const total=(arr:DailyEntry[],k: keyof Pick<DailyEntry,'steps'|'pushups'|'pullups'>)=> arr.reduce((s,e)=> s+(e[k]||0),0);
const weekRange=(d=new Date())=>{const x=new Date(d); const day=(x.getDay()+6)%7; const mon=new Date(x); mon.setDate(x.getDate()-day); mon.setHours(0,0,0,0); const sun=new Date(mon); sun.setDate(mon.getDate()+6); sun.setHours(23,59,59,999); return{mon,sun}};
const inWeek=(iso:string, ref=new Date())=>{ const t=new Date(iso); const {mon,sun}=weekRange(ref); return t>=mon && t<=sun; };
const calcStreak=(entries:DailyEntry[])=>{ const set=new Set(entries.map(e=>e.date)); let s=0; let c=new Date(); while(true){ const iso=c.toISOString().slice(0,10); if(set.has(iso)){ s++; c.setDate(c.getDate()-1);} else break;} return s; };

// ------- Export/Import helpers
const toCSV=(rows:DailyEntry[])=>{
  const header=['date','steps','pushups','pullups','note'];
  const escape=(v:string)=> '"'+v.replaceAll('"','""')+'"';
  const lines=[header.join(',')].concat(
    rows.map(r=>[
      r.date,
      String(r.steps||0),
      String(r.pushups||0),
      String(r.pullups||0),
      r.note? escape(r.note):''
    ].join(','))
  );
  return lines.join('\n');
};

const fromCSV=(csv:string):DailyEntry[]=>{
  const lines=csv.trim().split(/\r?\n/);
  if(lines.length<=1) return [];
  const header=lines[0].split(',').map(s=>s.trim().toLowerCase());
  const idx=(k:string)=> header.indexOf(k);
  const out:DailyEntry[]=[];
  for(let i=1;i<lines.length;i++){
    const raw=lines[i];
    if(!raw.trim()) continue;
    // simple CSV split (unterstützt Quotes um Note)
    const parts=[] as string[];
    let cur='', q=false; for(const ch of raw){ if(ch==='"'){ q=!q; continue;} if(ch===',' && !q){ parts.push(cur); cur=''; } else { cur+=ch; } } parts.push(cur);
    const date=parts[idx('date')]?.trim();
    const steps=Number(parts[idx('steps')]||0);
    const pushups=Number(parts[idx('pushups')]||0);
    const pullups=Number(parts[idx('pullups')]||0);
    const note=(parts[idx('note')]||'').replaceAll('""','"');
    if(!date || Number.isNaN(steps) || Number.isNaN(pushups) || Number.isNaN(pullups)) continue;
    out.push({ id: uid(), date, steps, pushups, pullups, note });
  }
  return out;
};

const download=(filename:string, text:string)=>{
  const blob=new Blob([text],{type:'text/plain;charset=utf-8'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename; a.click(); URL.revokeObjectURL(a.href);
};

const mergeByDate=(existing:DailyEntry[], incoming:DailyEntry[])=>{
  const map=new Map(existing.map(e=>[e.date,e] as const));
  for(const r of incoming){ map.set(r.date, {...r, id: map.get(r.date)?.id || uid()}); }
  return Array.from(map.values()).sort((a,b)=> a.date.localeCompare(b.date));
};

// ------- Achievements
const ACH_RULES = [
  { id:'streak7', title:'7-Tage-Streak', description:'7 Tage in Folge geloggt. Pow!', test:(e:DailyEntry[])=> calcStreak(e)>=7 },
  { id:'steps200k', title:'200k-Schritte-Club', description:'200.000 Schritte insgesamt. BAM!', test:(e:DailyEntry[])=> total(e,'steps')>=200_000 },
  { id:'pushups1000', title:'1000-Liegestütze-Meister', description:'1.000 Liegestütze gesammelt. Kaboom!', test:(e:DailyEntry[])=> total(e,'pushups')>=1_000 },
] as const;

// ------- Fonts
const useInjectFonts=()=>{ useEffect(()=>{ const l1=document.createElement('link'); l1.rel='preconnect'; l1.href='https://fonts.googleapis.com'; const l2=document.createElement('link'); l2.rel='preconnect'; l2.href='https://fonts.gstatic.com'; (l2 as any).crossOrigin='anonymous'; const l3=document.createElement('link'); l3.rel='stylesheet'; l3.href='https://fonts.googleapis.com/css2?family=Bangers&family=Inter:wght@400;600;800&display=swap'; document.head.append(l1,l2,l3); return()=>{l1.remove();l2.remove();l3.remove();}; },[]) };

// ------- App
const App:React.FC=()=>{
  const [entries,setEntries]=useState<DailyEntry[]>(()=>readEntries());
  const [achs,setAchs]=useState<Achievement[]>(()=>readAchievements());
  const [auth,setAuth]=useState<boolean>(()=> sessionStorage.getItem(SS_AUTH)==='1');
  const [showForm,setShowForm]=useState(false); const [editing,setEditing]=useState<DailyEntry|null>(null);
  const [coachLine,setCoachLine]=useState(''); const [showPwd,setShowPwd]=useState(false); const def=useRef<(()=>void)|null>(null);
  const [popup,setPopup]=useState<{open:boolean;items:Achievement[]}>({open:false,items:[]});
  const [confirmClear,setConfirmClear]=useState(false); const [confirmDeleteId,setConfirmDeleteId]=useState<string|null>(null);
  // Export/Import state
  const fileRef=useRef<HTMLInputElement|null>(null);
  const [pendingImport,setPendingImport]=useState<DailyEntry[]|null>(null);

  useEffect(()=> writeEntries(entries),[entries]); useEffect(()=> writeAchievements(achs),[achs]);
  useEffect(()=>{ const now=new Date().toISOString(); const unlocked=new Set(achs.map(a=>a.id)); const next=[...achs]; const newly:Achievement[]=[]; ACH_RULES.forEach(r=>{ if(!unlocked.has(r.id)&&r.test(entries)){ const a:Achievement={id:r.id,title:r.title,description:r.description,unlockedAt:now}; next.push(a); newly.push(a);} }); if(next.length!==achs.length){ setAchs(next); if(newly.length) setPopup({open:true,items:newly}); } },[entries]);

  const latest=useMemo(()=> [...entries].sort((a,b)=> b.date.localeCompare(a.date))[0], [entries]);
  useEffect(()=>{ (async()=>{ if(!latest){ setCoachLine('Starte deine Heldengeschichte – erster Eintrag!'); return;} const line=await mockGetAIMotivation(latest); setCoachLine(line); })(); },[latest?.id]);

  const totals=useMemo(()=>({steps:total(entries,'steps'),pushups:total(entries,'pushups'),pullups:total(entries,'pullups')}),[entries]);
  const daysLogged=useMemo(()=> new Set(entries.map(e=>e.date)).size,[entries]);
  const avgs=useMemo(()=>({ steps:Math.round(totals.steps/Math.max(1,daysLogged)), pushups:Math.round(totals.pushups/Math.max(1,daysLogged)), pullups:Math.round(totals.pullups/Math.max(1,daysLogged)) }),[totals.steps,totals.pushups,totals.pullups,daysLogged]);
  const weekTotals=useMemo(()=>{ const now=new Date(); const w=entries.filter(e=> inWeek(e.date,now)); return{steps:total(w,'steps'),pushups:total(w,'pushups'),pullups:total(w,'pullups')}; },[entries]);
  const weekMax=useMemo(()=>{ const refs=Array.from({length:8},(_,i)=>{const d=new Date(); d.setDate(d.getDate()-7*i); return d;}); const sum=(r:Date,k:'steps'|'pushups'|'pullups')=> total(entries.filter(e=> inWeek(e.date,r)),k); return{ steps:Math.max(1,weekTotals.steps,...refs.map(r=>sum(r,'steps'))), pushups:Math.max(1,weekTotals.pushups,...refs.map(r=>sum(r,'pushups'))), pullups:Math.max(1,weekTotals.pullups,...refs.map(r=>sum(r,'pullups')))}; },[entries,weekTotals.steps,weekTotals.pushups,weekTotals.pullups]);

  const onDelete=(id:string)=> setEntries(p=> p.filter(e=> e.id!==id));
  const onSave=(entry:DailyEntry,isEdit=false)=> setEntries(p=>{ const c=[...p]; if(isEdit){ const i=c.findIndex(e=> e.id===entry.id); if(i>=0) c[i]=entry; } else c.push(entry); return c; });
  const handleAuthed=()=>{ sessionStorage.setItem(SS_AUTH,'1'); setAuth(true); const fn=def.current; def.current=null; fn?.(); };

  // Sanity & extra tests (nicht entfernen)
  useEffect(()=>{ try{ const t=isoToday(); const y=new Date(Date.now()-86400000).toISOString().slice(0,10); console.assert(calcStreak([{id:'1',date:t,steps:1,pushups:0,pullups:0}])===1,'streak today'); console.assert(calcStreak([{id:'1',date:t,steps:0,pushups:0,pullups:0},{id:'2',date:y,steps:0,pushups:0,pullups:0}])>=2,'streak 2'); console.assert(total([{id:'1',date:'2020-01-01',steps:3,pushups:0,pullups:0}], 'steps')===3,'total steps'); console.assert(inWeek(t)===true,'today in week'); const avgTestEntries:DailyEntry[]=[{id:'a',date:'2024-01-01',steps:10,pushups:0,pullups:0},{id:'b',date:'2024-01-02',steps:30,pushups:0,pullups:0}]; const avgSteps=Math.round(total(avgTestEntries,'steps')/new Set(avgTestEntries.map(e=>e.date)).size); console.assert(avgSteps===20,'avg steps 20'); console.assert(typeof AuthBadge === 'function','AuthBadge vorhanden'); // CSV roundtrip
      const rtt:DailyEntry[]=[{id:'x',date:'2024-01-03',steps:5,pushups:2,pullups:1,note:'hi "quote"'}]; const back=fromCSV(toCSV(rtt)); console.assert(back.length===1 && back[0].date==='2024-01-03','csv roundtrip ok'); }catch{} },[]);

  return (
    <Shell>
      <header className="mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl" style={{fontFamily:'Bangers, cursive'}}>Motionvation <span className="text-[#009DE0]">Quest</span></h1>
            <p className="mt-1 text-sm font-semibold tracking-wide uppercase">Werde Held deiner eigenen Fitness-Saga.</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Export/Import */}
            <button type="button" onClick={()=>download('motionvation-entries.json', JSON.stringify(entries,null,2))} className="hidden sm:inline-flex items-center gap-2 border-4 border-[#2C2A29] bg-white rounded-xl px-3 py-2 shadow-[6px_6px_0px_#2C2A29]">Export JSON</button>
            <button type="button" onClick={()=>download('motionvation-entries.csv', toCSV(entries))} className="hidden sm:inline-flex items-center gap-2 border-4 border-[#2C2A29] bg-white rounded-xl px-3 py-2 shadow-[6px_6px_0px_#2C2A29]">Export CSV</button>
            <button type="button" onClick={()=>fileRef.current?.click()} className="hidden sm:inline-flex items-center gap-2 border-4 border-[#2C2A29] bg-white rounded-xl px-3 py-2 shadow-[6px_6px_0px_#2C2A29]">Import</button>
            <AuthBadge auth={auth} onClick={()=>{ if(auth){ sessionStorage.removeItem(SS_AUTH); setAuth(false);} else setShowPwd(true); }}/>
            <button type="button" onClick={()=> setConfirmClear(true)} className="inline-flex items-center gap-2 border-4 border-[#2C2A29] bg-[#FFD800] text-[#2C2A29] rounded-xl px-4 py-2 shadow-[6px_6px_0px_#2C2A29]"><Trash2 className="w-5 h-5"/>Alles löschen</button>
            <button type="button" onClick={()=>{ if(auth){ setEditing(null); setShowForm(true);} else { def.current=()=>{ setEditing(null); setShowForm(true);}; setShowPwd(true);} }} className="inline-flex items-center gap-2 border-4 border-[#2C2A29] bg-[#009DE0] text-white rounded-xl px-4 py-2 shadow-[6px_6px_0px_#2C2A29]"><Plus className="w-5 h-5"/>Tagesmission</button>
          </div>
        </div>
      </header>

      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <Panel tone="blue" title="Helden-Dashboard" actions={<BadgeShelf achievements={achs}/> }>
          <div className="grid gap-3">
            <Progress label="Schritte (Woche)" value={weekTotals.steps} max={weekMax.steps} color={COMIC.yellow}/>
            <Progress label="Liegestütze (Woche)" value={weekTotals.pushups} max={weekMax.pushups} color={COMIC.green}/>
            <Progress label="Klimmzüge (Woche)" value={weekTotals.pullups} max={weekMax.pullups} color={COMIC.yellow}/>
          </div>
          <div className="mt-3 text-sm font-bold">Aktuelle Streak: {calcStreak(entries)} Tag{calcStreak(entries)===1?'':'e'}</div>
          <div className="mt-4">
            <div className="text-sm font-extrabold mb-1 tracking-wide">Gesamt</div>
            <div className="grid grid-cols-3 gap-2">
              <DashStat title="Schritte" value={totals.steps} tone="yellow"/>
              <DashStat title="Liegestütze" value={totals.pushups} tone="green"/>
              <DashStat title="Klimmzüge" value={totals.pullups} tone="yellow"/>
            </div>
          </div>
          <div className="mt-3">
            <div className="text-sm font-extrabold mb-1 tracking-wide">Ø pro Tag</div>
            <div className="grid grid-cols-3 gap-2">
              <DashStat title="Schritte" value={avgs.steps} tone="yellow"/>
              <DashStat title="Liegestütze" value={avgs.pushups} tone="green"/>
              <DashStat title="Klimmzüge" value={avgs.pullups} tone="yellow"/>
            </div>
            <div className="text-xs opacity-80 mt-1">Basis: {daysLogged} geloggte Tag{daysLogged===1?'':'e'}</div>
          </div>
        </Panel>
        <Panel tone="yellow" title="Errungenschaften"><AchievementsList achievements={achs}/></Panel>
        <Panel tone="green" title="Motivation"><CoachKO text={coachLine}/><DailyMotivation/></Panel>
      </div>

      <Panel title="Quest-Chronik (Logbuch)" tone="cream">
        {entries.length===0? <EmptyLog/> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...entries].sort((a,b)=> b.date.localeCompare(a.date)).map(e=> (
              <TiltCard key={e.id}>
                <DailyEntryCard entry={e} canEdit={auth} onEdit={()=> auth? (setEditing(e), setShowForm(true)) : setShowPwd(true)} onDelete={()=> auth? setConfirmDeleteId(e.id) : setShowPwd(true)} onNeedAuth={()=> setShowPwd(true)} />
              </TiltCard>
            ))}
          </div>
        )}
      </Panel>

      {showForm && (
        <EntryModal initial={editing || { id:uid(), date:isoToday(), steps:0, pushups:0, pullups:0, note:'' }} onClose={()=>{ setShowForm(false); setEditing(null); }} onSubmit={(d)=>{ onSave(d, !!editing); setShowForm(false); setEditing(null); }} requireAuth={!auth} onRequestLogin={()=> setShowPwd(true)} />
      )}
      {showPwd && (<PasswordModal onClose={()=>{ setShowPwd(false); def.current=null; }} onSuccess={()=>{ setShowPwd(false); handleAuthed(); }} />)}
      {confirmDeleteId && (<ConfirmModal message="Diesen Eintrag wirklich löschen?" confirmLabel="Ja, löschen" cancelLabel="Abbrechen" onCancel={()=> setConfirmDeleteId(null)} onConfirm={()=>{ if(confirmDeleteId) onDelete(confirmDeleteId); setConfirmDeleteId(null);} } />)}
      {popup.open && (<AchievementPopup items={popup.items} onClose={()=> setPopup({open:false,items:[]})} />)}
      {confirmClear && (<ConfirmModal message="Wirklich ALLES löschen? Deine Einträge und Errungenschaften werden lokal entfernt." confirmLabel="Ja, löschen" cancelLabel="Abbrechen" onCancel={()=> setConfirmClear(false)} onConfirm={()=>{ setConfirmClear(false); localStorage.removeItem(LS_ENTRIES); localStorage.removeItem(LS_ACH); setEntries([]); setAchs([]);} } />)}
      {/* hidden file input & import confirmation */}
      <input ref={fileRef} type="file" accept=".json,.csv" className="hidden" onChange={async (e)=>{
        const f=e.target.files?.[0]; if(!f) return; const text=await f.text();
        try{ const data=JSON.parse(text) as DailyEntry[]; if(Array.isArray(data)) { setPendingImport(data.map(d=> ({ id: uid(), ...d } as DailyEntry))); return; } }catch{}
        const csvRows=fromCSV(text); setPendingImport(csvRows);
        e.currentTarget.value='';
      }} />
      {pendingImport && (
        <ConfirmModal
          message={`Import gefunden: ${pendingImport.length} Einträge. Einträge mit gleichem Datum werden überschrieben. Fortfahren?`}
          confirmLabel="Import starten"
          cancelLabel="Abbrechen"
          onCancel={()=> setPendingImport(null)}
          onConfirm={()=>{ const merged=mergeByDate(entries, pendingImport); setEntries(merged); setPendingImport(null); }}
        />
      )}
    </Shell>
  );
};

// ------- Shell & UI
const Shell:React.FC<React.PropsWithChildren<{children:React.ReactNode}>>=({children})=>{ 
  useInjectFonts();
  // FIX: CSS-Variablen sauber typisieren (TS2353)
  const styleVars = {
    '--comic-cream': COMIC.cream,
    '--comic-blue': COMIC.blue,
    '--comic-yellow': COMIC.yellow,
    '--comic-green': COMIC.green,
    '--comic-dark': COMIC.dark,
  } as React.CSSProperties;

  return (
    <div
      className="min-h-screen w-full text-[var(--comic-dark)]"
      style={{
        ...styleVars,
        background: `radial-gradient(circle at 20px 20px, rgba(0,0,0,0.05) 1px, transparent 1px)`,
        backgroundSize: '14px 14px',
        backgroundColor: COMIC.cream,
        fontFamily: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">{children}</div>
    </div>
  ); 
};

const Panel:React.FC<React.PropsWithChildren<{title?:string;actions?:React.ReactNode;tone?:'blue'|'yellow'|'green'|'cream'}>>=({title,actions,tone='cream',children})=>{ const toneBg={blue:'bg-[#009DE0]',yellow:'bg-[#FFD800]',green:'bg-[#008C8C]',cream:'bg-[#F3E5AB]'}[tone]; const toneText=(tone==='blue'||tone==='green')? 'text-white':'text-[#2C2A29]'; return (<div className={`border-4 border-[#2C2A29] ${toneBg} ${toneText} shadow-[8px_8px_0px_#2C2A29] rounded-xl p-4`} style={{transition:'transform 120ms ease, box-shadow 120ms ease'}}><div className="flex items-center justify-between mb-2">{title? <h2 style={{fontFamily:'Bangers, cursive'}} className="text-2xl tracking-wide drop-shadow-[2px_2px_0_rgba(44,42,41,0.3)]">{title}</h2>:<div/>}<div className="flex gap-2">{actions}</div></div>{children}</div>); };

const Progress:React.FC<{label:string;value:number;max:number;color?:string}>=({label,value,max,color=COMIC.yellow})=>{ const pct=Math.max(0,Math.min(100,(value/Math.max(1,max))*100)); const [anim,setAnim]=useState(0); useEffect(()=>{ let raf=0; let s:number|null=null; const from=anim,to=pct; const step=(t:number)=>{ if(s===null) s=t; const p=Math.min(1,(t-s)/300); setAnim(from+(to-from)*p); if(p<1) raf=requestAnimationFrame(step); }; raf=requestAnimationFrame(step); return()=> cancelAnimationFrame(raf); },[pct]); return (<div className="mb-3"><div className="flex justify-between text-sm mb-1 font-semibold"><span>{label}</span><span>{fmt(value)}</span></div><div className="w-full h-6 border-4 border-[#2C2A29] bg-white rounded-lg overflow-hidden shadow-[4px_4px_0px_#2C2A29]"><div className="h-full" style={{width:`${anim}%`,backgroundColor:color,transition:'width 120ms ease'}}/></div></div>); };

const TiltCard:React.FC<React.PropsWithChildren<{className?:string}>>=({className,children})=>{ const ref=useRef<HTMLDivElement|null>(null); useEffect(()=>{ const el=ref.current; if(!el) return; const onMove=(e:MouseEvent)=>{ const r=el.getBoundingClientRect(); const cx=r.left+r.width/2; const cy=r.top+r.height/2; const dx=(e.clientX-cx)/r.width; const dy=(e.clientY-cy)/r.height; el.style.transform=`rotateX(${(-dy*4).toFixed(2)}deg) rotateY(${(dx*4).toFixed(2)}deg)`; }; const reset=()=>{ if(el) el.style.transform='rotateX(0) rotateY(0)'; }; el.addEventListener('mousemove',onMove); el.addEventListener('mouseleave',reset); return()=>{ el.removeEventListener('mousemove',onMove); el.removeEventListener('mouseleave',reset); }; },[]); return <div ref={ref} className={className} style={{transition:'transform 120ms ease'}}>{children}</div>; };

const EmptyLog:React.FC=()=> (<div className="flex items-center justify-center py-16 text-center"><div><Sparkles className="w-10 h-10 mx-auto mb-3"/><p className="font-semibold">Noch keine Einträge. Jeder Held beginnt mit Seite 1.</p><p className="text-sm opacity-80">Klicke oben auf <em>Tagesmission</em> und schreib Geschichte.</p></div></div>);

const CoachKO:React.FC<{text:string}>=({text})=>(<div className="mt-0 border-4 border-[#2C2A29] bg-white rounded-xl p-3 shadow-[6px_6px_0px_#2C2A29]"><div className="flex items-center gap-2"><div className="relative"><div className="w-12 h-12 rounded-full bg-[#FFD800] border-4 border-[#2C2A29] shadow-[4px_4px_0px_#2C2A29]"/><div className="absolute -bottom-1 -right-1 bg-[#009DE0] text-white text-[10px] font-black px-2 py-0.5 border-2 border-[#2C2A29] rounded">KO</div></div><div><div style={{fontFamily:'Bangers, cursive'}} className="text-xl leading-5">Coach K.O.</div><div className="text-sm font-semibold">{text}</div></div></div></div>);

const DailyMotivation:React.FC=()=>{ const today=isoToday(); const lines=useMemo(()=>["Dein Körper kann mehr als dein Kopf vermutet.","Mini-Schritt, Maxi-Effekt.","Konstanz schlägt Perfektion.","Atmen. Schultern tief. Weiter.","Eine Übung ist besser als keine Übung.","Du brauchst keinen perfekten Plan – nur den nächsten Schritt."],[]); const seed=Array.from(today).reduce((s,c)=> s+c.charCodeAt(0),0); const quote=lines[seed%lines.length]; return(<div className="mt-3 border-4 border-[#2C2A29] bg-white rounded-xl p-3 shadow-[6px_6px_0px_#2C2A29]"><div style={{fontFamily:'Bangers, cursive'}} className="text-xl mb-1">Tages-Motivation</div><div className="font-semibold">{quote}</div><div className="text-xs opacity-70 mt-1">(wechselt täglich)</div></div>); };

const BadgeShelf:React.FC<{achievements:Achievement[]}>=({achievements})=>{ const recent=[...achievements].sort((a,b)=> b.unlockedAt.localeCompare(a.unlockedAt)).slice(0,4); return(<div className="flex -space-x-2">{recent.map(a=>(<div key={a.id} title={a.title} className="w-8 h-8 rounded-full bg-white border-4 border-[#2C2A29] shadow-[4px_4px_0px_#2C2A29] flex items-center justify-center"><Trophy className="w-4 h-4"/></div>))}</div>); };

const AchievementsList:React.FC<{achievements:Achievement[]}>=({achievements})=>(<div className="grid gap-2">{ACH_RULES.map(r=>{ const u=achievements.find(a=>a.id===r.id); return(<div key={r.id} className={`flex items-center gap-3 border-4 border-[#2C2A29] rounded-xl px-3 py-2 shadow-[6px_6px_0px_#2C2A29] ${u?'bg-white':'bg-white opacity-60'}`}> <div className={`w-10 h-10 rounded-full border-4 border-[#2C2A29] flex items-center justify-center ${u?'bg-[#FFD800]':'bg-[#F3E5AB]'}`}>{u? <CheckCircle2 className="w-6 h-6"/> : <Trophy className="w-6 h-6"/>}</div><div><div className="font-extrabold">{r.title}</div><div className="text-sm">{r.description}</div></div><div className="ml-auto text-xs font-bold">{u? new Date(u.unlockedAt).toLocaleDateString():'gesperrt'}</div></div>); })}</div>);

const DailyEntryCard:React.FC<{entry:DailyEntry; canEdit?:boolean; onEdit?:()=>void; onDelete?:()=>void; onNeedAuth?:()=>void}>=({entry,canEdit,onEdit,onDelete,onNeedAuth})=>(<div className="border-4 border-[#2C2A29] bg-white rounded-xl p-4 shadow-[8px_8px_0px_#2C2A29] relative"><div className="flex items-start justify-between gap-2"><div><div style={{fontFamily:'Bangers, cursive'}} className="text-xl leading-5">{new Date(entry.date).toLocaleDateString()}</div>{entry.note&&<div className="text-sm opacity-80 mt-1">{entry.note}</div>}</div><div className="flex gap-1"><button type="button" onClick={canEdit? onEdit:onNeedAuth} className={`p-2 rounded-lg border-4 border-[#2C2A29] shadow-[4px_4px_0px_#2C2A29] ${canEdit?'bg-[#FFD800]':'bg-white opacity-60'}`} title={canEdit?'Bearbeiten':'Login erforderlich'}><Pencil className="w-4 h-4"/></button><button type="button" onClick={canEdit? onDelete:onNeedAuth} className={`p-2 rounded-lg border-4 border-[#2C2A29] shadow-[4px_4px_0px_#2C2A29] ${canEdit?'bg-[#009DE0] text-white':'bg-white opacity-60'}`} title={canEdit?'Löschen':'Login erforderlich'}><Trash2 className="w-4 h-4"/></button></div></div><div className="grid grid-cols-3 gap-2 mt-3"><Mini label="Schritte" value={entry.steps} tone="yellow"/><Mini label="Liegestütze" value={entry.pushups} tone="green"/><Mini label="Klimmzüge" value={entry.pullups} tone="yellow"/></div></div>);

const Mini:React.FC<{label:string;value:number;tone:'yellow'|'green'}>=({label,value,tone})=>(<div className={`border-4 border-[#2C2A29] rounded-lg px-2 py-2 text-center shadow-[4px_4px_0px_#2C2A29] ${tone==='yellow'?'bg-[#FFD800] text-[#2C2A29]':'bg-[#008C8C] text-white'}`}><div className="text-[10px] font-black uppercase tracking-wide opacity-80">{label}</div><div className="text-lg font-extrabold">{fmt(value)}</div></div>);
const DashStat:React.FC<{title:string;value:number;tone:'yellow'|'green'}>=({title,value,tone})=>(<div className={`border-4 border-[#2C2A29] rounded-xl px-3 py-3 text-center shadow-[6px_6px_0px_#2C2A29] bg-white`}><div className="text-xs font-black uppercase tracking-wide opacity-80">{title}</div><div className={`text-2xl font-extrabold ${tone==='green'?'text-[#008C8C]':'text-[#2C2A29]'}`}>{fmt(value)}</div></div>);

// Neue Komponente: AuthBadge
const AuthBadge: React.FC<{ auth: boolean; onClick: () => void }> = ({ auth, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-2 border-4 border-[#2C2A29] rounded-xl px-3 py-2 shadow-[6px_6px_0px_#2C2A29] ${auth ? 'bg-[#008C8C] text-white' : 'bg-white'}`}
    title={auth ? 'Logout' : 'Login'}
  >
    {auth ? <LockKeyhole className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
    <span className="text-sm font-bold">{auth ? 'eingeloggt' : 'Login'}</span>
  </button>
);

// ------- Modals & helpers
const EntryModal:React.FC<{initial:DailyEntry;onClose:()=>void;onSubmit:(e:DailyEntry)=>void;requireAuth?:boolean;onRequestLogin?:()=>void}>=({initial,onClose,onSubmit,requireAuth,onRequestLogin})=>{ const [m,setM]=useState<DailyEntry>({...initial}); const c=useAnim({steps:m.steps,pushups:m.pushups,pullups:m.pullups}); return(<div className="fixed inset-0 z-50 flex items-center justify-center"><div className="absolute inset-0 bg-black/40 z-0" onClick={onClose}/><div className="relative z-10 w-full max-w-lg border-4 border-[#2C2A29] bg-[#F3E5AB] rounded-2xl p-4 shadow-[12px_12px_0px_#2C2A29]"><div className="flex items-center justify-between mb-2"><h3 style={{fontFamily:'Bangers, cursive'}} className="text-2xl">Tagesmission</h3><button type="button" onClick={onClose} className="p-2 border-4 border-[#2C2A29] bg-white rounded-lg shadow-[4px_4px_0px_#2C2A29]"><X className="w-4 h-4"/></button></div>{requireAuth&&(<div className="mb-3 p-3 border-4 border-[#2C2A29] bg-white rounded-xl"><div className="flex items-center gap-2"><LockKeyhole className="w-5 h-5"/><div className="font-bold">Passwort erforderlich</div><button type="button" onClick={onRequestLogin} className="ml-auto px-3 py-1 border-4 border-[#2C2A29] bg-[#009DE0] text-white rounded-lg shadow-[4px_4px_0px_#2C2A29]">Login</button></div></div>)}<div className="grid gap-3"><label className="grid gap-1 font-semibold"><span>Datum</span><input type="date" className="border-4 border-[#2C2A29] rounded-lg px-3 py-2 shadow-[4px_4px_0px_#2C2A29]" value={m.date} onChange={e=> setM(x=>({...x,date:e.target.value}))}/></label><Num label="Schritte" value={m.steps} onChange={v=> setM(x=>({...x,steps:v}))} preview={c.steps} tone="yellow"/><Num label="Liegestütze" value={m.pushups} onChange={v=> setM(x=>({...x,pushups:v}))} preview={c.pushups} tone="green"/><Num label="Klimmzüge" value={m.pullups} onChange={v=> setM(x=>({...x,pullups:v}))} preview={c.pullups} tone="yellow"/><label className="grid gap-1 font-semibold"><span>Notiz (optional)</span><textarea rows={3} className="border-4 border-[#2C2A29] rounded-lg px-3 py-2 shadow-[4px_4px_0px_#2C2A29]" placeholder="Wie war deine Mission?" value={m.note||''} onChange={e=> setM(x=>({...x,note:e.target.value}))}/></label><div className="flex justify-end gap-2 mt-2"><button type="button" onClick={onClose} className="px-4 py-2 border-4 border-[#2C2A29] bg-white rounded-xl shadow-[4px_4px_0px_#2C2A29]">Abbrechen</button><button type="button" disabled={requireAuth} onClick={()=> onSubmit({...m})} className="px-4 py-2 border-4 border-[#2C2A29] bg-[#009DE0] text-white rounded-xl shadow-[6px_6px_0px_#2C2A29] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-50">Speichern</button></div></div></div></div>); };
const useAnim=(v:{steps:number;pushups:number;pullups:number})=>{ const [a,setA]=useState(v); useEffect(()=>{ let raf=0; const st=performance.now(); const f={...a}; const to=v; const dur=300; const tick=(t:number)=>{ const p=Math.min(1,(t-st)/dur); const e=p<0.5?2*p*p:-1+(4-2*p)*p; setA({ steps:Math.round(f.steps+(to.steps-f.steps)*e), pushups:Math.round(f.pushups+(to.pushups-f.pushups)*e), pullups:Math.round(f.pullups+(to.pullups-f.pullups)*e) }); if(p<1) raf=requestAnimationFrame(tick); }; raf=requestAnimationFrame(tick); return()=> cancelAnimationFrame(raf); },[v.steps,v.pushups,v.pullups]); return a; };

const PasswordModal:React.FC<{onClose:()=>void;onSuccess:()=>void}>=({onClose,onSuccess})=>{ const [pwd,setPwd]=useState(''); const [show,setShow]=useState(false); const ref=useRef<HTMLInputElement|null>(null); useEffect(()=>{ref.current?.focus();},[]); const submit=()=>{ if(pwd==='hero') onSuccess(); else alert('Falsches Passwort. (Demo: hero)'); }; return(<div className="fixed inset-0 z-50 flex items-center justify-center"><div className="absolute inset-0 bg-black/40 z-0" onClick={onClose}/><div className="relative z-10 w-full max-w-md border-4 border-[#2C2A29] bg-[#F3E5AB] rounded-2xl p-4 shadow-[12px_12px_0px_#2C2A29]"><div className="flex items-center justify-between mb-3"><h3 style={{fontFamily:'Bangers, cursive'}} className="text-2xl">Login</h3><button type="button" onClick={onClose} className="p-2 border-4 border-[#2C2A29] bg-white rounded-lg shadow-[4px_4px_0px_#2C2A29]"><X className="w-4 h-4"/></button></div><label className="grid gap-1 font-semibold mb-3"><span>Passwort (Demo: hero)</span><div className="flex items-center gap-2"><input ref={ref} type={show?'text':'password'} className="w-full border-4 border-[#2C2A29] rounded-lg px-3 py-2 shadow-[4px_4px_0px_#2C2A29]" value={pwd} onChange={e=> setPwd(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter') submit(); }}/><button type="button" aria-label="Sichtbarkeit umschalten" className="p-2 border-4 border-[#2C2A29] bg-white rounded-lg shadow-[4px_4px_0px_#2C2A29]" onClick={()=> setShow(s=>!s)}>{show? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}</button></div></label><div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="px-4 py-2 border-4 border-[#2C2A29] bg-white rounded-xl shadow-[4px_4px_0px_#2C2A29]">Abbrechen</button><button type="button" onClick={submit} className="px-4 py-2 border-4 border-[#2C2A29] bg-[#009DE0] text-white rounded-xl shadow-[6px_6px_0px_#2C2A29]">Einloggen</button></div></div></div>); };

const AchievementPopup:React.FC<{items:Achievement[];onClose:()=>void}>=({items,onClose})=>(<div className="fixed inset-0 z-50 flex items-center justify-center"><div className="absolute inset-0 bg-black/40" onClick={onClose}/><div className="relative w-full max-w-md border-4 border-[#2C2A29] bg-[#FFD800] rounded-2xl p-5 shadow-[12px_12px_0px_#2C2A29] text-[#2C2A29]"><div className="mb-3" style={{fontFamily:'Bangers, cursive'}}><div className="text-3xl">WHAM! Neuer Meilenstein!</div></div><div className="grid gap-2">{items.map(a=>(<div key={a.id} className="flex items-center gap-2"><Trophy className="w-5 h-5"/><div className="font-extrabold">{a.title}</div><div className="text-sm">— {a.description}</div></div>))}</div><div className="flex justify-end mt-4"><button type="button" onClick={onClose} className="px-4 py-2 border-4 border-[#2C2A29] bg-white rounded-xl shadow-[6px_6px_0px_#2C2A29]">Weiter</button></div></div></div>);

const ConfirmModal:React.FC<{message:string;confirmLabel?:string;cancelLabel?:string;onConfirm:()=>void;onCancel:()=>void}>=({message,confirmLabel='Bestätigen',cancelLabel='Abbrechen',onConfirm,onCancel})=>(<div className="fixed inset-0 z-50 flex items-center justify-center"><div className="absolute inset-0 bg-black/40" onClick={onCancel}/><div className="relative w-full max-w-md border-4 border-[#2C2A29] bg-[#F3E5AB] rounded-2xl p-4 shadow-[12px_12px_0px_#2C2A29]"><div className="flex items-center justify-between mb-2"><div style={{fontFamily:'Bangers, cursive'}} className="text-2xl">Sicher?</div><button type="button" onClick={onCancel} className="p-2 border-4 border-[#2C2A29] bg-white rounded-lg shadow-[4px_4px_0px_#2C2A29]"><X className="w-4 h-4"/></button></div><p className="font-semibold mb-4">{message}</p><div className="flex justify-end gap-2"><button type="button" onClick={onCancel} className="px-4 py-2 border-4 border-[#2C2A29] bg-white rounded-xl shadow-[4px_4px_0px_#2C2A29]">{cancelLabel}</button><button type="button" onClick={onConfirm} className="px-4 py-2 border-4 border-[#2C2A29] bg-[#009DE0] text-white rounded-xl shadow-[6px_6px_0px_#2C2A29]">{confirmLabel}</button></div></div></div>);

const Num:React.FC<{label:string;value:number;onChange:(v:number)=>void;preview:number;tone:'yellow'|'green'}>=({label,value,onChange,preview,tone})=>(<div className="grid gap-1 font-semibold"><span>{label}</span><div className="flex items-center gap-2"><input type="number" min={0} className="w-full border-4 border-[#2C2A29] rounded-lg px-3 py-2 shadow-[4px_4px_0px_#2C2A29]" value={value} onChange={e=> onChange(Math.max(0, parseInt(e.target.value||'0')))} /><div className={`min-w-[90px] text-center border-4 border-[#2C2A29] rounded-lg px-2 py-2 shadow-[4px_4px_0px_#2C2A29] ${tone==='yellow'?'bg-[#FFD800]':'bg-[#008C8C] text-white'}`}><div className="text-[10px] font-black uppercase opacity-80">Zähler</div><div className="text-lg font-extrabold">{fmt(preview)}</div></div></div></div>);

// ------- Mock Gemini (vollständig)
async function mockGetAIMotivation(entry: DailyEntry): Promise<string> {
  const lines=[
    `Wow, ${fmt(entry.steps)} Schritte! Deine Sohlen glühen!`,
    `${fmt(entry.pushups)} Liegestütze? Brust wie Granit.`,
    `${fmt(entry.pullups)} Klimmzüge – Spidey nickt.`,
  ];
  return lines[Math.floor(Math.random()*lines.length)] || 'Mission angenommen. Weiter so!';
}

// Canvas erwartet einen Default-Export
export default App;
