/* Lousic Entertainment — streaming-style home interactions */
(()=>{"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const KEY="lousic-recently-played-v1";
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function read(){try{const v=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(v)?v:[]}catch{return[]}}
function save(items){try{localStorage.setItem(KEY,JSON.stringify(items.slice(0,12)))}catch{}}
function songCard(el){return el?.closest(".music-card,.song-card")||null}
function details(card){return{key:card.id||card.dataset.songId||card.querySelector("[data-song-id]")?.dataset.songId||"",title:card.querySelector(".card-content h3,.track-details strong,h3")?.textContent?.trim()||"Untitled track",artist:card.querySelector(".card-content>.muted,.track-details small,.muted")?.textContent?.trim()||"Lousic artist",image:card.querySelector(".cover img,.track-cover img,img")?.src||""}}
function mountRecent(){
 const list=$("#music-list"),host=list?.closest(".audio-section");if(!list||!host||$("#recently-played-section"))return;
 const section=document.createElement("section");section.id="recently-played-section";section.className="audio-section lx-recent-section";section.innerHTML='<div class="audio-section-head"><div><small>YOUR LISTENING HISTORY</small><h2>Recently played</h2></div><button type="button" class="lx-clear-recent">Clear history</button></div><div class="lx-recent-row" aria-live="polite"></div>';
 host.parentNode.insertBefore(section,host);
 const row=section.querySelector(".lx-recent-row");
 function render(){const items=read();row.innerHTML=items.length?items.map((x,i)=>'<button type="button" class="lx-recent-item" data-recent-index="'+i+'">'+(x.image?'<img src="'+esc(x.image)+'" alt="" loading="lazy">':'<span class="lx-recent-art">♫</span>')+'<span><strong>'+esc(x.title)+'</strong><small>'+esc(x.artist)+'</small></span><b aria-hidden="true">▶</b></button>').join(""):'<p class="lx-recent-empty">Songs you play will appear here.</p>'}
 section.addEventListener("click",e=>{if(e.target.closest(".lx-clear-recent")){save([]);render();return}const b=e.target.closest("[data-recent-index]");if(!b)return;const item=read()[Number(b.dataset.recentIndex)];if(!item)return;let card=item.key?document.getElementById(item.key):null;if(!card)card=$$("#music-list .music-card,#music-list .song-card").find(c=>{const d=details(c);return d.title===item.title&&d.artist===item.artist});const play=card?.querySelector(".player-play");if(play)play.click();else{b.querySelector("b").textContent="Unavailable";setTimeout(render,1300)}});
 render();
 document.addEventListener("click",e=>{const play=e.target.closest(".player-play");if(!play)return;const card=songCard(play);if(!card)return;const item=details(card);const items=read().filter(x=>!(x.title===item.title&&x.artist===item.artist));items.unshift(item);save(items);render()},true);
}
function setupGenres(){
 const chips=$$(".audio-filter-row .audio-filter"),cards=()=>$$('#music-list .music-card,#music-list .song-card');
 if(!chips.length)return;
 chips.forEach(chip=>{chip.setAttribute("role","button");chip.tabIndex=0;const apply=()=>{chips.forEach(c=>c.classList.toggle("active",c===chip));const genre=chip.textContent.trim().toLowerCase();cards().forEach(card=>{card.hidden=genre!=="all music"&&!card.innerText.toLowerCase().includes(genre)});};chip.addEventListener("click",apply);chip.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();apply()}})});
}
function setup(){mountRecent();setupGenres()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});else setup();
const observer=new MutationObserver(()=>{mountRecent();});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{const list=$("#music-list");if(list)observer.observe(list,{childList:true,subtree:true})},{once:true});else{const list=$("#music-list");if(list)observer.observe(list,{childList:true,subtree:true})}
})();