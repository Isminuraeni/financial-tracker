import { useState, useEffect } from "react";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from "recharts";

const STORAGE_KEY = "keuangan-v1";

const DEFAULT_CATEGORIES = {
  income:  ["Gaji","Freelance","Investasi","Bonus","Hadiah","Bank Mandiri","Bank BSI","Bank BNI","Lainnya"],
  expense: ["Makan","Jajan","Transport","Tagihan","Belanja","Kesehatan","Hiburan","Pendidikan","Lainnya"]
};

const DEFAULT_DATA = {
  transactions: [], budgets: {},
  categories: DEFAULT_CATEGORIES, pockets: []
};

const MONTHS_FULL  = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Ags","Sep","Okt","Nov","Des"];
const PIE_COLORS   = ["#F97316","#EF4444","#A855F7","#3B82F6","#F59E0B","#EC4899","#10B981","#6366F1"];

const fmt  = (n) => "Rp " + Math.round(n||0).toLocaleString("id-ID");
const fmtI = (v) => { const n=v.replace(/\D/g,""); return n ? parseInt(n).toLocaleString("id-ID") : ""; };
const pInt = (v) => parseInt((v||"").replace(/\D/g,"")||"0");
const uid  = () => Date.now().toString(36)+Math.random().toString(36).slice(2,6);

// ── Design tokens ──────────────────────────────────────────
const S = {
  card:    { background:"#fff", borderRadius:16, padding:"1rem 1.125rem", boxShadow:"0 1px 4px rgba(0,0,0,0.07)", border:"1px solid #f1f5f9" },
  input:   { width:"100%", padding:"10px 13px", borderRadius:10, border:"1.5px solid #e2e8f0", background:"#fff", color:"#0f172a", fontSize:14, boxSizing:"border-box", outline:"none" },
  label:   { fontSize:12, color:"#64748b", display:"block", marginBottom:5, fontWeight:500 },
};

