(()=>{"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
function init(){
 const input=$("#platform-search-input"),hint=$("#search-results-hint");
 if(!input||!hint||$("#lousic-live-search-results"))return;
 const root=document.createElement("div");root.id="lousic-live-search-results";root.className="lousic-live-search-results";hint.after(root);
 let focused=false;
 const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const data=()=>[
  {type:"Songs",selector:"#music-list .music-card",title:c=>c.querySelector(".card-content h3")?.textContent?.trim()||"Song",sub:c=>c.querySelector(".card-content>.muted")?.textContent?.trim()||"Lousic release",image:c=>c.querySelector(".cover img")?.src||"",action:c=>c.querySelector(".player-play")?.click()},
  {type:"Artists",selector:"#artist-discovery-grid .artist-tile,#artist-discovery-grid .artist-card",title:c=>c.querySelector("h3,h2,strong")?.textContent?.trim()||c.textContent.trim().split("\n")[0],sub:()=>"Artist profile",image:c=>c.querySelector("img")?.src||"",action:c=>{c.scrollIntoView({behavior:"smooth",block:"center"});c.classList.add("lx-search-highlight");setTimeout(()=>c.classList.remove("lx-search-highlight"),1600)}},
  {type:"Albums & EPs",selector:"#albums-list .album-card",title:c=>c.querySelector("h3,h2,strong")?.textContent?.trim()||c.textContent.trim().split("\n")[0],sub:()=>"Album or EP",image:c=>c.querySelector("img")?.src||"",action:c=>c.click()}
 ];
 function render(){
  const q=input.value.trim().toLowerCase();
  document.body.classList.toggle("lx-search-open",focused||!!q);
  if(!q){hint.textContent="Search songs, artists and albums across Lousic.";root.innerHTML="";return}
  const groups=data().map(group=>({...group,items:$$(group.selector).filter(c=>c.innerText.toLowerCase().includes(q))}));
  const total=groups.reduce((n,g)=>n+g.items.length,0);
  hint.textContent=total?total+" matching result"+(total===1?"":"s"):"No matches found. Try another title or artist.";
  root.innerHTML=groups.filter(g=>g.items.length).map((g,i)=>'<section class="lousic-search-group"><h2>'+g.type+'</h2><div class="lousic-search-list">'+g.items.slice(0,30).map((c,j)=>'<button type="button" class="lousic-search-result" data-search-group="'+i+'" data-search-index="'+j+'">'+(g.image(c)?'<img src="'+esc(g.image(c))+'" alt="" loading="lazy">':'<span class="lousic-search-placeholder">♫</span>')+'<span><strong>'+esc(g.title(c))+'</strong><small>'+esc(g.sub(c))+'</small></span><b>›</b></button>').join("")+'</div></section>').join("");
  root._groups=groups.filter(g=>g.items.length);
 }
 input.addEventListener("focus",()=>{focused=true;document.body.classList.add("lx-search-open")});
 input.addEventListener("blur",()=>setTimeout(()=>{if(!input.value.trim()){focused=false;document.body.classList.remove("lx-search-open")}},140));
 input.addEventListener("keydown",e=>{if(e.key==="Escape"){input.value="";focused=false;input.blur();render()}});
 input.addEventListener("input",render);
 root.addEventListener("click",e=>{const b=e.target.closest("[data-search-group]");if(!b)return;const g=root._groups?.[Number(b.dataset.searchGroup)],c=g?.items[Number(b.dataset.searchIndex)];if(c)g.action(c)});
 render();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();