/* Lousic Entertainment — functional streaming-platform interactions */
(()=>{"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>Number.isFinite(n)?Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0"):"0:00";
function getItems(){
 const items=[];
 $$("#music-list .music-card,#music-list .song-card,#charts-list .music-card,#charts-list .song-card,#albums-list .album-card,#artist-discovery-grid .artist-card").forEach((card,i)=>{
  const audio=$("audio",card),play=$(".player-play",card);
  const title=$("h3,h2,strong",card)?.textContent?.trim()||"Untitled";
  const artist=$(".muted,small",card)?.textContent?.trim()||"Lousic";
  const img=$("img",card)?.src||"";
  items.push({card,title,artist,img,audio,play,kind:card.closest("#albums-list")?"Album":card.closest("#artist-discovery-grid")?"Artist":"Song",i});
 });
 return items;
}
function mountSearch(){
 const input=$("#platform-search-input"),page=$("#search-page"),hint=$("#search-results-hint");
 if(!input||!page||$("#lx-search-results"))return;
 const host=document.createElement("div");host.id="lx-search-results";host.className="lx-search-results";page.append(host);
 const render=()=>{
  const q=input.value.trim().toLowerCase();
  if(!q){host.innerHTML='<p class="lx-search-empty">Search songs, artists and albums to find your next favourite.</p>';if(hint)hint.textContent="";return}
  const matches=getItems().filter(x=>(x.title+" "+x.artist+" "+x.kind+" "+x.card.innerText).toLowerCase().includes(q)).slice(0,30);
  if(hint)hint.textContent=matches.length+" result"+(matches.length===1?"":"s")+" on Lousic";
  host.innerHTML=matches.length?'<div class="lx-result-list">'+matches.map((x,i)=>'<article class="lx-result" data-result="'+i+'">'+(x.img?'<img src="'+esc(x.img)+'" alt="" loading="lazy">':'<span class="lx-result-placeholder">♫</span>')+'<span class="lx-result-copy"><strong>'+esc(x.title)+'</strong><small>'+esc(x.artist)+'</small></span><small class="lx-result-kind">'+esc(x.kind)+'</small><button type="button" class="lx-result-play" aria-label="Play '+esc(x.title)+'">▶</button></article>').join("")+'</div>':'<p class="lx-search-empty">No matches yet. Try another song, artist or album.</p>';
  host._items=matches;
 };
 input.addEventListener("input",render);
 host.addEventListener("click",e=>{const b=e.target.closest("[data-result]");if(!b)return;const item=host._items?.[Number(b.dataset.result)];if(!item)return;if(item.play){item.play.click();return}item.card.scrollIntoView({behavior:"smooth",block:"center"});});
 const observer=new MutationObserver(()=>{if(input.value.trim())render()});
 const list=$("#music-list");if(list)observer.observe(list,{childList:true,subtree:true});
 render();
}
function mountExpandedPlayer(){
 const dock=$("#platform-player");if(!dock||$("#lx-now-playing"))return;
 const trigger=document.createElement("button");trigger.type="button";trigger.className="lx-expand-player";trigger.textContent="⤢";trigger.setAttribute("aria-label","Expand player");trigger.title="Open full player";
 $(".player-extra",dock)?.append(trigger);
 const overlay=document.createElement("div");overlay.id="lx-now-playing";overlay.className="lx-now-playing";overlay.hidden=true;
 overlay.innerHTML='<section class="lx-now-panel" role="dialog" aria-modal="true" aria-label="Now playing"><button type="button" class="lx-now-close" aria-label="Close">×</button><small>LOUSIC PLAYER</small><img class="lx-now-art" src="icons/lousic.svg" alt="Album artwork"><h2 class="lx-now-title">Choose a song</h2><p class="lx-now-artist">Lousic Entertainment</p><div class="lx-now-progress"><span class="lx-now-current">0:00</span><input type="range" min="0" max="100" value="0" step=".1" aria-label="Seek song"><span class="lx-now-duration">0:00</span></div><button type="button" class="lx-now-play">▶</button><p class="lx-now-note">Now playing on Lousic</p></section>';
 document.body.append(overlay);
 const sync=()=>{const title=$(".player-title",dock)?.textContent||"Choose a song",artist=$(".player-artist",dock)?.textContent||"Lousic Entertainment",img=$(".player-cover",dock)?.src||"icons/lousic.svg";$(".lx-now-title",overlay).textContent=title;$(".lx-now-artist",overlay).textContent=artist;$(".lx-now-art",overlay).src=img;const seek=$(".player-seek",dock);$(".lx-now-progress input",overlay).value=seek?.value||0;$(".lx-now-current",overlay).textContent=$(".player-current",dock)?.textContent||"0:00";$(".lx-now-duration",overlay).textContent=$(".player-duration",dock)?.textContent||"0:00";$(".lx-now-play",overlay).textContent=$(".player-master-toggle",dock)?.textContent||"▶"};
 const open=()=>{sync();overlay.hidden=false;document.body.classList.add("lx-player-open")};
 const close=()=>{overlay.hidden=true;document.body.classList.remove("lx-player-open")};
 trigger.addEventListener("click",open);$(".player-cover",dock)?.addEventListener("click",open);$(".player-title",dock)?.addEventListener("click",open);
 overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest(".lx-now-close"))close();if(e.target.closest(".lx-now-play")){$(".player-master-toggle",dock)?.click();sync()}});
 $(".lx-now-progress input",overlay).addEventListener("input",e=>{const seek=$(".player-seek",dock);if(seek){seek.value=e.target.value;seek.dispatchEvent(new Event("input",{bubbles:true}))}});
 ["play","pause","timeupdate","durationchange"].forEach(ev=>document.addEventListener(ev,e=>{if(e.target.matches?.("audio.song-audio")&&!overlay.hidden)sync()},true));
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!overlay.hidden)close()});
}
function improveNav(){
 const nav=$(".lx-sidebar");if(!nav)return;
 const update=()=>{const key=(location.hash||"#home").slice(1);$$("a",nav).forEach(a=>a.classList.toggle("active",a.getAttribute("href")==="#"+key||(key==="search-panel"&&a.getAttribute("href")==="#search-panel"))};
 window.addEventListener("hashchange",update);update();
}
function boot(){mountSearch();mountExpandedPlayer();improveNav();const y=$("#year");if(y)y.textContent=new Date().getFullYear()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();
