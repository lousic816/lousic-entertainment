(() => {
 "use strict";
 const cfg=window.LOUSIC_CONFIG||{};
 if(!window.supabase||!cfg.appwriteEndpoint||!cfg.appwriteProjectId)return;
 const db=window.supabase.createClient(cfg.appwriteEndpoint,cfg.appwriteProjectId);
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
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
  const session=await db.auth.getSession();
  if(session.error||!session.data.session){genreEl.textContent="Sign in as admin to view insights.";recentEl.textContent="Admin access required.";return;}
  const access=await db.rpc("is_lousic_admin");
  if(access.error||access.data!==true){genreEl.textContent="Admin access required.";recentEl.textContent="Admin access required.";return;}
  const [songRes,eventRes]=await Promise.all([
   db.from("songs").select("id,genre,published"),
   db.from("song_stream_events").select("song_id,streamed_at").order("streamed_at",{ascending:false}).limit(5000)
  ]);
  if(songRes.error){genreEl.textContent="Could not load genre data.";recentEl.textContent="Could not load stream data.";return;}
  const songs=(songRes.data||[]).filter(s=>s.published===true),songMap=new Map(songs.map(s=>[String(s.id),s]));
  const genreCounts=new Map();songs.forEach(s=>{const g=(s.genre||"Uncategorised").trim()||"Uncategorised";genreCounts.set(g,(genreCounts.get(g)||0)+1);});
  const genreRows=[...genreCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8),maxGenre=Math.max(1,...genreRows.map(x=>x[1]));
  genreEl.innerHTML=genreRows.length?genreRows.map(([name,count])=>'<div class="chart-row"><div class="chart-label"><strong>'+esc(name)+'</strong><small>'+count+' published song'+(count===1?"":"s")+'</small></div><div class="chart-track"><span style="width:'+Math.max(2,count/maxGenre*100)+'%"></span></div></div>').join(""):'<p class="muted">No genre data available yet.</p>';
  if(eventRes.error){recentEl.innerHTML='<p class="muted">Recent stream events are not available through the current database permissions.</p>';if(note)note.textContent="Genre totals use published songs. Recent activity requires readable stream-event records for the admin account.";return;}
  const days=[];const today=new Date();for(let i=6;i>=0;i--){const d=new Date(today);d.setDate(today.getDate()-i);days.push({key:d.toISOString().slice(0,10),label:d.toLocaleDateString(undefined,{weekday:"short"}),count:0});}
  const byDay=new Map(days.map(d=>[d.key,d]));
  (eventRes.data||[]).forEach(e=>{const song=songMap.get(String(e.song_id));if(!song||!e.streamed_at)return;const key=new Date(e.streamed_at).toISOString().slice(0,10);if(byDay.has(key))byDay.get(key).count++;});
  const maxDay=Math.max(1,...days.map(d=>d.count));
  recentEl.innerHTML=days.map(d=>'<div class="chart-row"><div class="chart-label"><strong>'+esc(d.label)+'</strong><small>'+d.count.toLocaleString()+' streams</small></div><div class="chart-track"><span style="width:'+Math.max(d.count?2:0,d.count/maxDay*100)+'%"></span></div></div>').join("");
  if(note)note.textContent="Recent activity is based on recorded song_stream_events from the last seven calendar days. The chart displays up to 5,000 latest events.";
 }
 async function start(){addPanels();await load();const refresh=$("refresh-analytics-btn");if(refresh)refresh.addEventListener("click",load);const login=$("login-form");if(login)login.addEventListener("submit",()=>setTimeout(load,700));const logout=$("logout-btn");if(logout)logout.addEventListener("click",()=>{const s=$("lousic-extra-analytics");if(s)s.hidden=true;});}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();