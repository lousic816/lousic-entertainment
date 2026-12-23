/* Lousic Entertainment — streaming-platform interaction layer */
(()=>{"use strict";
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const KEY="lousic-recently-played-v1";
function cards(){return $$("#music-list .music-card,#music-list .song-card")}
function remember(item){
 try{let rows=JSON.parse(localStorage.getItem(KEY)||"[]");rows=rows.filter(x=>String(x.id)!==String(item.id));rows.unshift(item);localStorage.setItem(KEY,JSON.stringify(rows.slice(0,12)));renderRecent()}catch(e){}
}
function renderRecent(){
 const section=$("#lx-recent-section");if(!section)return;
 let rows=[];try{rows=JSON.parse(localStorage.getItem(KEY)||"[]")}catch(e){}
 const host=$("#lx-recent-list",section);if(!host)return;
 if(!rows.length){section.hidden=true;return}
 section.hidden=false;
 host.innerHTML=rows.slice(0,10).map(x=>'<button class="lx-recent-card" type="button" data-recent-id="'+esc(x.id)+'">'+(x.cover?'<img src="'+esc(x.cover)+'" alt="" loading="lazy">':'<span class="lx-recent-placeholder">♫</span>')+'<span><strong>'+esc(x.title)+'</strong><small>'+esc(x.artist)+'</small></span><b>▶</b></button>').join("");
}
function mountRecent(){
 const list=$("#music-list");if(!list||$("#lx-recent-section"))return;
 const section=document.createElement("section");section.id="lx-recent-section";section.className="audio-section lx-shelf-section";section.hidden=true;
 section.innerHTML='<div class="audio-section-head"><div><small>YOUR LISTENING HISTORY</small><h2>Recently played</h2></div></div><div id="lx-recent-list" class="lx-horizontal-shelf"></div>';
 list.closest(".audio-section")?.before(section);
 document.addEventListener("lousic:song-played",e=>{const d=e.detail||{};const card=cards().find(c=>String(c.dataset.songId||c.id.replace(/^song-/,""))===String(d.id));if(!card)return;remember({id:d.id,title:d.title,artist:d.artist,cover:$(".cover img",card)?.src||""})});
 $("#lx-recent-list").addEventListener("click",e=>{const b=e.target.closest("[data-recent-id]");if(!b)return;const card=cards().find(c=>String(c.dataset.songId||c.id.replace(/^song-/,""))===b.dataset.recentId);card?.querySelector(".player-play")?.click()});
 renderRecent();
}
function mountShelves(){
 const targets=["#music-list","#artist-discovery-grid","#albums-list"];
 targets.forEach(sel=>{const el=$(sel);if(!el)return;el.classList.add("lx-horizontal-shelf");el.closest(".audio-section")?.classList.add("lx-shelf-section")});
}
function mountGenreFilters(){
 const filters=$$(".audio-filter");if(!filters.length)return;
 filters.forEach(f=>{f.setAttribute("role","button");f.tabIndex=0;const run=()=>{filters.forEach(x=>x.classList.toggle("active",x===f));const q=f.textContent.trim().toLowerCase();cards().forEach(card=>{card.hidden=q!=="all music"&&!card.innerText.toLowerCase().includes(q)})};f.addEventListener("click",run);f.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();run()}})});
}
function mountPlayer(){
 const dock=$("#platform-player");if(!dock||$("#lx-now-playing"))return;
 const trigger=document.createElement("button");trigger.type="button";trigger.className="lx-expand-player";trigger.textContent="⤢";trigger.setAttribute("aria-label","Expand player");trigger.title="Open full player";
 $(".player-extra",dock)?.append(trigger);
 const overlay=document.createElement("div");overlay.id="lx-now-playing";overlay.className="lx-now-playing";overlay.hidden=true;
 overlay.innerHTML='<section class="lx-now-panel" role="dialog" aria-modal="true" aria-label="Now playing"><button type="button" class="lx-now-close" aria-label="Close">×</button><small>LOUSIC PLAYER</small><img class="lx-now-art" src="icons/lousic.svg" alt="Album artwork"><h2 class="lx-now-title">Choose a song</h2><p class="lx-now-artist">Lousic Entertainment</p><div class="lx-now-progress"><span class="lx-now-current">0:00</span><input type="range" min="0" max="100" value="0" step=".1" aria-label="Seek song"><span class="lx-now-duration">0:00</span></div><button type="button" class="lx-now-play">▶</button><p class="lx-now-note">Now playing on Lousic</p></section>';
 document.body.append(overlay);
 const sync=()=>{const title=$(".player-title",dock)?.textContent||"Choose a song",artist=$(".player-artist",dock)?.textContent||"Lousic Entertainment",img=$(".player-cover",dock)?.src||"icons/lousic.svg";$(".lx-now-title",overlay).textContent=title;$(".lx-now-artist",overlay).textContent=artist;$(".lx-now-art",overlay).src=img;const seek=$(".player-seek",dock);$(".lx-now-progress input",overlay).value=seek?.value||0;$(".lx-now-current",overlay).textContent=$(".player-current",dock)?.textContent||"0:00";$(".lx-now-duration",overlay).textContent=$(".player-duration",dock)?.textContent||"0:00";$(".lx-now-play",overlay).textContent=$(".player-master-toggle",dock)?.textContent||"▶"};
 const open=()=>{sync();overlay.hidden=false;document.body.classList.add("lx-player-open")},close=()=>{overlay.hidden=true;document.body.classList.remove("lx-player-open")};
 trigger.addEventListener("click",open);$(".player-cover",dock)?.addEventListener("click",open);$(".player-title",dock)?.addEventListener("click",open);
 overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest(".lx-now-close"))close();if(e.target.closest(".lx-now-play")){$(".player-master-toggle",dock)?.click();sync()}});
 $(".lx-now-progress input",overlay).addEventListener("input",e=>{const seek=$(".player-seek",dock);if(seek){seek.value=e.target.value;seek.dispatchEvent(new Event("input",{bubbles:true}))}});
 document.addEventListener("timeupdate",e=>{if(e.target.matches?.("audio.song-audio")&&!overlay.hidden)sync()},true);
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!overlay.hidden)close()});
}
function nav(){
 const side=$(".lx-sidebar");if(!side)return;
 const update=()=>{const key=(location.hash||"#home").slice(1);$$("a[data-page]",side).forEach(a=>a.classList.toggle("active",a.dataset.page===(key==="search-panel"?"search":key)))};
 window.addEventListener("hashchange",update);update();
}
function boot(){mountRecent();mountShelves();mountGenreFilters();mountPlayer();nav();const y=$("#year");if(y)y.textContent=new Date().getFullYear()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();