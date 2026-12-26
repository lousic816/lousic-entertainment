(() => {
 "use strict";
 const cfg=window.LOUSIC_CONFIG||{};
 if(!window.supabase||!cfg.appwriteEndpoint||!cfg.appwriteProjectId)return;
 const db=window.supabase.createClient(cfg.appwriteEndpoint,cfg.appwriteProjectId);
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 function addPanels(){
  const root=$("analytics-panel");if(!root||$("lousic-extra-analytics"))return;
  const section=document.createElement("section");section.id="lousic-extra-analytics";section.className="admin-panel lousic-extra-analytics";
  section.innerHTML='<p class="eyebrow">AUDIENCE INSIGHTS</p><h2>Genre performance &amp; recent listening</h2><div class="analytics-chart-grid"><div><h3>Streams by genre</h3><div id="genre-performance-chart" class="horizontal-chart"><p class="muted">Loading…</p></div></div><div><h3>Streams over the last 7 days</h3><div id="recent-stream-chart" class="horizontal-chart"><p class="muted">Loading…</p></div></div></div><p id="extra-analytics-note" class="muted" role="status"></p>';
  root.appendChild(section);
 }
 async function load(){
  addPanels();
  const genreEl=$("genre-performance-chart"),recentEl=$("recent-stream-chart"),note=$("extra-analytics-note");
  if(!genreEl||!recentEl)return;
  genreEl.textContent="Loading genre performance…";recentEl.textContent="Loading recent listening…";
  try{
   const session=await db.auth.getSession();
   if(session.error||!session.data.session){genreEl.textContent="Sign in as admin to view insights.";recentEl.textContent="Admin access required.";return;}
   const access=await db.rpc("is_lousic_admin");
   if(access.error||access.data!==true){genreEl.textContent="Admin access required.";recentEl.textContent="Admin access required.";return;}
   const [songRes,eventRes]=await Promise.all([
    db.from("songs").select("id,genre,published,stream_count"),
    db.from("song_stream_events").select("song_id,streamed_at").order("streamed_at",{ascending:false}).limit(5000)
   ]);
   if(songRes.error)throw songRes.error;
   const songs=(songRes.data||[]).filter(s=>s.published===true);
   const genreTotals=new Map();
   songs.forEach(s=>{const g=(s.genre||"Uncategorised").trim()||"Uncategorised";const row=genreTotals.get(g)||{streams:0,songs:0};row.streams+=Number(s.stream_count||0);row.songs++;genreTotals.set(g,row);});
   const genreRows=[...genreTotals.entries()].sort((a,b)=>b[1].streams-a[1].streams).slice(0,8),maxGenre=Math.max(1,...genreRows.map(x=>x[1].streams));
   genreEl.innerHTML=genreRows.length?genreRows.map(([name,row])=>'<div class="chart-row"><div class="chart-label"><strong>'+esc(name)+'</strong><small>'+row.streams.toLocaleString()+' streams · '+row.songs+' published song'+(row.songs===1?"":"s")+'</small></div><div class="chart-track"><span style="width:'+Math.max(row.streams?2:0,row.streams/maxGenre*100)+'%"></span></div></div>').join(""):'<p class="muted">No published songs to chart yet.</p>';
   if(eventRes.error){recentEl.textContent="Recent stream events could not be loaded: "+(eventRes.error.message||"database permission or table issue");if(note)note.textContent="Genre totals use published-song counters. Recent activity needs readable stream-event records.";return;}
   const days=[];const today=new Date();for(let i=6;i>=0;i--){const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()-i);days.push({key:dayKey(d),label:d.toLocaleDateString(undefined,{weekday:"short"}),count:0});}
   const byDay=new Map(days.map(d=>[d.key,d])),songIds=new Set(songs.map(s=>String(s.id)));
   (eventRes.data||[]).forEach(e=>{if(!songIds.has(String(e.song_id))||!e.streamed_at)return;const date=new Date(e.streamed_at);if(Number.isNaN(date.getTime()))return;const day=byDay.get(dayKey(date));if(day)day.count++;});
   const maxDay=Math.max(1,...days.map(d=>d.count));
   recentEl.innerHTML=days.map(d=>'<div class="chart-row"><div class="chart-label"><strong>'+esc(d.label)+'</strong><small>'+d.count.toLocaleString()+' recorded streams</small></div><div class="chart-track"><span style="width:'+Math.max(d.count?2:0,d.count/maxDay*100)+'%"></span></div></div>').join("");
   if(note)note.textContent="Genre totals use song stream counters. Recent activity uses recorded stream events (up to the latest 5,000).";
  }catch(error){
   console.error("Lousic audience analytics failed:",error);
   if(genreEl.textContent.startsWith("Loading"))genreEl.textContent="Could not load genre performance: "+(error?.message||"Unknown error");
   if(recentEl.textContent.startsWith("Loading"))recentEl.textContent="Could not load recent listening: "+(error?.message||"Unknown error");
   if(note)note.textContent="Refresh to retry. Existing music and counters have not been changed.";
  }
 }
 async function start(){addPanels();await load();const refresh=$("refresh-analytics-btn");if(refresh)refresh.addEventListener("click",load);const login=$("login-form");if(login)login.addEventListener("submit",()=>setTimeout(load,700));const logout=$("logout-btn");if(logout)logout.addEventListener("click",()=>{const s=$("lousic-extra-analytics");if(s)s.hidden=true;});}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();