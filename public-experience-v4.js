(()=>{"use strict";
const links=[...document.querySelectorAll(".public-rail-nav a[href^='#'],.public-mobile-nav a[href^='#']")];
const targets=[...new Set(links.map(a=>document.querySelector(a.getAttribute("href"))).filter(Boolean))];
const label=document.getElementById("public-current-section");
function activate(id){links.forEach(a=>a.classList.toggle("active",a.getAttribute("href")==="#"+id));if(label){const active=links.find(a=>a.getAttribute("href")==="#"+id);label.textContent=(active?.innerText||"DISCOVER").trim().replace(/\s+/g," ").toUpperCase()}}
links.forEach(a=>a.addEventListener("click",()=>activate(a.getAttribute("href").slice(1))));
if("IntersectionObserver"in window){const observer=new IntersectionObserver(entries=>{const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(visible)activate(visible.target.id)},{rootMargin:"-20% 0px -65% 0px",threshold:[0,.1,.3,.6]});targets.forEach(t=>observer.observe(t))}
})();