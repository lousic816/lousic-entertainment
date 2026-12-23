/* Lousic Entertainment — recently played shelf, powered by real playback events. */
(()=>{"use strict";
const $=s=>document.querySelector(s);
const KEY="lousic-listen-history-v1";
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function read(){try{const v=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(v)?v:[]}catch{return[]}}
function mount(){
 const list=$("#music-list"),host=list?.closest(".audio-section");
 if(!list||!host||$("#recently-played-section"))return;
 const section=document.createElement("section");section.id="recently-played-section";section.className="audio-section lx-recent-section";
 section.innerHTML='<div class="audio-section-head"><div><small>YOUR LISTENING HISTORY</small><h2>Recently played</h2></div><button type="button" class="lx-clear-recent">Clear history</button></div><div class="lx-recent-row" aria-live="polite"></div>';
 host.parentNode.insertBefore(section,host);
 const row=section.querySelector(".lx-recent-row");
 function render(){
  const items=read(),unique=[];const seen=new Set();
  for(const item of items){const id=String(item.id||"");if(!id||seen.has(id))continue;seen.add(id);unique.push(item);if(unique.length===12)break}
  row.innerHTML=unique.length?unique.map((x,i)=>'<button type="button" class="lx-recent-item" data-recent-id="'+esc(x.id)+'">'+(x.cover?'<img src="'+esc(x.cover)+'" alt="" loading="lazy">':'<span class="lx-recent-art">♫</span>')+'<span><strong>'+esc(x.title)+'</strong><small>'+esc(x.artist)+'</small></span><b aria-hidden="true">▶</b></button>').join(""):'<p class="lx-recent-empty">Songs you play will appear here.</p>';
 }
 section.addEventListener("click",e=>{
  if(e.target.closest(".lx-clear-recent")){try{localStorage.setItem(KEY,"[]")}catch{}window.dispatchEvent(new CustomEvent("lousic:clear-history"));render();return}
  const b=e.target.closest("[data-recent-id]");if(!b)return;
  const card=document.getElementById("song-"+CSS.escape(b.dataset.recentId));
  const play=card?.querySelector(".player-play");if(play)play.click();
 });
 window.addEventListener("lousic:song-played",render);
 window.addEventListener("lousic:song-ended",render);
 render();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
