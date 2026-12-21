(()=>{"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const cfg=window.LOUSIC_CONFIG||{},db=window.supabase&&cfg.appwriteEndpoint&&cfg.appwriteProjectId?window.supabase.createClient(cfg.appwriteEndpoint,cfg.appwriteProjectId):null;
const esc=v=>String(v??"").replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=v=>{try{const u=new URL(v);return ["https:","http:"].includes(u.protocol)?u.href:""}catch{return""}};
const fmt=n=>Number.isFinite(n)?Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0"):"0:00";
const cards=()=>$$(".music-card");
const idOf=c=>String(c?.id||c?.dataset?.songId||"").replace(/^song-/,"");
const trackInfo=c=>({id:idOf(c),title:c?.querySelector(".card-content h3,.track-details strong,.album-info h3")?.textContent?.trim()||"Unknown track",artist:c?.querySelector(".card-content>.muted,.track-details small,.album-info p")?.textContent?.trim()||"Unknown artist",cover:c?.querySelector(".cover img,.album-cover")?.src||"",audio:c?.querySelector("audio.song-audio")});
let activeAudio=null,session=null,verified=new Set(),chartType="songs",chartGenre="all",statsHistory=[];
const FOLLOWS="lousic-followed-artists-v1",HISTORY="lousic-listen-history-v1";
function read(key){try{const x=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(x)?x:[]}catch{return[]}}
function addStatsSection(){
 const lib=$("#library");if(!lib||$("#listener-stats"))return;
 const section=document.createElement("section");section.id="listener-stats";section.className="public-content-section streaming-stats-section";
 section.innerHTML='<div class="public-section-heading next-section-heading"><div><p class="public-overline">07 / YOUR LISTENING</p><h2>Your listening <em>insights.</em></h2><p>A personal snapshot of the music you have played on this device.</p></div><span class="section-side-label">LISTENER DASHBOARD</span></div><div id="streaming-stats-content" class="streaming-stats-grid"></div><div id="streaming-stats-lists" class="streaming-stats-lists"></div>';
 lib.insertAdjacentElement("afterend",section);
 const rail=$(".rail-secondary");if(rail&&!rail.querySelector('a[href="#listener-stats"]')){const a=document.createElement("a");a.href="#listener-stats";a.innerHTML="<b>◷</b><span>Listening stats</span>";rail.prepend(a)}
 const mobile=$(".public-mobile-nav");if(mobile&&!mobile.querySelector('a[href="#listener-stats"]')){const a=document.createElement("a");a.href="#listener-stats";a.innerHTML="<b>◴</b><span>Stats</span>";mobile.append(a)}
}
function renderStats(){
 const root=$("#streaming-stats-content"),lists=$("#streaming-stats-lists");if(!root||!lists)return;
 statsHistory=read(HISTORY).filter(x=>x&&x.playedAt&&Number.isFinite(new Date(x.playedAt).getTime()));
 const now=Date.now(),today=statsHistory.filter(x=>new Date(x.playedAt).toDateString()===new Date().toDateString()),week=statsHistory.filter(x=>now-new Date(x.playedAt).getTime()<=7*86400000),month=statsHistory.filter(x=>{const d=new Date(x.playedAt),n=new Date();return d.getFullYear()===n.getFullYear()&&d.getMonth()===n.getMonth()});
 const minutes=Math.round(statsHistory.reduce((n,x)=>n+Math.max(0,Number(x.seconds)||0),0)/60);
 const stat=(label,value,note)=>'<article class="streaming-stat"><small>'+label+'</small><strong>'+value+'</strong><span>'+note+'</span></article>';
 root.innerHTML=stat("Today",today.length.toLocaleString(),"Listening sessions")+stat("Last 7 days",week.length.toLocaleString(),"Listening sessions")+stat("This month",month.length.toLocaleString(),"Listening sessions")+stat("Time tracked",minutes+" min","Based on active listening time");
 const count=key=>{const m=new Map();statsHistory.forEach(x=>{const v=String(x[key]||"Unknown");m.set(v,(m.get(v)||0)+1)});return [...m].sort((a,b)=>b[1]-a[1]).slice(0,5)};
 const list=(title,items)=>'<article class="streaming-stat-list"><h3>'+title+'</h3>'+(items.length?items.map((x,i)=>'<p><b>'+String(i+1).padStart(2,"0")+'</b><span>'+esc(x[0])+'</span><small>'+x[1]+' plays</small></p>').join(""):'<p class="stats-empty">Start listening to build your list.</p>')+'</article>';
 lists.innerHTML=list("Most played songs",count("title"))+list("Top artists",count("artist"))+list("Favourite genres",count("genre"));
}
function decorateCharts(){
 const section=$("#charts"),root=$("#charts-list");if(!section||!root)return;
 let controls=$("#streaming-chart-controls");
 if(!controls){controls=document.createElement("div");controls.id="streaming-chart-controls";controls.className="streaming-chart-controls";controls.innerHTML='<label>Chart<select id="streaming-chart-type"><option value="songs">Top songs</option><option value="artists">Top artists</option></select></label><label>Genre<select id="streaming-chart-genre"><option value="all">All genres</option></select></label><span>Ranked by all-time recorded streams</span>';root.before(controls);
 controls.addEventListener("change",e=>{if(e.target.id==="streaming-chart-type")chartType=e.target.value;if(e.target.id==="streaming-chart-genre")chartGenre=e.target.value;renderCharts()})}
 const genres=[...new Set(cards().map(c=>c.querySelector(".song-genre")?.textContent?.trim()).filter(Boolean))].sort();
 const select=$("#streaming-chart-genre"),current=chartGenre;select.innerHTML='<option value="all">All genres</option>'+genres.map(g=>'<option value="'+esc(g)+'">'+esc(g)+'</option>').join("");select.value=genres.includes(current)||current==="all"?current:"all";chartGenre=select.value;
 renderCharts();
}
function renderCharts(){
 const root=$("#charts-list");if(!root)return;
 const source=cards().map(c=>{const t=trackInfo(c);return {...t,genre:c.querySelector(".song-genre")?.textContent?.trim()||"Other",streams:Number((c.querySelector(".stream-count")?.textContent||"0").replace(/,/g,""))||0}});
 const filtered=source.filter(x=>chartGenre==="all"||x.genre===chartGenre);
 let rows=[];
 if(chartType==="artists"){const m=new Map();filtered.forEach(s=>{const k=s.artist.toLowerCase();if(!m.has(k))m.set(k,{name:s.artist,streams:0,count:0,cover:s.cover});const a=m.get(k);a.streams+=s.streams;a.count++});rows=[...m.values()].sort((a,b)=>b.streams-a.streams).slice(0,20).map((x,i)=>({rank:i+1,title:x.name,subtitle:x.count+" release"+(x.count===1?"":"s"),streams:x.streams,cover:x.cover}))}
 else rows=filtered.sort((a,b)=>b.streams-a.streams).slice(0,20).map((x,i)=>({rank:i+1,title:x.title,subtitle:x.artist,streams:x.streams,cover:x.cover,id:x.id}));
 root.innerHTML=rows.length?rows.map(x=>'<div class="ranking-row streaming-chart-row"><b>'+String(x.rank).padStart(2,"0")+'</b>'+(x.cover?'<img src="'+esc(x.cover)+'" alt="" loading="lazy">':'<span class="streaming-chart-placeholder">♫</span>')+'<span><strong>'+esc(x.title)+'</strong><small>'+esc(x.subtitle)+'</small></span><b>'+x.streams.toLocaleString()+'</b>'+(x.id?'<button type="button" data-chart-play="'+esc(x.id)+'" aria-label="Play '+esc(x.title)+'">▶</button>':'')+'</div>').join(""):'<p class="empty-state">No chart entries match this selection yet.</p>';
}
async function loadVerified(){if(!db)return;const {data,error}=await db.from("verified_artists").select("artist_name").eq("verified",true).limit(300);if(!error)verified=new Set((data||[]).map(x=>String(x.artist_name).toLowerCase()))}
function enhanceArtist(){
 const panel=$("#artist-detail .artist-profile-panel");if(!panel)return;
 const heading=panel.querySelector("h3");if(!heading)return;
 const name=heading.textContent.trim();
 if(verified.has(name.toLowerCase())&&!heading.querySelector(".streaming-verified")){const b=document.createElement("span");b.className="streaming-verified";b.textContent="✓ Verified";heading.append(b)}
 const existing=panel.querySelector(".streaming-artist-metrics");if(!existing){const text=[...panel.querySelectorAll("p")].map(x=>x.textContent).join(" ");const m=text.match(/([\d,]+)\s+streams/i);const metric=document.createElement("div");metric.className="streaming-artist-metrics";metric.innerHTML='<span><b>'+((text.match(/(\d+)\s+releases?/i)||[])[1]||"0")+'</b><small>Releases</small></span><span><b>'+(m?m[1]:"0")+'</b><small>Recorded streams</small></span>';panel.querySelector("div")?.append(metric)}
 const profile=panel.querySelector(".hero-cta");if(profile&&!profile.querySelector("[data-artist-share]")){const b=document.createElement("button");b.type="button";b.className="secondary-cta";b.dataset.artistShare=name;b.textContent="Share artist ↗";profile.append(b)}
}
async function getSession(){if(!db)return null;const {data}=await db.auth.getSession();session=data?.session||null;return session}
function decorateSongs(){
 cards().forEach(card=>{
  const content=card.querySelector(".card-content");if(!content||content.querySelector(".streaming-social-actions"))return;
  const info=trackInfo(card);if(!info.id)return;
  const tools=document.createElement("div");tools.className="streaming-social-actions";
  tools.innerHTML='<button type="button" data-comments="'+esc(info.id)+'">Comments</button><button type="button" data-song-share="'+esc(info.id)+'">Share</button>';
  content.append(tools);
 });
}
async function loadComments(songId,panel){
 const list=panel.querySelector(".streaming-comments-list");if(!db){list.innerHTML='<p class="streaming-note">Comments are unavailable right now.</p>';return}list.innerHTML='<p class="streaming-note">Loading approved comments…</p>';
 const {data,error}=await db.from("song_comments").select("id,display_name,body,created_at,parent_comment_id").eq("song_id",Number(songId)).eq("approved",true).order("created_at",{ascending:true}).limit(100);
 if(error){list.innerHTML='<p class="streaming-note">Comments are temporarily unavailable.</p>';return}
 list.innerHTML=data?.length?data.map(x=>'<article class="streaming-comment '+(x.parent_comment_id?"is-reply":"")+'"><div><strong>'+esc(x.display_name)+'</strong><time>'+new Date(x.created_at).toLocaleDateString()+'</time></div><p>'+esc(x.body)+'</p>'+(x.parent_comment_id?"":'<button type="button" data-comment-reply="'+x.id+'">Reply</button>')+'</article>').join(""):'<p class="streaming-note">No approved comments yet. Start the conversation.</p>';
}
async function openComments(songId,card){
 let panel=card.querySelector(".streaming-comments-panel");
 if(panel){panel.hidden=!panel.hidden;if(!panel.hidden)loadComments(songId,panel);return}
 panel=document.createElement("section");panel.className="streaming-comments-panel";panel.innerHTML='<div class="streaming-comments-heading"><strong>Song conversation</strong><button type="button" data-comments-close aria-label="Close comments">×</button></div><div class="streaming-comments-list"></div><form class="streaming-comment-form" data-comment-form="'+esc(songId)+'"><input type="hidden" name="parent"><label>Add a comment<textarea name="body" maxlength="500" minlength="2" required placeholder="Share your thoughts about this song…"></textarea></label><p class="streaming-reply-status" aria-live="polite"></p><button type="submit">Send for review</button><small>Comments are reviewed before appearing publicly. Sign in is required.</small></form>';
 card.querySelector(".card-content")?.append(panel);await loadComments(songId,panel);
}
function addPlayerOverlay(){
 if($("#streaming-player-overlay"))return;
 const overlay=document.createElement("div");overlay.id="streaming-player-overlay";overlay.className="streaming-player-overlay";overlay.hidden=true;
 overlay.innerHTML='<section class="streaming-player-sheet" role="dialog" aria-modal="true" aria-label="Now playing"><header><span>LOUSIC / NOW PLAYING</span><button type="button" data-player-close aria-label="Close player">×</button></header><div class="streaming-player-art-wrap"><img class="streaming-player-art" src="icons/lousic.svg" alt="Album artwork"><div class="streaming-player-orbit"></div></div><div class="streaming-player-meta"><p>NOW STREAMING</p><h2 class="streaming-player-title">Choose a song</h2><span class="streaming-player-artist">Lousic Entertainment</span></div><div class="streaming-player-seek-row"><span data-player-current>0:00</span><input type="range" min="0" max="100" step=".1" value="0" data-player-seek aria-label="Seek track"><span data-player-duration>0:00</span></div><div class="streaming-player-controls"><button type="button" data-player-prev aria-label="Previous track">‹</button><button type="button" class="streaming-player-toggle" data-player-toggle aria-label="Play or pause">▶</button><button type="button" data-player-next aria-label="Next track">›</button></div><div class="streaming-player-tools"><label>Playback speed<select data-player-speed><option value="1">1× Normal</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="1.75">1.75×</option><option value="2">2×</option></select></label><button type="button" data-player-lyrics>Lyrics</button><button type="button" data-player-share>Share</button><button type="button" data-player-queue>Up Next</button></div><div class="streaming-player-lyrics" hidden></div><p class="streaming-player-footnote">Playback stays connected to the Lousic music player while you explore.</p></section>';
 document.body.append(overlay);
 const speed=Number(localStorage.getItem("lousic-playback-speed")||1);overlay.querySelector("[data-player-speed]").value=String([1,1.25,1.5,1.75,2].includes(speed)?speed:1);
 overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest("[data-player-close]"))overlay.hidden=true});
 overlay.querySelector("[data-player-seek]").addEventListener("input",e=>{if(activeAudio?.duration)activeAudio.currentTime=activeAudio.duration*Number(e.target.value)/100});
 overlay.querySelector("[data-player-toggle]").addEventListener("click",()=>{if(!activeAudio)return;activeAudio.paused?activeAudio.play().catch(()=>{}):activeAudio.pause()});
 overlay.querySelector("[data-player-prev]").addEventListener("click",()=>skipTrack(-1));
 overlay.querySelector("[data-player-next]").addEventListener("click",()=>skipTrack(1));
 overlay.querySelector("[data-player-speed]").addEventListener("change",e=>{const n=Number(e.target.value);localStorage.setItem("lousic-playback-speed",String(n));if(activeAudio)activeAudio.playbackRate=n});
 overlay.querySelector("[data-player-lyrics]").addEventListener("click",loadLyrics);
 overlay.querySelector("[data-player-share]").addEventListener("click",shareCurrent);
 overlay.querySelector("[data-player-queue]").addEventListener("click",()=>{const b=$(".player-extra button").find(x=>/up next/i.test(x.textContent));if(b)b.click();else{const fallback=$("[data-add-queue]").length?null:null;const note=overlay.querySelector(".streaming-player-footnote");if(note)note.textContent="Use the Up Next control in the player bar to view your queue."}});
}
function getTrackCard(audio){return audio?.closest(".music-card,.album-track")}
function syncPlayer(){
 const a=activeAudio||$$("audio.song-audio").find(x=>!x.paused&&!x.ended);if(!a)return;
 activeAudio=a;const t=trackInfo(getTrackCard(a)),o=$("#streaming-player-overlay");const dock=$("#platform-player");if(dock)dock.hidden=false;
 const set=(s,v)=>{const e=o?.querySelector(s);if(e)e.textContent=v};
 set(".streaming-player-title",t.title);set(".streaming-player-artist",t.artist);
 const art=o?.querySelector(".streaming-player-art");if(art)art.src=t.cover||"icons/lousic.svg";
 if(o){o.querySelector("[data-player-toggle]").textContent=a.paused?"▶":"Ⅱ";o.querySelector("[data-player-current]").textContent=fmt(a.currentTime);o.querySelector("[data-player-duration]").textContent=fmt(a.duration);o.querySelector("[data-player-seek]").value=a.duration?a.currentTime/a.duration*100:0}
 const title=dock?.querySelector(".player-title"),artist=dock?.querySelector(".player-artist"),cover=dock?.querySelector(".player-cover"),toggle=dock?.querySelector(".player-master-toggle"),seek=dock?.querySelector(".player-seek"),cur=dock?.querySelector(".player-current"),dur=dock?.querySelector(".player-duration");
 if(title)title.textContent=t.title;if(artist)artist.textContent=t.artist;if(cover)cover.src=t.cover||"icons/lousic.svg";if(toggle)toggle.textContent=a.paused?"▶":"Ⅱ";if(seek)seek.value=a.duration?a.currentTime/a.duration*100:0;if(cur)cur.textContent=fmt(a.currentTime);if(dur)dur.textContent=fmt(a.duration);
}
function skipTrack(step){const tracks=$("audio.song-audio").filter(a=>getTrackCard(a));if(!tracks.length)return;const i=tracks.indexOf(activeAudio);const nextIndex=i<0?(step>0?0:-1):i+step;if(nextIndex<0||nextIndex>=tracks.length)return;const next=tracks[nextIndex];if(next){const b=getTrackCard(next)?.querySelector(".player-play");if(b)b.click();else next.play().catch(()=>{})}}
async function loadLyrics(){
 const box=$("#streaming-player-overlay .streaming-player-lyrics");if(!box)return;box.hidden=!box.hidden;if(box.hidden)return;
 const id=idOf(getTrackCard(activeAudio));if(!id||!db){box.textContent="Lyrics are not available for this track.";return}
 box.textContent="Loading lyrics…";const {data,error}=await db.from("songs").select("lyrics").eq("id",Number(id)).maybeSingle();
 box.textContent=error?"Lyrics could not be loaded.":(data?.lyrics||"Lyrics have not been added for this song yet.");
}
async function shareCurrent(){
 const t=trackInfo(getTrackCard(activeAudio));if(!t.id)return;const url=location.origin+location.pathname+"#discover";
 const payload={title:t.title+" — "+t.artist,text:"Listen to "+t.title+" by "+t.artist+" on Lousic Entertainment.",url};
 if(navigator.share){try{await navigator.share(payload)}catch{}}
 else if(navigator.clipboard){try{await navigator.clipboard.writeText(payload.text+" "+url);const b=$("#streaming-player-overlay [data-player-share]");if(b)b.textContent="Copied ✓"}catch{}}
}
function addPlayerButton(){const extra=$(".player-extra");if(!extra||extra.querySelector("[data-open-full-player]"))return;const dockTrack=$(".platform-player .player-track");if(dockTrack){dockTrack.setAttribute("role","button");dockTrack.setAttribute("tabindex","0");dockTrack.setAttribute("aria-label","Open full music player");const open=()=>{const o=$("#streaming-player-overlay");if(o){o.hidden=false;syncPlayer()}};dockTrack.addEventListener("click",open);dockTrack.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}})}const b=document.createElement("button");b.type="button";b.dataset.openFullPlayer="1";b.textContent="Full player";b.addEventListener("click",()=>{const o=$("#streaming-player-overlay");if(o){o.hidden=false;syncPlayer()}});extra.prepend(b)}
async function submitComment(form){
 const id=form.dataset.commentForm,body=form.elements.body.value.trim(),status=form.querySelector(".streaming-reply-status"),button=form.querySelector('[type="submit"]');
 if(!db){status.textContent="Comments are unavailable right now.";return}if(body.length<2||body.length>500){status.textContent="Comments must be 2–500 characters.";return}
 const s=await getSession();if(!s?.user){status.textContent="Please sign in using My account before commenting.";return}
 const meta=s.user.user_metadata||{},display=String(meta.display_name||meta.username||s.user.email?.split("@")[0]||"Listener").slice(0,60);
 button.disabled=true;status.textContent="Sending your comment for review…";
 const parent=form.elements.parent.value?Number(form.elements.parent.value):null;
 const {error}=await db.from("song_comments").insert({song_id:Number(id),display_name:display,body,approved:false,approved_at:null,parent_comment_id:parent});
 button.disabled=false;
 if(error){status.textContent="Your comment could not be submitted. Please try again.";return}
 form.reset();status.textContent="Submitted. Your comment will appear after moderation.";
}
function init(){
 addStatsSection();document.querySelectorAll('a[href="#listener-stats"]').forEach(a=>a.addEventListener("click",()=>{document.querySelectorAll(".public-rail-nav a,.public-mobile-nav a").forEach(x=>x.classList.toggle("active",x===a))}));addPlayerOverlay();decorateSongs();decorateCharts();renderStats();addPlayerButton();loadVerified().then(enhanceArtist);
 getSession();
 const music=$("#music-list");if(music)new MutationObserver(()=>{decorateSongs();decorateCharts()}).observe(music,{childList:true,subtree:true});
 const detail=$("#artist-detail");if(detail)new MutationObserver(enhanceArtist).observe(detail,{childList:true,subtree:true});
 
 document.addEventListener("play",e=>{if(!e.target.matches("audio.song-audio"))return;activeAudio=e.target;const speed=Number(localStorage.getItem("lousic-playback-speed")||1);e.target.playbackRate=[1,1.25,1.5,1.75,2].includes(speed)?speed:1;syncPlayer()},{capture:true});
 let lastStatsRefresh=0;document.addEventListener("timeupdate",e=>{if(e.target===activeAudio)syncPlayer();if(Date.now()-lastStatsRefresh>10000){lastStatsRefresh=Date.now();renderStats()}},true);
 document.addEventListener("pause",e=>{if(e.target===activeAudio)syncPlayer()},true);
 document.addEventListener("ended",e=>{if(e.target===activeAudio)syncPlayer()},true);
 window.addEventListener("lousic:song-played",()=>{renderStats();syncPlayer()});
 document.addEventListener("click",async e=>{
  const c=e.target.closest("[data-comments]");if(c){const card=c.closest(".music-card");if(card){await getSession();openComments(c.dataset.comments,card);c.textContent=c.textContent==="Comments"?"Close comments":"Comments"}return}
  if(e.target.closest("[data-comments-close]")){const p=e.target.closest(".streaming-comments-panel");if(p)p.hidden=true;return}
  const reply=e.target.closest("[data-comment-reply]");if(reply){const form=reply.closest(".music-card")?.querySelector(".streaming-comment-form");if(form){form.elements.parent.value=reply.dataset.commentReply;form.querySelector(".streaming-reply-status").textContent="Replying to a comment. Your reply will be reviewed.";form.scrollIntoView({behavior:"smooth",block:"center"})}return}
  const play=e.target.closest("[data-chart-play]");if(play){const card=$("#song-"+CSS.escape(play.dataset.chartPlay));card?.querySelector(".player-play")?.click();return}
  const share=e.target.closest("[data-song-share]");if(share){const card=$("#song-"+CSS.escape(share.dataset.songShare)),t=trackInfo(card);const url=location.origin+location.pathname+"#discover";const p={title:t.title+" — "+t.artist,text:"Listen to "+t.title+" by "+t.artist+" on Lousic Entertainment.",url};if(navigator.share)navigator.share(p).catch(()=>{});else navigator.clipboard?.writeText(p.text+" "+url).then(()=>share.textContent="Copied ✓");return}
  const artistShare=e.target.closest("[data-artist-share]");if(artistShare){const url=location.origin+location.pathname+"#artists";const p={title:artistShare.dataset.artistShare+" on Lousic",text:"Discover "+artistShare.dataset.artistShare+" on Lousic Entertainment.",url};if(navigator.share)navigator.share(p).catch(()=>{});else navigator.clipboard?.writeText(p.text+" "+url);return}
 });
 document.addEventListener("submit",e=>{const f=e.target.closest("[data-comment-form]");if(f){e.preventDefault();submitComment(f)}});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#streaming-player-overlay")&&!$("#streaming-player-overlay").hidden)$("#streaming-player-overlay").hidden=true});
 $("#library")?.addEventListener("click",e=>{if(e.target.closest("[data-open-stats]"))$("#listener-stats")?.scrollIntoView({behavior:"smooth"})});
 const refreshStats=()=>renderStats();window.addEventListener("storage",refreshStats);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();