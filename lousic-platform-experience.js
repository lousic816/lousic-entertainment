/* Lousic Entertainment — platform layout enhancements */
(()=>{"use strict";
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
function mountShelves(){
  [["#music-list",".music-card,.song-card"],["#artist-discovery-grid",".artist-card"],["#albums-list",".album-card"]].forEach(([selector,items])=>{
    const el=$(selector);if(!el)return;
    el.classList.add("lx-horizontal-shelf");
    el.closest(".audio-section")?.classList.add("lx-shelf-section");
    el.querySelectorAll(items).forEach(card=>card.classList.add("lx-shelf-card"));
    const activeGenre=document.documentElement.dataset.lxActiveGenre;
    if(activeGenre)el.querySelectorAll(".music-card").forEach(card=>{const genre=(card.querySelector(".song-genre")?.textContent||"").trim().toLowerCase();card.hidden=activeGenre!=="all music"&&!genre.includes(activeGenre)});
  });
}
function connectExpandedPlayer(){
  const dock=$("#platform-player"),extra=$(".player-center-controls",dock||document);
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
const SAVED_SONGS="lousic-saved-songs-v1",SAVED_ALBUMS="lousic-saved-albums-v1";
const readStore=k=>{try{const v=JSON.parse(localStorage.getItem(k)||"[]");return Array.isArray(v)?v:[]}catch{return[]}};
const writeStore=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const escapeText=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function mountSaveActions(){
  $("#music-list .music-card").forEach(card=>{
    const menu=card.querySelector(".song-more-content");if(!menu||menu.querySelector("[data-save-song]"))return;
    const id=String(card.id||"").replace(/^song-/,"");if(!id)return;
    const title=card.querySelector(".card-content h3")?.textContent.trim()||"Song";
    const artist=card.querySelector(".card-content>.muted")?.textContent.trim()||"Lousic artist";
    const cover=card.querySelector(".cover img")?.src||"";
    const saved=readStore(SAVED_SONGS).some(x=>x.id===id);
    const b=document.createElement("button");b.type="button";b.className="lx-save-item";b.dataset.saveSong=id;b.dataset.title=title;b.dataset.artist=artist;b.dataset.cover=cover;b.setAttribute("aria-pressed",String(saved));b.textContent=saved?"♥ Remove from Your Library":"♡ Save to Your Library";menu.append(b);
  });
  $("#albums-list .album-card").forEach(card=>{
    const info=card.querySelector(".album-info");if(!info||info.querySelector("[data-save-album]"))return;
    const id=String(card.dataset.albumId||card.id||"").replace(/^album-/,"");if(!id)return;
    const title=card.querySelector("h3")?.textContent.trim()||"Album";
    const artist=card.querySelector(".muted")?.textContent.trim()||"Lousic artist";
    const cover=card.querySelector(".album-cover img")?.src||"";
    const saved=readStore(SAVED_ALBUMS).some(x=>x.id===id);
    const b=document.createElement("button");b.type="button";b.className="lx-save-item lx-save-album";b.dataset.saveAlbum=id;b.dataset.title=title;b.dataset.artist=artist;b.dataset.cover=cover;b.setAttribute("aria-pressed",String(saved));b.textContent=saved?"♥ Saved album":"♡ Save album";info.append(b);
  });
}
function renderLibrary(){
 const root=$("#library-list");if(!root)return;
 const songs=readStore(SAVED_SONGS),albums=readStore(SAVED_ALBUMS),follows=readStore("lousic-followed-artists-v1");
 const row=(x,type)=>'<article class="lx-library-row">'+(x.cover?'<img src="'+escapeText(x.cover)+'" alt="">':'<span class="lx-library-placeholder">♫</span>')+'<span><strong>'+escapeText(x.title)+'</strong><small>'+escapeText(x.artist)+'</small></span>'+(type==="song"?'<button type="button" data-library-play="'+escapeText(x.id)+'">Play</button>':'<a href="album.html?id='+encodeURIComponent(x.id)+'">Open</a>')+'<button type="button" class="lx-library-remove" data-remove-'+type+'="'+escapeText(x.id)+'" aria-label="Remove '+escapeText(x.title)+'">×</button></article>';
 root.innerHTML='<div class="lx-library-block"><h2>Followed artists</h2><div class="lx-followed-list">'+(follows.length?follows.map(n=>'<span class="lx-followed-chip">'+escapeText(n)+'</span>').join(''):'<p class="empty-state">Artists you follow will appear here.</p>')+'</div></div><div class="lx-library-block"><h2>Liked songs</h2><div class="lx-library-list">'+(songs.length?songs.map(x=>row(x,"song")).join(""):'<p class="empty-state">Songs you save from the three-dot menu will appear here.</p>')+'</div></div><div class="lx-library-block"><h2>Saved albums &amp; EPs</h2><div class="lx-library-list">'+(albums.length?albums.map(x=>row(x,"album")).join(""):'<p class="empty-state">Save albums from their cards to keep them here.</p>')+'</div></div>';
}
function bindLibrary(){
 if(document.documentElement.dataset.lxLibraryBound)return;document.documentElement.dataset.lxLibraryBound="1";
 window.addEventListener("lousic:follow-changed",renderLibrary);
 document.addEventListener("click",e=>{
  const song=e.target.closest("[data-save-song]");
  if(song){const id=song.dataset.saveSong,items=readStore(SAVED_SONGS),exists=items.some(x=>x.id===id);const next=exists?items.filter(x=>x.id!==id):[{id,title:song.dataset.title,artist:song.dataset.artist,cover:song.dataset.cover},...items];writeStore(SAVED_SONGS,next);song.textContent=exists?"♡ Save to Your Library":"♥ Remove from Your Library";song.setAttribute("aria-pressed",String(!exists));renderLibrary();return}
  const album=e.target.closest("[data-save-album]");
  if(album){const id=album.dataset.saveAlbum,items=readStore(SAVED_ALBUMS),exists=items.some(x=>x.id===id);const next=exists?items.filter(x=>x.id!==id):[{id,title:album.dataset.title,artist:album.dataset.artist,cover:album.dataset.cover},...items];writeStore(SAVED_ALBUMS,next);album.textContent=exists?"♡ Save album":"♥ Saved album";album.setAttribute("aria-pressed",String(!exists));renderLibrary();return}
  const play=e.target.closest("[data-library-play]");if(play){$("#song-"+CSS.escape(play.dataset.libraryPlay))?.querySelector(".player-play")?.click();return}
  const removeSong=e.target.closest("[data-remove-song]");if(removeSong){writeStore(SAVED_SONGS,readStore(SAVED_SONGS).filter(x=>x.id!==removeSong.dataset.removeSong));mountSaveActions();renderLibrary();return}
  const removeAlbum=e.target.closest("[data-remove-album]");if(removeAlbum){writeStore(SAVED_ALBUMS,readStore(SAVED_ALBUMS).filter(x=>x.id!==removeAlbum.dataset.removeAlbum));mountSaveActions();renderLibrary()}
 });
 renderLibrary();
}
function nav(){
 const side=$(".lx-sidebar");if(!side||side.dataset.lxBound)return;side.dataset.lxBound="1";
 const update=()=>{const key=(location.hash||"#home").slice(1);const active=key==="search-panel"?"search":key;$$("a[data-page]",side).forEach(a=>a.classList.toggle("active",a.dataset.page===active))};
 window.addEventListener("hashchange",update);update();
}
function bindGenreFilters(){
 const chips=$(".audio-filter");if(!chips.length||document.documentElement.dataset.lxGenresBound)return;document.documentElement.dataset.lxGenresBound="1";
 const apply=chip=>{const value=chip.textContent.trim().toLowerCase();document.documentElement.dataset.lxActiveGenre=value;chips.forEach(item=>{const active=item===chip;item.classList.toggle("active",active);item.setAttribute("aria-pressed",String(active))});
  $("#music-list .music-card").forEach(card=>{const genre=(card.querySelector(".song-genre")?.textContent||"").trim().toLowerCase();card.hidden=value!=="all music"&&!genre.includes(value)});
 };
 chips.forEach(chip=>{chip.setAttribute("role","button");chip.tabIndex=0;chip.setAttribute("aria-pressed",String(chip.classList.contains("active")));chip.addEventListener("click",()=>apply(chip));chip.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();apply(chip)}})});
 const active=chips.find(chip=>chip.classList.contains("active"))||chips[0];apply(active);
}
function boot(){
 bindGenreFilters();mountShelves();mountSaveActions();bindLibrary();connectExpandedPlayer();nav();
 const y=$("#year");if(y)y.textContent=new Date().getFullYear();
 const search=$("#platform-search-input");
 if(search){search.addEventListener("focus",()=>{location.hash="search-panel"},{once:true})}
 const observer=new MutationObserver(()=>{mountShelves();mountSaveActions();renderLibrary()});
 ["#music-list","#artist-discovery-grid","#albums-list"].forEach(s=>{const el=$(s);if(el)observer.observe(el,{childList:true,subtree:true})});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();