export default function App() {
  const today = new Date();
  const [data,      setData]      = useState(DEFAULT_DATA);
  const [loading,   setLoading]   = useState(true);
  const [tab,       setTab]       = useState("dashboard");
  const [showAdd,   setShowAdd]   = useState(false);
  const [selMonth,  setSelMonth]  = useState(today.getMonth());
  const [selYear,   setSelYear]   = useState(today.getFullYear());
  const [saveMsg,   setSaveMsg]   = useState("");
  const [formErr,   setFormErr]   = useState("");
  const [form,      setForm]      = useState({
    type:"expense", amount:"", category:"", pocketId:"", savingsDir:"deposit",
    date: today.toISOString().split("T")[0], note:""
  });
  const [budgetInput, setBudgetInput] = useState({});
  const [delConfirm,  setDelConfirm]  = useState(null);
  const [newPocket,   setNewPocket]   = useState({ name:"", target:"" });
  const [showNewPkt,  setShowNewPkt]  = useState(false);
  const [delPocket,   setDelPocket]   = useState(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const loaded = JSON.parse(raw);
        setData({ ...DEFAULT_DATA, ...loaded,
          categories: { ...DEFAULT_CATEGORIES, ...(loaded.categories||{}) },
          pockets: loaded.pockets || []
        });
      }
    } catch(e) { console.warn("Load error:", e); }
    setLoading(false);
  }, []);

  const persist = (d) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
      setSaveMsg("Tersimpan");
      setTimeout(() => setSaveMsg(""), 2500);
    } catch { setSaveMsg("Gagal simpan"); }
  };
  const update = (d) => { setData(d); persist(d); };

  const prevMonth = () => selMonth===0 ? (setSelMonth(11),setSelYear(y=>y-1)) : setSelMonth(m=>m-1);
  const nextMonth = () => selMonth===11 ? (setSelMonth(0),setSelYear(y=>y+1)) : setSelMonth(m=>m+1);
  const isToday   = selMonth===today.getMonth() && selYear===today.getFullYear();

  // ── Balances ───────────────────────────────────────────────
  const opBalance = data.transactions.reduce((s,t) => {
    if (t.type==="income")           return s+t.amount;
    if (t.type==="expense")          return s-t.amount;
    if (t.type==="savings_deposit")  return s-t.amount;
    if (t.type==="savings_withdraw") return s+t.amount;
    return s;
  }, 0);

  const getPocketBalance = (pId) => data.transactions
    .filter(t=>t.pocketId===pId)
    .reduce((s,t) => {
      if (t.type==="savings_deposit")  return s+t.amount;
      if (t.type==="savings_withdraw") return s-t.amount;
      return s;
    }, 0);

  const totalSavings = data.pockets.reduce((s,p)=>s+getPocketBalance(p.id),0);
  const netWorth     = opBalance + totalSavings;
  const pocketMandiri = data.pockets.find(p=>p.name==="Bank Mandiri");
  const pocketBSI     = data.pockets.find(p=>p.name==="Bank BSI");
  const pocketBNI     = data.pockets.find(p=>p.name==="Bank BNI");
  const balMandiri    = pocketMandiri ? getPocketBalance(pocketMandiri.id) : null;
  const balBSI        = pocketBSI     ? getPocketBalance(pocketBSI.id)     : null;
  const balBNI        = pocketBNI     ? getPocketBalance(pocketBNI.id)     : null;
  const grandTotal    = opBalance + totalSavings;

  // ── Monthly ────────────────────────────────────────────────
  const filtered = data.transactions.filter(t => {
    const d=new Date(t.date); return d.getMonth()===selMonth && d.getFullYear()===selYear;
  });
  const monthIncome  = filtered.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
  const monthExpense = filtered.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  const monthDeposit = filtered.filter(t=>t.type==="savings_deposit").reduce((s,t)=>s+t.amount,0);
  const surplus      = monthIncome - monthExpense;

  const expByCat = {};
  filtered.filter(t=>t.type==="expense").forEach(t=>{
    expByCat[t.category]=(expByCat[t.category]||0)+t.amount;
  });
  const pieData = Object.entries(expByCat).map(([name,value])=>({name,value}));

  const trendData = Array.from({length:6},(_,i)=>{
    let m=selMonth-5+i, y=selYear;
    while(m<0){m+=12;y--;}
    const txs=data.transactions.filter(t=>{const d=new Date(t.date);return d.getMonth()===m&&d.getFullYear()===y;});
    return {
      name: MONTHS_SHORT[m],
      Masuk:    txs.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0),
      Keluar:   txs.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0),
      Tabungan: txs.filter(t=>t.type==="savings_deposit").reduce((s,t)=>s+t.amount,0),
    };
  });

  const budgetAlerts = Object.entries(data.budgets).map(([cat,limit])=>{
    const spent=expByCat[cat]||0, pct=(spent/limit)*100;
    if(pct>=100) return {cat,spent,limit,pct,level:"over"};
    if(pct>=80)  return {cat,spent,limit,pct,level:"warn"};
    return null;
  }).filter(Boolean);

  // ── Submit ─────────────────────────────────────────────────
  const submitForm = () => {
    if (!form.amount)                                                              { setFormErr("Nominal harus diisi."); return; }
    if ((form.type==="income"||form.type==="expense") && !form.category)           { setFormErr("Pilih kategori terlebih dahulu."); return; }
    if (form.type==="savings" && !form.pocketId)                                   { setFormErr("Pilih kantong tabungan terlebih dahulu."); return; }
    setFormErr("");
    const base = { id:uid(), amount:pInt(form.amount), date:form.date, note:form.note };
    const tx = form.type==="savings"
      ? { ...base, type: form.savingsDir==="deposit"?"savings_deposit":"savings_withdraw", pocketId:form.pocketId }
      : { ...base, type: form.type, category: form.category };
    update({ ...data, transactions:[tx,...data.transactions] });
    setForm({ type:"expense", amount:"", category:"", pocketId:"", savingsDir:"deposit", date:today.toISOString().split("T")[0], note:"" });
    setShowAdd(false);
  };

  const deleteT = (id) => { update({...data,transactions:data.transactions.filter(t=>t.id!==id)}); setDelConfirm(null); };
  const saveBudgets = () => {
    const b={...data.budgets};
    Object.entries(budgetInput).forEach(([k,v])=>{ const n=pInt(v); if(n>0)b[k]=n; else delete b[k]; });
    update({...data,budgets:b}); setBudgetInput({});
  };
  const addPocket = () => {
    if (!newPocket.name.trim()) return;
    update({...data,pockets:[...data.pockets,{id:uid(),name:newPocket.name.trim(),target:pInt(newPocket.target)||0}]});
    setNewPocket({name:"",target:""}); setShowNewPkt(false);
  };
  const deletePocket = (pId) => {
    update({...data,transactions:data.transactions.filter(t=>t.pocketId!==pId),pockets:data.pockets.filter(p=>p.id!==pId)});
    setDelPocket(null);
  };

  const txLabel = (t) => {
    if (t.type==="savings_deposit"||t.type==="savings_withdraw") {
      const p=data.pockets.find(x=>x.id===t.pocketId);
      return (t.type==="savings_deposit"?"Setor → ":"Tarik ← ")+(p?.name||"Kantong");
    }
    return t.category;
  };
  const txColor = (t) => t.type==="income"?"#10b981":t.type==="expense"?"#ef4444":t.type==="savings_deposit"?"#6366f1":"#8b5cf6";
  const txSign  = (t) => (t.type==="income"||t.type==="savings_withdraw") ? "+" : "-";
  const txIcon  = (t) => t.type==="income"?"↑":t.type==="expense"?"↓":t.type==="savings_deposit"?"⊕":"⊖";
  const txBg    = (t) => t.type==="income"?"#ecfdf5":t.type==="expense"?"#fef2f2":t.type==="savings_deposit"?"#eef2ff":"#f5f3ff";

  if (loading) return (
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",fontFamily:"'Segoe UI',system-ui,sans-serif",color:"#64748b",background:"#f8fafc"}}>
      <div style={{textAlign:"center"}}>
        <div style={{fontSize:32,marginBottom:8}}>💰</div>
        <p style={{margin:0,fontSize:14}}>Memuat data...</p>
      </div>
    </div>
  );

  return (
    <div style={{fontFamily:"'Segoe UI',system-ui,sans-serif",maxWidth:680,margin:"0 auto",background:"#f8fafc",minHeight:"100vh",paddingBottom:"2rem"}}>

      {/* ══ HERO HEADER ══════════════════════════════════════════ */}
      <div style={{
        background:"linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #0f4c75 100%)",
        padding:"1.5rem 1.25rem 2rem",
        position:"relative",
        overflow:"hidden"
      }}>
        {/* Decorative circles */}
        <div style={{position:"absolute",top:-40,right:-40,width:160,height:160,borderRadius:"50%",background:"rgba(255,255,255,0.04)"}}/>
        <div style={{position:"absolute",bottom:-20,left:-20,width:100,height:100,borderRadius:"50%",background:"rgba(255,255,255,0.03)"}}/>

        {/* Top bar */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"1.5rem",position:"relative"}}>
          <div>
            <p style={{margin:0,fontSize:12,color:"rgba(255,255,255,0.5)",letterSpacing:"0.08em",fontWeight:500,textTransform:"uppercase"}}>Keuangan Pribadi</p>
            {saveMsg && <p style={{margin:"2px 0 0",fontSize:11,color:"#34d399"}}>{saveMsg === "Tersimpan" ? "✓ " : "⚠ "}{saveMsg}</p>}
          </div>
          <button onClick={()=>setShowAdd(v=>!v)} style={{
            padding:"9px 20px",borderRadius:50,border:"none",cursor:"pointer",fontSize:13,fontWeight:600,
            background:showAdd?"rgba(239,68,68,0.9)":"rgba(255,255,255,0.12)",
            color:"#fff",backdropFilter:"blur(4px)",
            border: showAdd ? "1px solid rgba(239,68,68,0.4)" : "1px solid rgba(255,255,255,0.15)",
          }}>
            {showAdd ? "✕ Tutup" : "+ Tambah"}
          </button>
        </div>

        {/* Grand Total - main hero number */}
        <div style={{position:"relative",textAlign:"center",padding:"0 0 0.5rem"}}>
          <p style={{margin:"0 0 4px",fontSize:12,color:"rgba(255,255,255,0.45)",letterSpacing:"0.1em",fontWeight:500,textTransform:"uppercase"}}>Total Keseluruhan</p>
          <p style={{
            margin:"0 0 6px",
            fontSize: grandTotal < 0 ? 32 : 38,
            fontWeight:700,
            color: grandTotal >= 0 ? "#34d399" : "#f87171",
            letterSpacing:"-0.02em",
            lineHeight:1.1
          }}>{fmt(grandTotal)}</p>
          <p style={{margin:0,fontSize:11,color:"rgba(255,255,255,0.3)"}}>Saldo Ops + Bank Mandiri + Bank BSI + Bank BNI</p>
        </div>

        {/* Sub-balances row */}
