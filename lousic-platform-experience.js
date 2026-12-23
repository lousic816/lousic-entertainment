/* Lousic Entertainment — platform layout enhancements */
(()=>{"use strict";
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
function mountShelves(){
  [["#music-list",".music-card,.song-card"],["#artist-discovery-grid",".artist-card"],["#albums-list",".album-card"]].forEach(([selector,items])=>{
    const el=$(selector);if(!el)return;
    el.classList.add("lx-horizontal-shelf");
    el.closest(".audio-section")?.classList.add("lx-shelf-section");
    el.querySelectorAll(items).forEach(card=>card.classList.add("lx-shelf-card"));
  });
}
function connectExpandedPlayer(){
  const dock=$("#platform-player"),extra=$(".player-extra",dock||document);
  if(!dock||!extra||extra.querySelector(".lx-expand-player"))return;
  const button=document.createElement("button");
  button.type="button";button.className="lx-expand-player";button.textContent="⤢";
  button.setAttribute("aria-label","Open full player");button.title="Open full player";
  button.addEventListener("click",()=>{
    const overlay=$("#lousic-now-overlay");
    if(overlay){overlay.hidden=false;document.body.classList.add("lx-player-open")}
  });
  extra.append(button);
  const overlay=$("#lousic-now-overlay");
  if(overlay)overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest("[data-close]"))document.body.classList.remove("lx-player-open")});
}
function nav(){
 const side=$(".lx-sidebar");if(!side||side.dataset.lxBound)return;side.dataset.lxBound="1";
 const update=()=>{const key=(location.hash||"#home").slice(1);const active=key==="search-panel"?"search":key;$$("a[data-page]",side).forEach(a=>a.classList.toggle("active",a.dataset.page===active))};
 window.addEventListener("hashchange",update);update();
}
function boot(){
 mountShelves();connectExpandedPlayer();nav();
 const y=$("#year");if(y)y.textContent=new Date().getFullYear();
 const search=$("#platform-search-input");
 if(search){search.addEventListener("focus",()=>{location.hash="search-panel"},{once:true})}
 const observer=new MutationObserver(()=>mountShelves());
 ["#music-list","#artist-discovery-grid","#albums-list"].forEach(s=>{const el=$(s);if(el)observer.observe(el,{childList:true,subtree:true})});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();