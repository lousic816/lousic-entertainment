(() => {
 "use strict";
 const toggle=document.querySelector(".mobile-menu-toggle");
 const nav=document.querySelector(".site-header nav");
 if(toggle&&nav){
  const close=()=>{toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-label","Open navigation menu");nav.classList.remove("mobile-menu-open");};
  toggle.addEventListener("click",()=>{const open=toggle.getAttribute("aria-expanded")!=="true";toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-label",open?"Close navigation menu":"Open navigation menu");nav.classList.toggle("mobile-menu-open",open);});
  nav.querySelectorAll("a").forEach(a=>a.addEventListener("click",close));
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
 }
 const sectionToggle=document.querySelector(".admin-sections-toggle");
 const sectionMenu=document.getElementById("admin-sections-menu");
 if(sectionToggle&&sectionMenu){
  sectionToggle.addEventListener("click",()=>{const open=sectionToggle.getAttribute("aria-expanded")!=="true";sectionToggle.setAttribute("aria-expanded",String(open));sectionMenu.classList.toggle("mobile-sections-open",open);});
  sectionMenu.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{sectionToggle.setAttribute("aria-expanded","false");sectionMenu.classList.remove("mobile-sections-open");}));
 }
})();