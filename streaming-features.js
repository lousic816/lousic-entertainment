(() => {
  "use strict";
  const music=document.getElementById("music-list");
  if(!music)return;
  const cfg=window.LOUSIC_CONFIG||{};
  const db=window.supabase&&cfg.supabaseUrl&&cfg.supabaseAnonKey?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const KQ="lousic-listening-queue-v1",KR="lousic-recently-played-v1",KV="lousic-fan-voter-id-v1";
  const read=key=>{try{const v=JSON.parse(localStorage.getItem(key)||"null");return Array.isArray(v)?v:[];}catch(_){return[];}};
  const write=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));}catch(_){}};
  let queue=read(KQ),recent=read(KR),current=null,verified=new Set(),chartTimer=null;

  const toolbar=document.querySelector("#music .music-discovery");
  const charts=document.getElementById("music-rankings");
  if(charts){
    charts.innerHTML=`
      <div class="section-heading"><div><p class="eyebrow">THE LOUSIC CHARTS</p><h2>Weekly Top 50</h2></div><p class="section-note">Ranked by streams recorded this week in Malawi.</p></div>
      <div class="ranking-columns">
        <div class="ranking-panel"><h3>Weekly chart</h3><div class="ranking-scroll"><table class="top50-table"><thead><tr><th>#</th><th>Song</th><th>Artist</th><th>Streams</th><th>Vote</th></tr></thead><tbody id="top50-list"><tr><td colspan="5">Loading charts…</td></tr></tbody></table></div></div>
        <div class="ranking-panel"><h3>Fan favourite</h3><p class="muted">One vote per visitor each week.</p><div id="fan-vote-results" class="ranking-list"><p class="muted">Loading votes…</p></div></div>
      </div>
      <div class="ranking-panel trending-panel"><h3>Popular songs</h3><div id="trending-list" class="ranking-list"><p class="muted">Loading music…</p></div></div><div id="artist-directory" hidden></div>`;
    const musicSection=document.getElementById("music");
    if(musicSection)musicSection.parentNode.insertBefore(charts,musicSection);
  }
  const hub=document.createElement("section");hub.className="listening-hub";
  hub.innerHTML='<div class="listening-hub-column"><h3>Recently played</h3><div id="recently-played-list"><p class="muted">Your listening history will appear here.</p></div></div><div class="listening-hub-column"><h3>Listening queue</h3><div id="listening-queue-list"><p class="muted">Your queue is empty.</p></div></div>';
  if(toolbar)toolbar.insertAdjacentElement("afterend",hub);
  const chips=document.createElement("div");chips.className="genre-chip-list";chips.id="genre-chip-list";if(toolbar)toolbar.appendChild(chips);

  function songs(){return Array.from(music.querySelectorAll(".music-card")).map(card=>{const t=card.querySelector(".card-content h3"),a=card.querySelector(".card-content > .muted"),im=card.querySelector(".cover img");if(a&&!a.dataset.artistName)a.dataset.artistName=a.firstChild?.textContent.trim()||a.textContent.trim();return{id:card.id.replace(/^song-/,""),title:t?.textContent.trim()||"Untitled",artist:a?.dataset.artistName||a?.textContent.trim()||"Unknown artist",cover:im?.src||"",card};});}
  function find(id){return songs().find(s=>String(s.id)===String(id));}
  function getVoter(){
    try{let id=localStorage.getItem(KV);if(!id){id=crypto.randomUUID?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==="x"?r:(r&3|8)).toString(16);});localStorage.setItem(KV,id);}return id;}
    catch(_){return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==="x"?r:(r&3|8)).toString(16);});}
  }
  function renderHub(){
    const all=songs(),recentEl=$("recently-played-list"),queueEl=$("listening-queue-list");
    const r=recent.map(id=>all.find(s=>String(s.id)===String(id))).filter(Boolean).slice(0,5);
    const q=queue.map(id=>all.find(s=>String(s.id)===String(id))).filter(Boolean);
    if(recentEl)recentEl.innerHTML=r.length?r.map(s=>'<button type="button" class="history-item play-history" data-song-id="'+esc(s.id)+'"><span><b>'+esc(s.title)+'</b><small>'+esc(s.artist)+'</small></span><span>▶</span></button>').join(""):'<p class="muted">Your listening history will appear here.</p>';
    if(queueEl)queueEl.innerHTML=q.length?q.map((s,i)=>'<div class="history-item"><span><b>'+(i+1)+'. '+esc(s.title)+'</b><small>'+esc(s.artist)+'</small></span><span class="queue-actions"><button type="button" class="play-queued" data-song-id="'+esc(s.id)+'">Play</button><button type="button" class="remove-queued" data-song-id="'+esc(s.id)+'" aria-label="Remove from queue">×</button></span></div>').join(""):'<p class="muted">Your queue is empty.</p>';
  }
  function decorate(){
    const all=songs(),genres=new Set();
    all.forEach(s=>{
      const actions=s.card.querySelector(".platform-song-actions");
      if(actions&&!actions.querySelector(".queue-song")){const b=document.createElement("button");b.type="button";b.className="queue-song";b.textContent="＋ Add to queue";actions.appendChild(b);}
      if(actions&&!actions.querySelector(".share-song-card")){const b=document.createElement("button");b.type="button";b.className="share-song-card";b.textContent="▧ Share card";actions.appendChild(b);}
      const artistLine=s.card.querySelector(".card-content > .muted");
      if(artistLine){const ok=verified.has(s.artist.toLowerCase()),old=artistLine.querySelector(".verified-badge");if(ok&&!old){const badge=document.createElement("span");badge.className="verified-badge";badge.textContent="✓ Verified";artistLine.append(" ",badge);}else if(!ok&&old)old.remove();}
      const g=s.card.querySelector(".song-genre");if(g)genres.add(g.textContent.trim());
    });
    const select=$("genre-filter");
    chips.innerHTML='<button type="button" class="genre-chip '+(!select?.value?"active":"")+'" data-genre-chip="">All genres</button>'+[...genres].sort().map(g=>'<button type="button" class="genre-chip '+(select?.value===g?"active":"")+'" data-genre-chip="'+esc(g)+'">'+esc(g)+'</button>').join("");
    renderHub();
  }
  async function loadVerified(){
    if(!db)return;const {data,error}=await db.from("verified_artists").select("artist_name").eq("verified",true);if(error)return;
    verified=new Set((data||[]).map(x=>String(x.artist_name).trim().toLowerCase()));decorate();renderWeekly();
  }
  function renderPopular(){
    const target=$("trending-list");if(!target)return;
    const list=songs().map(s=>({...s,streams:Number((s.card.querySelector(".stream-count")?.textContent||"0").replace(/,/g,""))})).sort((a,b)=>b.streams-a.streams).slice(0,6);
    target.innerHTML=list.length?list.map((s,i)=>'<a class="trending-item" href="#song-'+encodeURIComponent(s.id)+'"><span class="trending-rank">'+(i+1)+'</span><span><strong>'+esc(s.title)+'</strong><small>'+esc(s.artist)+'</small></span><b>'+s.streams.toLocaleString()+' streams</b></a>').join(""):'<p class="muted">Popular songs will appear here.</p>';
  }
  async function renderWeekly(){
    const target=$("top50-list");if(!db||!target)return;
    const {data,error}=await db.rpc("get_weekly_song_charts");
    if(error){target.innerHTML='<tr><td colspan="5">Weekly charts are temporarily unavailable.</td></tr>';return;}
    const rows=data||[];
    target.innerHTML=rows.length?rows.map(s=>'<tr><td>'+Number(s.chart_position)+'</td><td><a href="#song-'+encodeURIComponent(s.song_id)+'">'+esc(s.title)+'</a></td><td>'+esc(s.artist)+(verified.has(String(s.artist).toLowerCase())?' <span class="verified-badge">✓ Verified</span>':'')+'</td><td>'+Number(s.weekly_streams||0).toLocaleString()+'</td><td><button type="button" class="weekly-vote-button" data-vote-song="'+esc(s.song_id)+'">Vote</button></td></tr>').join(""):'<tr><td colspan="5">No streams recorded this week yet. Be the first to listen.</td></tr>';
  }
  async function renderVotes(){
    const target=$("fan-vote-results");if(!db||!target)return;
    const {data,error}=await db.rpc("get_weekly_fan_votes");
    if(error){target.innerHTML='<p class="muted">Fan voting is temporarily unavailable.</p>';return;}
    const rows=data||[];
    target.innerHTML=rows.length?rows.map((s,i)=>'<div class="trending-item"><span class="trending-rank">'+(i+1)+'</span><span><strong>'+esc(s.title)+'</strong><small>'+esc(s.artist)+'</small></span><b>'+Number(s.vote_count).toLocaleString()+' votes</b></div>').join(""):'<p class="muted">No fan votes yet this week. Vote in the weekly chart.</p>';
  }
  function refreshCharts(){if(chartTimer)clearTimeout(chartTimer);chartTimer=setTimeout(()=>{renderPopular();renderWeekly();renderVotes();},250);}
  async function makeShareCard(song){
    const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=630;const ctx=canvas.getContext("2d");
    const bg=ctx.createLinearGradient(0,0,1200,630);bg.addColorStop(0,"#071a36");bg.addColorStop(1,"#1458d4");ctx.fillStyle=bg;ctx.fillRect(0,0,1200,630);
    ctx.fillStyle="rgba(255,255,255,.08)";ctx.beginPath();ctx.arc(1070,70,290,0,Math.PI*2);ctx.fill();
    let finished=false;
    const finish=()=>{if(finished)return;finished=true;
      ctx.fillStyle="#fff";ctx.font="700 34px Arial";ctx.fillText("LOUSIC",70,88);ctx.font="500 17px Arial";ctx.fillStyle="#b9d2ff";ctx.fillText("ENTERTAINMENT",72,118);
      ctx.font="700 58px Arial";ctx.fillStyle="#fff";ctx.fillText(song.title.length>24?song.title.slice(0,22)+"…":song.title,500,300,630);
      ctx.font="400 34px Arial";ctx.fillStyle="#d7e5ff";ctx.fillText(song.artist,502,360,620);ctx.font="700 20px Arial";ctx.fillStyle="#a9c8ff";ctx.fillText("LISTEN ON LOUSIC ENTERTAINMENT",502,455);
      canvas.toBlob(async blob=>{if(!blob)return;const name=(song.artist+"-"+song.title).replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase()||"lousic-song";const file=new File([blob],name+".png",{type:"image/png"});
        try{if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]}))await navigator.share({files:[file],title:song.title,text:"Listen on Lousic Entertainment"});else{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}catch(err){if(err.name!=="AbortError")console.error("Share card:",err);}
      },"image/png");
    };
    if(song.cover){const image=new Image();image.crossOrigin="anonymous";image.onload=()=>{ctx.save();ctx.beginPath();ctx.rect(70,175,360,360);ctx.clip();const scale=Math.max(360/image.width,360/image.height),w=image.width*scale,h=image.height*scale;ctx.drawImage(image,70+(360-w)/2,175+(360-h)/2,w,h);ctx.restore();finish();};image.onerror=finish;image.src=song.cover;setTimeout(()=>{if(!image.complete)finish();},1600);}else finish();
  }

  music.addEventListener("click",event=>{
    const card=event.target.closest(".music-card");if(!card)return;const id=card.id.replace(/^song-/,"");
    if(event.target.closest(".queue-song")){if(id!==current&&!queue.includes(id)){queue.push(id);write(KQ,queue);renderHub();}return;}
    if(event.target.closest(".share-song-card")){const s=find(id);if(s)makeShareCard(s);}
  });
  if(charts)charts.addEventListener("click",async event=>{
    const button=event.target.closest("[data-vote-song]");if(!button||!db)return;button.disabled=true;button.textContent="Voting…";
    const {data,error}=await db.rpc("cast_song_fan_vote",{p_song_id:Number(button.dataset.voteSong),p_voter_id:getVoter()});
    if(error){button.textContent="Try again";button.disabled=false;return;}
    button.textContent=data?"Voted ✓":"Already voted";button.disabled=true;await renderVotes();
  });
  hub.addEventListener("click",event=>{
    const play=event.target.closest(".play-history,.play-queued");
    if(play){const id=String(play.dataset.songId);queue=queue.filter(x=>String(x)!==id);write(KQ,queue);document.getElementById("song-"+id)?.querySelector(".player-play")?.click();renderHub();return;}
    const remove=event.target.closest(".remove-queued");if(remove){queue=queue.filter(x=>String(x)!==String(remove.dataset.songId));write(KQ,queue);renderHub();}
  });
  chips.addEventListener("click",event=>{
    const chip=event.target.closest("[data-genre-chip]");if(!chip)return;const select=$("genre-filter");if(select){select.value=chip.dataset.genreChip;select.dispatchEvent(new Event("change"));}
    chips.querySelectorAll(".genre-chip").forEach(item=>item.classList.toggle("active",item===chip));
  });
  window.addEventListener("lousic:song-played",event=>{const id=String(event.detail?.id||"");if(!id)return;current=id;recent=[id,...recent.filter(x=>String(x)!==id)].slice(0,20);write(KR,recent);renderHub();});
  window.addEventListener("lousic:song-ended",event=>{const ended=String(event.detail?.id||"");if(current===ended)current=null;while(queue.length){const next=String(queue.shift());if(next!==ended&&find(next)){write(KQ,queue);renderHub();setTimeout(()=>document.getElementById("song-"+next)?.querySelector(".player-play")?.click(),180);return;}}write(KQ,queue);renderHub();});
  const observer=new MutationObserver(()=>{decorate();refreshCharts();});observer.observe(music,{childList:true,subtree:true});
  decorate();renderHub();renderPopular();refreshCharts();loadVerified();
})();