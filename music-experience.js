(() => {
  "use strict";
  const pageView = new URLSearchParams(location.search).get("view");
  if (pageView && !["music", "charts"].includes(pageView)) return;
  const music=document.getElementById("music-list");
  if(!music)return;
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const recentKey="lousic-recently-played-v1";
  const readRecent=()=>{try{const x=JSON.parse(localStorage.getItem(recentKey)||"[]");return Array.isArray(x)?x.map(String):[];}catch(_){return[];}};
  const getSongs=()=>Array.from(music.querySelectorAll(".music-card")).map(card=>{
    const title=card.querySelector(".card-content h3"),artist=card.querySelector(".card-content > .muted"),genre=card.querySelector(".song-genre"),cover=card.querySelector(".cover img"),streams=card.querySelector(".stream-count");
    return{id:String(card.id.replace(/^song-/,"")),title:title?.textContent.trim()||"Untitled",artist:artist?.textContent.trim()||"Unknown artist",genre:genre?.textContent.trim()||"",cover:cover?.src||"",streams:Number(streams?.textContent||0),card};
  });
  const player=document.createElement("section");
  player.className="lousic-now-playing";
  player.id="lousic-now-playing";
  player.hidden=true;
  player.setAttribute("role","dialog");
  player.setAttribute("aria-modal","true");
  player.setAttribute("aria-label","Now playing");
  player.innerHTML='<button type="button" class="now-playing-close" aria-label="Close player">×</button><div class="now-playing-inner"><img class="now-playing-cover" alt=""><p class="eyebrow">NOW PLAYING ON LOUSIC</p><h2 class="now-playing-title"></h2><p class="now-playing-artist"></p><div class="now-playing-progress"><span class="now-playing-current">0:00</span><input type="range" min="0" max="100" value="0" step="0.1" aria-label="Seek through song"><span class="now-playing-duration">0:00</span></div><button type="button" class="now-playing-toggle">Ⅱ Pause</button><p class="now-playing-hint">Playback is controlled by the song player.</p></div>';
  document.body.appendChild(player);
  const cover=player.querySelector(".now-playing-cover"),title=player.querySelector(".now-playing-title"),artist=player.querySelector(".now-playing-artist"),seek=player.querySelector('input[type="range"]'),current=player.querySelector(".now-playing-current"),duration=player.querySelector(".now-playing-duration"),toggle=player.querySelector(".now-playing-toggle");
  let active=null,raf=0;
  function decorateCards(){music.querySelectorAll(".music-card").forEach(card=>{const controls=card.querySelector(".custom-player");if(controls&&!controls.querySelector(".open-now-playing")){const b=document.createElement("button");b.type="button";b.className="open-now-playing";b.textContent="⛶ Full-screen player";controls.appendChild(b);}});}
  music.addEventListener("click",e=>{const button=e.target.closest(".open-now-playing");if(!button)return;const card=button.closest(".music-card");const song=getSongs().find(s=>s.card===card);if(song)open(song);});
  const time=s=>Number.isFinite(s)?Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"):"0:00";
  function sync(){
    if(!active)return;
    const audio=active.card.querySelector("audio.song-audio");
    if(!audio)return;
    seek.value=audio.duration?String(audio.currentTime/audio.duration*100):"0";
    current.textContent=time(audio.currentTime);duration.textContent=time(audio.duration);
    toggle.textContent=audio.paused?"▶ Play":"Ⅱ Pause";
    if(!player.hidden)raf=requestAnimationFrame(sync);
  }
  function open(song){
    active=song;const audio=song.card.querySelector("audio.song-audio");
    cover.src=song.cover;cover.hidden=!song.cover;cover.alt="Cover for "+song.title;
    title.textContent=song.title;artist.textContent=song.artist;
    player.hidden=false;document.body.classList.add("now-playing-open");
    cancelAnimationFrame(raf);sync();
    player.querySelector(".now-playing-close").focus();
    if(audio){audio.addEventListener("timeupdate",sync);audio.addEventListener("play",sync);audio.addEventListener("pause",sync);audio.addEventListener("ended",sync);}
  }
  function close(){player.hidden=true;document.body.classList.remove("now-playing-open");cancelAnimationFrame(raf);active=null;}
  player.querySelector(".now-playing-close").addEventListener("click",close);
  player.addEventListener("click",e=>{if(e.target===player)close();});
  toggle.addEventListener("click",()=>{if(active)active.card.querySelector(".player-play")?.click();});
  seek.addEventListener("input",()=>{if(!active)return;const a=active.card.querySelector("audio.song-audio");if(a&&a.duration)a.currentTime=a.duration*(Number(seek.value)/100);});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!player.hidden)close();});
  window.addEventListener("lousic:song-played",e=>{const id=String(e.detail?.id||"");const song=getSongs().find(s=>s.id===id);if(song){active=song;if(!player.hidden)open(song);}});
  const rec=document.createElement("section");
  rec.className="section lousic-recommendations";
  rec.id="recommended-for-you";
  rec.innerHTML='<div class="section-heading"><div><p class="eyebrow">YOUR NEXT LISTEN</p><h2>Recommended for you</h2></div><p class="section-note">Suggestions based on genres you play and popular releases.</p></div><div class="recommendation-grid" id="recommendation-list"><p class="muted">Finding music for you…</p></div>';
  const musicSection=music.closest(".section");
  if(musicSection)musicSection.insertAdjacentElement("afterend",rec);

  // Recently played artwork row and persistent compact player.
  const recent=document.createElement("section");
  recent.className="section lousic-recently-played";
  recent.id="recently-played";
  recent.innerHTML='<div class="section-heading"><div><p class="eyebrow">PICK UP WHERE YOU LEFT OFF</p><h2>Recently played</h2></div></div><div class="recently-played-grid" id="recently-played-list"><p class="muted">Your listening history will appear here.</p></div>';
  if(musicSection)musicSection.insertAdjacentElement("afterend",recent);
  if(musicSection)musicSection.insertAdjacentElement("afterend",rec);

  const mini=document.createElement("aside");
  mini.className="lousic-mini-player";
  mini.id="lousic-mini-player";
  mini.hidden=true;
  mini.innerHTML='<img class="mini-player-cover" alt=""><button type="button" class="mini-player-track" aria-label="Open full player"><strong class="mini-player-title"></strong><span class="mini-player-artist"></span></button><input class="mini-player-seek" type="range" min="0" max="100" value="0" step="0.1" aria-label="Song progress"><button type="button" class="mini-player-toggle" aria-label="Pause">Ⅱ</button>';
  document.body.appendChild(mini);
  const miniCover=mini.querySelector(".mini-player-cover"),miniTitle=mini.querySelector(".mini-player-title"),miniArtist=mini.querySelector(".mini-player-artist"),miniSeek=mini.querySelector(".mini-player-seek"),miniToggle=mini.querySelector(".mini-player-toggle");
  let miniSong=null;
  const activeAudio=()=>miniSong?.card.querySelector("audio.song-audio");
  function updateMini(){
    const audio=activeAudio();
    if(!audio)return;
    mini.hidden=false;
    miniSeek.value=audio.duration?String(audio.currentTime/audio.duration*100):"0";
    miniToggle.textContent=audio.paused?"▶":"Ⅱ";
    miniToggle.setAttribute("aria-label",audio.paused?"Play":"Pause");
  }
  function setMini(song){
    if(!song)return;
    miniSong=song;
    miniCover.src=song.cover||"";
    miniCover.hidden=!song.cover;
    miniCover.alt="Cover for "+song.title;
    miniTitle.textContent=song.title;
    miniArtist.textContent=song.artist;
    mini.hidden=false;
    const history=[song.id,...readRecent().filter(id=>id!==song.id)].slice(0,12);
    try{localStorage.setItem(recentKey,JSON.stringify(history));}catch(_){}
    renderRecentlyPlayed();
    updateMini();
    const audio=activeAudio();
    if(audio){
      audio.addEventListener("timeupdate",updateMini);
      audio.addEventListener("durationchange",updateMini);
      audio.addEventListener("play",updateMini);
      audio.addEventListener("pause",updateMini);
      audio.addEventListener("ended",updateMini);
    }
  }
  miniToggle.addEventListener("click",()=>{if(miniSong)miniSong.card.querySelector(".player-play")?.click();});
  mini.querySelector(".mini-player-track").addEventListener("click",()=>{if(miniSong)open(miniSong);});
  miniCover.addEventListener("click",()=>{if(miniSong)open(miniSong);});
  miniSeek.addEventListener("input",()=>{const audio=activeAudio();if(audio&&audio.duration)audio.currentTime=audio.duration*Number(miniSeek.value)/100;});
  function renderRecentlyPlayed(){
    const target=$("recently-played-list");if(!target)return;
    const all=getSongs(),items=readRecent().map(id=>all.find(song=>song.id===id)).filter(Boolean).slice(0,8);
    target.innerHTML=items.length?items.map(song=>'<button type="button" class="recently-played-card" data-song-id="'+esc(song.id)+'"><span class="recently-played-art">'+(song.cover?'<img src="'+esc(song.cover)+'" alt="">':'<span>L</span>')+'</span><strong>'+esc(song.title)+'</strong><small>'+esc(song.artist)+'</small></button>').join(""):'<p class="muted">Play a song and it will appear here.</p>';
  }
  recent.addEventListener("click",e=>{const card=e.target.closest("[data-song-id]");if(!card)return;document.getElementById("song-"+card.dataset.songId)?.querySelector(".player-play")?.click();});
  window.addEventListener("lousic:song-played",e=>{
    const song=getSongs().find(s=>s.id===String(e.detail?.id||""));
    if(song)setMini(song);
  });
  renderRecentlyPlayed();
  function renderRecommendations(){
    const all=getSongs(),history=readRecent(),historySongs=history.map(id=>all.find(s=>s.id===id)).filter(Boolean);
    const genreCounts=new Map();historySongs.forEach(s=>{if(s.genre)genreCounts.set(s.genre,(genreCounts.get(s.genre)||0)+1);});
    const preferred=[...genreCounts.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0].toLowerCase());
    const recentSet=new Set(history.slice(0,4));
    const picks=all.filter(s=>!recentSet.has(s.id)).sort((a,b)=>{
      const ap=preferred.includes(a.genre.toLowerCase())?1:0,bp=preferred.includes(b.genre.toLowerCase())?1:0;
      return bp-ap||b.streams-a.streams;
    }).slice(0,4);
    const target=$("recommendation-list");if(!target)return;
    target.innerHTML=picks.length?picks.map(s=>'<article class="recommendation-card"><a class="recommendation-art" href="#song-'+encodeURIComponent(s.id)+'">'+(s.cover?'<img src="'+esc(s.cover)+'" alt="">':'<span>L</span>')+'</a><div><strong>'+esc(s.title)+'</strong><small>'+esc(s.artist)+'</small>'+(s.genre?'<small>'+esc(s.genre)+'</small>':'')+'<a class="recommendation-play" href="#song-'+encodeURIComponent(s.id)+'">Listen now ↗</a></div></article>').join(""):'<p class="muted">More recommendations will appear when music is published.</p>';
  }
  rec.addEventListener("click",e=>{const a=e.target.closest(".recommendation-play");if(!a)return;e.preventDefault();const id=decodeURIComponent(a.getAttribute("href").slice("#song-".length));document.getElementById("song-"+id)?.querySelector(".player-play")?.click();});
  window.addEventListener("lousic:song-played",renderRecommendations);
  const observer=new MutationObserver(()=>{decorateCards();renderRecommendations();});observer.observe(music,{childList:true,subtree:true});
  decorateCards();renderRecommendations();
})();