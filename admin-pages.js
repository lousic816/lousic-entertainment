/* Lousic Studio — workspace navigation and page routing.
   Keeps every existing management panel and Appwrite workflow in place. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const pages={
 home:{title:"Studio overview",description:"Your Lousic workspace at a glance.",groups:["analytics-panel","release-subscribers-panel"],cards:true},
 music:{title:"Music catalogue",description:"Upload releases, build albums and manage published music.",groups:["song-upload-panel","albums-admin-panel","edit-song-panel","manage-list"]},
 submissions:{title:"Artist submissions",description:"Review music sent to Lousic by artists and labels.",groups:["submissions-panel"]},
 releases:{title:"Release calendar",description:"Schedule upcoming releases and manage premieres.",groups:["releases-panel"]},
 analytics:{title:"Analytics",description:"Track streams, downloads and listener activity.",groups:["analytics-panel"]},
 website:{title:"Website & artists",description:"Manage homepage sections and verified artist profiles.",groups:["verified-artists-panel","homepage-manager"]},
 reports:{title:"Visitor reports",description:"Review issues and feedback sent by listeners.",groups:["problem-reports-panel"]},
 subscribers:{title:"Release subscribers",description:"Manage listeners who signed up for release updates.",groups:["release-subscribers-panel"]},
 security:{title:"Account security",description:"Protect your administrator account.",groups:["admin-password-panel"]},
 community:{title:"Community moderation",description:"Review and moderate comments from the Lousic community.",groups:["community-comments-admin"]}
};
const nav=[["home","Overview","⌂","WORKSPACE"],["music","Music catalogue","♫"],["submissions","Submissions","⇧"],["releases","Release calendar","◷"],["analytics","Analytics","▥"],["website","Website & artists","✦","MANAGE"],["reports","Visitor reports","!"],["subscribers","Subscribers","✉"],["security","Account security","⚙"],["community","Community","◉"]];
function start(){
 const dash=$("dashboard");if(!dash||dash.dataset.lxWorkspace==="ready")return;
 const top=dash.querySelector(":scope > .dashboard-top"),oldNav=$("admin-sections-menu");
 if(!top||!oldNav)return;
 dash.dataset.lxWorkspace="ready";
 const menu=document.createElement("nav");menu.id="admin-sections-menu";menu.className="admin-side-nav lx-studio-nav";menu.setAttribute("aria-label","Studio sections");
 let lastGroup="";
 menu.innerHTML=nav.map(([key,label,icon,group])=>(group&&group!==lastGroup?(lastGroup=group,'<span class="nav-caption">'+group+'</span>'):"")+'<a href="admin.html?page='+key+'" data-studio-page="'+key+'"><span class="studio-nav-icon" aria-hidden="true">'+icon+'</span><span>'+label+'</span></a>').join("");
 oldNav.replaceWith(menu);
 const toggle=document.querySelector(".admin-sections-toggle");
 if(toggle){toggle.setAttribute("aria-controls","admin-sections-menu");toggle.setAttribute("aria-expanded","false");toggle.addEventListener("click",()=>{const open=menu.classList.toggle("mobile-sections-open");toggle.setAttribute("aria-expanded",String(open))})}
 let home=document.getElementById("studio-home-hub");
 if(!home){home=document.createElement("section");home.id="studio-home-hub";home.className="studio-home-hub";top.insertAdjacentElement("afterend",home)}
 const targets=[
  ["song-upload-panel","song-upload"],["albums-admin-panel","albums"],["edit-song-panel","edit-song"],
  ["submissions-panel","submissions"],["releases-panel","releases"],["analytics-panel","analytics"],
  ["verified-artists-panel","verified"],["homepage-manager","homepage"],["problem-reports-panel","reports"],
  ["release-subscribers-panel","subscribers"],["admin-password-panel","security"]
 ];
 const manage=Array.from(dash.children).find(el=>el.matches("section.admin-panel")&&el.querySelector("#manage-list"));
 const wrappers=new Map();
 for(const [id] of targets){const el=$(id);if(el){const target=id==="song-upload-panel"?(el.parentElement?.classList.contains("admin-columns")?el.parentElement:el):el;wrappers.set(id,target)}}
 if(manage)wrappers.set("manage-list",manage);
 const all=[...new Set([...wrappers.values()])];
 const setPage=()=>{
  const key=new URLSearchParams(location.search).get("page")||"home";
  const selected=pages[key]?key:"home",config=pages[selected];
  const analytics=wrappers.get("analytics-panel");
  if(analytics){if(selected==="home")home.append(analytics);else if(selected==="analytics")home.insertAdjacentElement("afterend",analytics)}
  top.querySelector("h1").textContent=config.title;
  const subtitle=top.querySelector(".muted");if(subtitle)subtitle.textContent=config.description;
  all.forEach(el=>{el.hidden=true});
  config.groups.forEach(id=>{
    const el=wrappers.get(id)||$(id);
    if(el)el.hidden=false;
  });
  const communityPanel=$("community-comments-admin");
  if(communityPanel)communityPanel.hidden=selected!=="community";
  // The overview is a real landing page with navigation shortcuts and live analytics.
  home.hidden=!config.cards;
  menu.querySelectorAll("[data-studio-page]").forEach(a=>a.classList.toggle("active",a.dataset.studioPage===selected));
  if(toggle)toggle.hidden=false;
  if(selected==="community"){
    const show=()=>{const panel=$("community-comments-admin");if(panel)panel.hidden=new URLSearchParams(location.search).get("page")!=="community"};
    show();const observer=new MutationObserver(show);observer.observe(dash,{childList:true,subtree:true});setTimeout(()=>observer.disconnect(),5000);
  }
  if(selected!=="home")window.scrollTo({top:0,behavior:"smooth"});
 };
 home.innerHTML='<div class="studio-home-intro"><div><span class="studio-kicker">YOUR CONTROL ROOM</span><h2>Everything in one place.</h2><p>Choose a workspace to publish music, manage releases and understand your audience.</p></div><span class="studio-home-mark">816</span></div><div class="studio-quick-grid">'+nav.filter(x=>x[0]!=="home").map(([key,label,icon])=>'<a class="studio-quick-card" href="admin.html?page='+key+'"><span class="studio-quick-icon">'+icon+'</span><span><strong>'+label+'</strong><small>Open workspace</small></span><b>→</b></a>').join("")+'</div>';
 setPage();
 window.addEventListener("popstate",setPage);
}
function wait(){
 const dash=$("dashboard");if(!dash)return;
 if(!dash.hidden){start();return}
 const observer=new MutationObserver(()=>{if(!dash.hidden){observer.disconnect();start()}});
 observer.observe(dash,{attributes:true,attributeFilter:["hidden"]});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",wait,{once:true});else wait();
})();