<div style={{
  display:"grid",
  gridTemplateColumns:"1fr 1fr",
  gap:8,
  marginTop:"1.25rem",
  position:"relative"
}}>

  {/* Saldo Operasional */}
  <div style={{
    background:"rgba(255,255,255,0.07)",
    borderRadius:12,
    padding:"10px 12px",
    border:"1px solid rgba(255,255,255,0.08)"
  }}>
    <p style={{
      margin:"0 0 3px",
      fontSize:10,
      color:"rgba(255,255,255,0.45)",
      fontWeight:500,
      textTransform:"uppercase",
      letterSpacing:"0.06em"
    }}>
      Operasional
    </p>

    <p style={{
      margin:0,
      fontSize:15,
      fontWeight:700,
      color:opBalance>=0 ? "#34d399" : "#f87171"
    }}>
      {fmt(opBalance)}
    </p>

    <p style={{
      margin:"2px 0 0",
      fontSize:10,
      color:"rgba(255,255,255,0.3)"
    }}>
      Dompet / Tunai
    </p>
  </div>

          {/* Semua Pocket */}
          {data.pockets.map(p => {
            const balance = getPocketBalance(p.id);

            return (
              <div
                key={p.id}
                style={{
                  background:"rgba(255,255,255,0.07)",
                  borderRadius:12,
                  padding:"10px 12px",
                  border:"1px solid rgba(255,255,255,0.08)"
                }}
              >
                <p style={{
                  margin:"0 0 3px",
                  fontSize:10,
                  color:"rgba(255,255,255,0.45)",
                  fontWeight:500,
                  textTransform:"uppercase",
                  letterSpacing:"0.06em",
                  whiteSpace:"nowrap",
                  overflow:"hidden",
                  textOverflow:"ellipsis"
                }}>
                  {p.name}
                </p>

                <p style={{
                  margin:0,
                  fontSize:15,
                  fontWeight:700,
                  color:balance>=0 ? "#818cf8" : "#f87171"
                }}>
                  {fmt(balance)}
                </p>

                <p style={{
                  margin:"2px 0 0",
                  fontSize:10,
                  color:"rgba(255,255,255,0.3)"
                }}>
                  {p.name.toLowerCase().includes("bank")
                    ? "Rekening"
                    : "Aset / Tabungan"}
                </p>
              </div>
            );
          })}

        </div>
      </div>

      {/* ── Kekayaan Bersih strip ── */}
      <div style={{background:"#fff",borderBottom:"1px solid #f1f5f9",padding:"10px 1.25rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:12,color:"#64748b",fontWeight:500}}>💎 Kekayaan Bersih <span style={{fontSize:11,color:"#94a3b8"}}>(Ops + semua tabungan)</span></span>
        <span style={{fontSize:15,fontWeight:700,color:netWorth>=0?"#10b981":"#ef4444"}}>{fmt(netWorth)}</span>
      </div>

      <div style={{padding:"1rem 1.25rem 0"}}>

        {/* ── ADD FORM ── */}
        {showAdd && (
          <div style={{...S.card, marginBottom:"1rem", border:"1.5px solid #e0f2fe"}}>
            <p style={{margin:"0 0 1rem",fontSize:15,fontWeight:700,color:"#0f172a"}}>Catat Transaksi Baru</p>

            {/* Type selector */}
            <div style={{display:"flex",gap:6,marginBottom:14,background:"#f8fafc",borderRadius:10,padding:4}}>
              {[["expense","↓ Keluar","#ef4444"],["income","↑ Masuk","#10b981"],["savings","⊕ Tabungan","#6366f1"]].map(([t,lb,clr])=>(
                <button key={t} onClick={()=>setForm({...form,type:t,category:"",pocketId:""})}
                  style={{flex:1,padding:"9px 4px",borderRadius:8,border:"none",cursor:"pointer",
                    background:form.type===t?"#fff":"transparent",
                    color:form.type===t?clr:"#94a3b8",fontSize:12,fontWeight:700,
                    boxShadow:form.type===t?"0 1px 4px rgba(0,0,0,0.1)":"none",
                    transition:"all 0.15s"}}>
                  {lb}
                </button>
              ))}
            </div>

            <div style={{marginBottom:12}}>
              <label style={S.label}>Nominal (Rp)</label>
              <input style={{...S.input,fontSize:18,fontWeight:700,letterSpacing:"-0.01em"}} value={form.amount} inputMode="numeric"
                onChange={e=>setForm({...form,amount:fmtI(e.target.value)})} placeholder="0"/>
            </div>

            {(form.type==="income"||form.type==="expense") && (
                <div style={{
                  display:"grid",
                  gridTemplateColumns:"1fr 1fr",
                  gap:10,
                  marginBottom:12
                }}>
                  <div>
                    <label style={S.label}>Kategori</label>
                    <select
                      style={S.input}
                      value={form.category}
                      onChange={e=>setForm({...form,category:e.target.value})}
                    >
                      <option value="">Pilih...</option>
                      {data.categories[form.type].map(c=>(
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={S.label}>Tanggal</label>
                    <input
                      type="date"
                      style={S.input}
                      value={form.date}
                      onChange={e=>setForm({...form,date:e.target.value})}
                    />
                  </div>
                </div>
              )}

            {form.type==="savings" && (
              <>
                {data.pockets.length===0 ? (
                  <div style={{padding:"10px 13px",borderRadius:10,background:"#eef2ff",marginBottom:12}}>
                    <p style={{margin:0,fontSize:13,color:"#4338ca"}}>Belum ada kantong. Buat dulu di tab <strong>Tabungan</strong>.</p>
                  </div>
                ) : (
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12}}>
                    <div>
                      <label style={S.label}>Kantong</label>
                      <select style={S.input} value={form.pocketId} onChange={e=>setForm({...form,pocketId:e.target.value})}>
                        <option value="">Pilih kantong...</option>
                        {data.pockets.map(p=><option key={p.id} value={p.id}>{p.name} — {fmt(getPocketBalance(p.id))}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={S.label}>Aksi</label>
                      <div style={{display:"flex",gap:6,height:42}}>
                        {[["deposit","Setor","#6366f1"],["withdraw","Tarik","#8b5cf6"]].map(([dir,lb,clr])=>(
                          <button key={dir} onClick={()=>setForm({...form,savingsDir:dir})}
                            style={{flex:1,borderRadius:10,border:"1.5px solid",cursor:"pointer",
                              borderColor:form.savingsDir===dir?clr:"#e2e8f0",
                              background:form.savingsDir===dir?clr:"#fff",
                              color:form.savingsDir===dir?"#fff":"#64748b",fontSize:13,fontWeight:600}}>
                            {lb}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div style={{marginBottom:12}}>
                  <label style={S.label}>Tanggal</label>
                  <input type="date" style={S.input} value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/>
                </div>
              </>
            )}

            <div style={{marginBottom:12}}>
              <label style={S.label}>Catatan (opsional)</label>
              <input style={S.input} value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Tambah keterangan..."/>
            </div>

            {formErr && (
              <div style={{padding:"9px 13px",borderRadius:10,background:"#fef2f2",border:"1px solid #fecaca",marginBottom:12}}>
                <p style={{margin:0,fontSize:13,color:"#dc2626",fontWeight:500}}>⚠ {formErr}</p>
              </div>
            )}

            <button onClick={submitForm} style={{
              width:"100%",padding:"11px",borderRadius:10,border:"none",fontSize:14,fontWeight:700,
              cursor:"pointer",background:"#0f172a",color:"#fff",letterSpacing:"0.01em"
            }}>
              Simpan Transaksi
            </button>
          </div>
        )}

        {/* ── MONTH NAV ── */}
        <div style={{...S.card, display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"1rem",padding:"10px 1rem"}}>
          <button onClick={prevMonth} style={{width:34,height:34,borderRadius:8,border:"1px solid #e2e8f0",background:"#fff",cursor:"pointer",fontSize:18,color:"#475569",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:300}}>‹</button>
          <div style={{textAlign:"center"}}>
            <p style={{margin:0,fontSize:15,fontWeight:700,color:"#0f172a"}}>{MONTHS_FULL[selMonth]} {selYear}</p>
            {!isToday && (
              <button onClick={()=>{setSelMonth(today.getMonth());setSelYear(today.getFullYear());}}
                style={{margin:"2px 0 0",fontSize:11,color:"#10b981",background:"none",border:"none",cursor:"pointer",padding:0,fontWeight:600}}>
                ↩ Bulan ini
              </button>
            )}
          </div>
          <button onClick={nextMonth} style={{width:34,height:34,borderRadius:8,border:"1px solid #e2e8f0",background:"#fff",cursor:"pointer",fontSize:18,color:"#475569",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:300}}>›</button>
        </div>

        {/* ── BUDGET ALERTS ── */}
        {budgetAlerts.map(a=>(
          <div key={a.cat} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",borderRadius:12,marginBottom:8,
            background:a.level==="over"?"#fef2f2":"#fffbeb",border:`1px solid ${a.level==="over"?"#fecaca":"#fde68a"}`}}>
            <span style={{fontSize:14}}>{a.level==="over"?"🔴":"🟡"}</span>
            <span style={{fontSize:13,fontWeight:500,color:a.level==="over"?"#dc2626":"#d97706"}}>
              {a.level==="over"
                ? `Budget ${a.cat} melebihi batas! (${fmt(a.spent)} / ${fmt(a.limit)})`
                : `Budget ${a.cat} mendekati batas — ${Math.round(a.pct)}% terpakai`}
            </span>
          </div>
        ))}

        {/* ── MONTHLY STATS ── */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:"1rem"}}>
          <div style={{...S.card,borderLeft:"3px solid #10b981"}}>
            <p style={{margin:"0 0 2px",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em"}}>Pemasukan</p>
            <p style={{margin:0,fontSize:20,fontWeight:700,color:"#10b981",letterSpacing:"-0.01em"}}>{fmt(monthIncome)}</p>
            <p style={{margin:"3px 0 0",fontSize:11,color:"#94a3b8"}}>{filtered.filter(t=>t.type==="income").length} transaksi</p>
          </div>
          <div style={{...S.card,borderLeft:"3px solid #ef4444"}}>
            <p style={{margin:"0 0 2px",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em"}}>Pengeluaran</p>
            <p style={{margin:0,fontSize:20,fontWeight:700,color:"#ef4444",letterSpacing:"-0.01em"}}>{fmt(monthExpense)}</p>
            <p style={{margin:"3px 0 0",fontSize:11,color:"#94a3b8"}}>{filtered.filter(t=>t.type==="expense").length} transaksi</p>
          </div>
          {monthDeposit>0 && (
            <div style={{...S.card,gridColumn:"1 / -1",borderLeft:"3px solid #6366f1",background:"#fafafe"}}>
              <p style={{margin:"0 0 2px",fontSize:11,color:"#6366f1",fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em"}}>Setor Tabungan</p>
              <p style={{margin:0,fontSize:18,fontWeight:700,color:"#6366f1"}}>{fmt(monthDeposit)}</p>
            </div>
          )}
          <div style={{...S.card,gridColumn:"1 / -1",background:surplus>=0?"#f0fdf4":"#fef2f2",border:`1px solid ${surplus>=0?"#bbf7d0":"#fecaca"}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <p style={{margin:"0 0 2px",fontSize:11,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",color:surplus>=0?"#059669":"#dc2626"}}>
                  Status {MONTHS_FULL[selMonth]}
                </p>
                <p style={{margin:0,fontSize:20,fontWeight:700,color:surplus>=0?"#059669":"#dc2626",letterSpacing:"-0.01em"}}>
                  {surplus>=0?"+":""}{fmt(surplus)}
                </p>
              </div>
              <span style={{
                fontSize:13,fontWeight:700,padding:"5px 14px",borderRadius:50,
                background:surplus>=0?"#dcfce7":"#fee2e2",
                color:surplus>=0?"#15803d":"#dc2626"
              }}>{surplus>=0?"Surplus ✓":"Defisit ✗"}</span>
            </div>
          </div>
        </div>

        {/* ── TABS ── */}
        <div style={{display:"flex",gap:4,marginBottom:"1rem",background:"#fff",borderRadius:14,padding:4,boxShadow:"0 1px 4px rgba(0,0,0,0.06)",border:"1px solid #f1f5f9"}}>
          {[["dashboard","📊","Dashboard"],["history","📋","Riwayat"],["budget","🎯","Budget"],["savings","🏦","Tabungan"]].map(([id,ic,lb])=>(
            <button key={id} onClick={()=>setTab(id)}
              style={{flex:1,padding:"9px 4px",borderRadius:10,border:"none",cursor:"pointer",
                background:tab===id?"#0f172a":"transparent",
                color:tab===id?"#fff":"#64748b",
                fontSize:12,fontWeight:tab===id?700:500,
                transition:"all 0.15s"}}>
              <span style={{display:"block",fontSize:14,marginBottom:1}}>{ic}</span>
              {lb}
            </button>
          ))}
        </div>

        {/* ════ DASHBOARD ════ */}
        {tab==="dashboard" && (
          <>
            {pieData.length===0 && trendData.every(d=>d.Masuk===0&&d.Keluar===0) ? (
              <div style={{...S.card,textAlign:"center",padding:"3rem 1rem",marginBottom:"1rem"}}>
                <p style={{fontSize:36,margin:"0 0 8px"}}>📭</p>
                <p style={{margin:0,fontSize:14,fontWeight:700,color:"#0f172a"}}>Belum ada transaksi</p>
                <p style={{margin:"4px 0 0",fontSize:13,color:"#94a3b8"}}>Klik "+ Tambah" untuk mulai mencatat</p>
              </div>
            ) : (
              <>
                {pieData.length>0 && (
                  <div style={{...S.card,marginBottom:"1rem"}}>
                    <p style={{margin:"0 0 .75rem",fontSize:14,fontWeight:700,color:"#0f172a"}}>Pengeluaran per Kategori</p>
                    <ResponsiveContainer width="100%" height={230}>
                      <PieChart>
                        <Pie data={pieData} cx="50%" cy="45%" outerRadius={80} innerRadius={38} dataKey="value" paddingAngle={2}>
                          {pieData.map((_,i)=><Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]}/>)}
                        </Pie>
                        <Tooltip formatter={v=>[fmt(v),"Pengeluaran"]} contentStyle={{borderRadius:10,fontSize:12}}/>
                        <Legend wrapperStyle={{fontSize:12,paddingTop:8}} iconType="circle" iconSize={8}/>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div style={{...S.card,marginBottom:"1rem"}}>
                  <p style={{margin:"0 0 .75rem",fontSize:14,fontWeight:700,color:"#0f172a"}}>Tren 6 Bulan Terakhir</p>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={trendData} barGap={2} barCategoryGap="30%">
                      <XAxis dataKey="name" tick={{fontSize:11,fill:"#94a3b8"}} axisLine={false} tickLine={false}/>
                      <YAxis tick={{fontSize:10,fill:"#94a3b8"}} axisLine={false} tickLine={false}
                        tickFormatter={v=>v>=1000000?`${(v/1000000).toFixed(1)}jt`:v>=1000?`${(v/1000).toFixed(0)}rb`:v}/>
                      <Tooltip formatter={v=>[fmt(v)]} contentStyle={{fontSize:12,borderRadius:10,border:"1px solid #e2e8f0"}}/>
                      <Legend wrapperStyle={{fontSize:12}} iconType="circle" iconSize={8}/>
                      <Bar dataKey="Masuk"    fill="#10b981" radius={[4,4,0,0]}/>
                      <Bar dataKey="Keluar"   fill="#f97316" radius={[4,4,0,0]}/>
                      <Bar dataKey="Tabungan" fill="#6366f1" radius={[4,4,0,0]}/>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
            {Object.keys(data.budgets).length>0 && (
              <div style={{...S.card,marginBottom:"1rem"}}>
                <p style={{margin:"0 0 1rem",fontSize:14,fontWeight:700,color:"#0f172a"}}>Progress Budget</p>
                {Object.entries(data.budgets).map(([cat,limit])=>{
                  const spent=expByCat[cat]||0,raw=(spent/limit)*100,pct=Math.min(raw,100);
                  const color=raw>=100?"#ef4444":raw>=80?"#f59e0b":"#10b981";
                  return (
                    <div key={cat} style={{marginBottom:16}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                        <span style={{fontSize:13,fontWeight:600,color:"#0f172a"}}>{cat}</span>
                        <span style={{fontSize:11,padding:"2px 10px",borderRadius:50,color,background:raw>=100?"#fef2f2":raw>=80?"#fffbeb":"#f0fdf4",fontWeight:600}}>
                          {raw>=100?"Melewati":raw>=80?"Mendekati":"Aman"}
                        </span>
                      </div>
                      <div style={{height:8,background:"#f1f5f9",borderRadius:6,overflow:"hidden"}}>
                        <div style={{height:"100%",width:`${pct}%`,background:color,borderRadius:6,transition:"width 0.3s"}}/>
                      </div>
                      <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}>
                        <span style={{fontSize:11,color:"#64748b"}}>{fmt(spent)} terpakai</span>
                        <span style={{fontSize:11,color:"#94a3b8"}}>Limit {fmt(limit)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ════ RIWAYAT ════ */}
        {tab==="history" && (
          filtered.length===0 ? (
            <div style={{...S.card,textAlign:"center",padding:"3rem 1rem"}}>
              <p style={{fontSize:32,margin:"0 0 8px"}}>📋</p>
              <p style={{margin:0,fontSize:14,fontWeight:700,color:"#0f172a"}}>Tidak ada transaksi di bulan ini</p>
            </div>
          ) : (
            <div style={{...S.card,padding:0,overflow:"hidden"}}>
              {filtered.map((t,i)=>(
                <div key={t.id}>
                  {i>0 && <div style={{height:"1px",background:"#f8fafc",margin:"0 1rem"}}/>}
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 1rem"}}>
                    <div style={{display:"flex",alignItems:"center",gap:12}}>
                      <div style={{
                        width:40,height:40,borderRadius:10,flexShrink:0,
                        background:txBg(t),
                        display:"flex",alignItems:"center",justifyContent:"center",
                        fontSize:16,fontWeight:700,color:txColor(t)
                      }}>{txIcon(t)}</div>
                      <div>
                        <p style={{margin:0,fontSize:13,fontWeight:600,color:"#0f172a"}}>{txLabel(t)}</p>
                        {t.note && <p style={{margin:"1px 0 0",fontSize:12,color:"#64748b"}}>{t.note}</p>}
                        <p style={{margin:"1px 0 0",fontSize:11,color:"#94a3b8"}}>
                          {new Date(t.date).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"})}
                        </p>
                      </div>
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
                      <span style={{fontSize:14,fontWeight:700,color:txColor(t)}}>{txSign(t)}{fmt(t.amount)}</span>
                      {delConfirm===t.id ? (
                        <div style={{display:"flex",gap:4}}>
                          <button onClick={()=>deleteT(t.id)} style={{padding:"4px 10px",borderRadius:6,border:"none",background:"#ef4444",color:"#fff",fontSize:11,fontWeight:600,cursor:"pointer"}}>Hapus</button>
                          <button onClick={()=>setDelConfirm(null)} style={{padding:"4px 8px",borderRadius:6,border:"1px solid #e2e8f0",background:"#fff",color:"#64748b",fontSize:11,cursor:"pointer"}}>Batal</button>
                        </div>
                      ) : (
                        <button onClick={()=>setDelConfirm(t.id)} style={{background:"none",border:"none",color:"#cbd5e1",cursor:"pointer",fontSize:16,padding:"2px 4px",lineHeight:1}}>✕</button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <div style={{borderTop:"1px solid #f1f5f9",padding:"10px 1rem",display:"flex",justifyContent:"space-between",background:"#fafbfc"}}>
                <span style={{fontSize:12,color:"#64748b"}}>{filtered.length} transaksi</span>
                <span style={{fontSize:12,fontWeight:700,color:surplus>=0?"#059669":"#dc2626"}}>Net: {surplus>=0?"+":""}{fmt(surplus)}</span>
              </div>
            </div>
          )
        )}

        {/* ════ BUDGET ════ */}
        {tab==="budget" && (
          <>
            <div style={{...S.card,marginBottom:"1rem"}}>
              <p style={{margin:"0 0 4px",fontSize:15,fontWeight:700,color:"#0f172a"}}>Atur Batas Anggaran</p>
              <p style={{margin:"0 0 1.25rem",fontSize:12,color:"#64748b"}}>Notifikasi otomatis saat 80% atau melewati batas. Kosongkan untuk hapus.</p>
              {data.categories.expense.map(cat=>{
                const cur=data.budgets[cat]||0;
                const val=budgetInput[cat]!==undefined?budgetInput[cat]:(cur?cur.toLocaleString("id-ID"):"");
                return (
                  <div key={cat} style={{marginBottom:12}}>
                    <label style={{...S.label,color: cur?"#059669":"#64748b"}}>{cat} {cur
                      ? <span style={{color:"#10b981"}}>· Limit {fmt(cur)}</span>
                      : <span style={{color:"#cbd5e1"}}>· belum diset</span>}
                    </label>
                    <input style={S.input} value={val} inputMode="numeric" placeholder="Batas anggaran (Rp)"
                      onChange={e=>setBudgetInput({...budgetInput,[cat]:fmtI(e.target.value)})}/>
                  </div>
                );
              })}
              <button onClick={saveBudgets} style={{
                width:"100%",padding:"11px",borderRadius:10,border:"none",background:"#0f172a",
                color:"#fff",fontSize:14,fontWeight:700,cursor:"pointer",marginTop:4
              }}>
                Simpan Semua Budget
              </button>
            </div>
            {Object.keys(data.budgets).length>0 && (
              <div style={{...S.card}}>
                <p style={{margin:"0 0 1rem",fontSize:14,fontWeight:700,color:"#0f172a"}}>Status Budget — {MONTHS_FULL[selMonth]}</p>
                {Object.entries(data.budgets).map(([cat,limit])=>{
                  const spent=expByCat[cat]||0,raw=(spent/limit)*100,pct=Math.min(raw,100);
                  const color=raw>=100?"#ef4444":raw>=80?"#f59e0b":"#10b981";
                  return (
                    <div key={cat} style={{marginBottom:18}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                        <span style={{fontSize:13,fontWeight:600,color:"#0f172a"}}>{cat}</span>
                        <span style={{fontSize:11,fontWeight:600,color}}>{raw>=100?"🔴 Melewati":raw>=80?"🟡 Mendekati":"🟢 Aman"}</span>
                      </div>
                      <div style={{height:10,background:"#f1f5f9",borderRadius:6,overflow:"hidden"}}>
                        <div style={{height:"100%",width:`${pct}%`,background:color,borderRadius:6}}/>
                      </div>
                      <div style={{display:"flex",justifyContent:"space-between",marginTop:5}}>
                        <span style={{fontSize:11,color:"#64748b"}}>{fmt(spent)} terpakai</span>
                        <span style={{fontSize:11,color:"#94a3b8"}}>{fmt(Math.max(limit-spent,0))} sisa · Limit {fmt(limit)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ════ TABUNGAN ════ */}
        {tab==="savings" && (
          <>
            <div style={{...S.card,marginBottom:"1rem",background:"#fafafe",border:"1.5px solid #e0e7ff"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div>
                  <p style={{margin:"0 0 2px",fontSize:11,color:"#6366f1",fontWeight:600,textTransform:"uppercase",letterSpacing:"0.06em"}}>Total Semua Kantong</p>
                  <p style={{margin:0,fontSize:26,fontWeight:700,color:"#4338ca",letterSpacing:"-0.02em"}}>{fmt(totalSavings)}</p>
                  <p style={{margin:"3px 0 0",fontSize:11,color:"#94a3b8"}}>{data.pockets.length} kantong aktif</p>
                </div>
                <button onClick={()=>setShowNewPkt(v=>!v)} style={{
                  padding:"8px 16px",borderRadius:50,border:"1.5px solid #6366f1",
                  background:showNewPkt?"#6366f1":"transparent",
                  color:showNewPkt?"#fff":"#6366f1",fontSize:13,fontWeight:700,cursor:"pointer"
                }}>
                  {showNewPkt?"✕ Batal":"+ Kantong"}
                </button>
              </div>
              {showNewPkt && (
                <div style={{marginTop:14,paddingTop:14,borderTop:"1px solid #e0e7ff"}}>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
                    <div>
                      <label style={{...S.label,color:"#6366f1"}}>Nama Kantong</label>
                      <input style={S.input} value={newPocket.name} onChange={e=>setNewPocket({...newPocket,name:e.target.value})} placeholder="cth: Dana Darurat"/>
                    </div>
                    <div>
                      <label style={{...S.label,color:"#6366f1"}}>Target (opsional)</label>
                      <input style={S.input} value={newPocket.target} inputMode="numeric"
                        onChange={e=>setNewPocket({...newPocket,target:fmtI(e.target.value)})} placeholder="Rp 0"/>
                    </div>
                  </div>
                  <button onClick={addPocket} disabled={!newPocket.name.trim()} style={{
                    width:"100%",padding:"10px",borderRadius:10,border:"none",fontSize:13,fontWeight:700,
                    cursor:newPocket.name.trim()?"pointer":"not-allowed",
                    background:newPocket.name.trim()?"#6366f1":"#e2e8f0",color:"#fff"
                  }}>
                    Buat Kantong
                  </button>
                </div>
              )}
            </div>

            {data.pockets.length===0 ? (
              <div style={{...S.card,textAlign:"center",padding:"3rem 1rem"}}>
                <p style={{fontSize:32,margin:"0 0 8px"}}>🏦</p>
                <p style={{margin:0,fontSize:14,fontWeight:700,color:"#0f172a"}}>Belum ada kantong tabungan</p>
                <p style={{margin:"4px 0 0",fontSize:13,color:"#94a3b8"}}>Klik "+ Kantong" di atas</p>
              </div>
            ) : data.pockets.map(p=>{
              const bal=getPocketBalance(p.id), target=p.target||0;
              const pct=target>0?Math.min((bal/target)*100,100):0;
              const pktTxs=data.transactions.filter(t=>t.pocketId===p.id).slice(0,5);
              return (
                <div key={p.id} style={{...S.card,marginBottom:"1rem"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:target>0?12:8}}>
                    <div>
                      <p style={{margin:"0 0 2px",fontSize:13,fontWeight:700,color:"#0f172a"}}>{p.name}</p>
                      <p style={{margin:0,fontSize:22,fontWeight:700,color:"#4338ca",letterSpacing:"-0.02em"}}>{fmt(bal)}</p>
                      {target>0 && <p style={{margin:"2px 0 0",fontSize:11,color:"#94a3b8"}}>Target: {fmt(target)}</p>}
                    </div>
                    <div style={{display:"flex",gap:6,alignItems:"center"}}>
                      {delPocket===p.id ? (
                        <>
                          <button onClick={()=>deletePocket(p.id)} style={{padding:"5px 12px",borderRadius:8,border:"none",background:"#ef4444",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer"}}>Hapus</button>
                          <button onClick={()=>setDelPocket(null)} style={{padding:"5px 10px",borderRadius:8,border:"1px solid #e2e8f0",background:"#fff",color:"#64748b",fontSize:12,cursor:"pointer"}}>Batal</button>
                        </>
                      ) : (
                        <button onClick={()=>setDelPocket(p.id)} style={{width:28,height:28,borderRadius:6,border:"1px solid #f1f5f9",background:"#f8fafc",color:"#cbd5e1",cursor:"pointer",fontSize:14,display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
                      )}
                    </div>
                  </div>
                  {target>0 && (
                    <div style={{marginBottom:14}}>
                      <div style={{height:8,background:"#f1f5f9",borderRadius:6,overflow:"hidden",marginBottom:5}}>
                        <div style={{height:"100%",width:`${pct}%`,background:pct>=100?"#10b981":"#6366f1",borderRadius:6,transition:"width 0.3s"}}/>
                      </div>
                      <div style={{display:"flex",justifyContent:"space-between"}}>
                        <span style={{fontSize:11,color:"#64748b"}}>{Math.round(pct)}% tercapai</span>
                        <span style={{fontSize:11,color:"#94a3b8"}}>{fmt(Math.max(target-bal,0))} lagi</span>
                      </div>
                    </div>
                  )}
                  <div style={{display:"flex",gap:8,marginBottom:pktTxs.length>0?14:0}}>
                    <button onClick={()=>{setForm({type:"savings",amount:"",category:"",pocketId:p.id,savingsDir:"deposit",date:today.toISOString().split("T")[0],note:""});setShowAdd(true);window.scrollTo({top:0,behavior:"smooth"});}}
                      style={{flex:1,padding:"9px",borderRadius:9,border:"1.5px solid #6366f1",background:"#eef2ff",color:"#4338ca",fontSize:13,fontWeight:700,cursor:"pointer"}}>
                      ⊕ Setor
                    </button>
                    <button onClick={()=>{setForm({type:"savings",amount:"",category:"",pocketId:p.id,savingsDir:"withdraw",date:today.toISOString().split("T")[0],note:""});setShowAdd(true);window.scrollTo({top:0,behavior:"smooth"});}}
                      disabled={bal<=0}
                      style={{flex:1,padding:"9px",borderRadius:9,border:"1.5px solid",
                        borderColor:bal>0?"#e2e8f0":"#f1f5f9",background:"#fff",
                        color:bal>0?"#64748b":"#cbd5e1",fontSize:13,fontWeight:700,cursor:bal>0?"pointer":"not-allowed"}}>
                      ⊖ Tarik
                    </button>
                  </div>
                  {pktTxs.length>0 && (
                    <div style={{borderTop:"1px solid #f1f5f9",paddingTop:12}}>
                      <p style={{margin:"0 0 8px",fontSize:10,color:"#94a3b8",fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Riwayat Terakhir</p>
                      {pktTxs.map((t,i)=>(
                        <div key={t.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 0",borderBottom:i<pktTxs.length-1?"1px solid #f8fafc":"none"}}>
                          <div>
                            <span style={{fontSize:12,fontWeight:600,color:"#0f172a"}}>{t.type==="savings_deposit"?"Setor":"Tarik"}{t.note&&` · ${t.note}`}</span>
                            <span style={{fontSize:11,color:"#94a3b8",marginLeft:8}}>{new Date(t.date).toLocaleDateString("id-ID",{day:"numeric",month:"short"})}</span>
                          </div>
                          <span style={{fontSize:13,fontWeight:700,color:t.type==="savings_deposit"?"#6366f1":"#8b5cf6"}}>
                            {t.type==="savings_deposit"?"+":"-"}{fmt(t.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        <p style={{textAlign:"center",fontSize:11,color:"#cbd5e1",marginTop:"1.5rem"}}>
          💾 Data tersimpan di browser lokal Anda
        </p>
      </div>
    </div>
  );
}