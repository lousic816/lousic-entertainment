(() => {
  "use strict";
  const dashboard=document.getElementById("dashboard");
  if(!dashboard)return;
  dashboard.classList.add("admin-workspace-v2");
  const toggle=dashboard.querySelector(".admin-sections-toggle");
  const nav=document.getElementById("admin-sections-menu");
  const links=[...(nav?.querySelectorAll('a[href^="#"]')||[])];
  if(toggle&&nav){
    toggle.addEventListener("click",()=>{
      const open=nav.classList.toggle("mobile-open");
      toggle.setAttribute("aria-expanded",String(open));
      toggle.querySelector("span").textContent=open?"Close studio navigation":"Dashboard sections";
    });
  }
  links.forEach(link=>{
    link.addEventListener("click",()=>{
      links.forEach(item=>item.classList.remove("active"));
      link.classList.add("active");
      if(nav&&window.matchMedia("(max-width: 760px)").matches){
        nav.classList.remove("mobile-open");
        toggle?.setAttribute("aria-expanded","false");
        if(toggle?.querySelector("span"))toggle.querySelector("span").textContent="Dashboard sections";
      }
    });
  });
  const targets=links.map(link=>document.querySelector(link.getAttribute("href"))).filter(Boolean);
  if("IntersectionObserver"in window){
    const observer=new IntersectionObserver(entries=>{
      const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
      if(!visible)return;
      links.forEach(link=>link.classList.toggle("active",link.getAttribute("href")==="#"+visible.target.id));
    },{rootMargin:"-18% 0px -68% 0px",threshold:[0,.1,.35]});
    targets.forEach(target=>observer.observe(target));
  }
  const hero=dashboard.querySelector(":scope > .dashboard-top");
  if(hero&&!hero.querySelector(".command-centre-meta")){
    const meta=document.createElement("div");
    meta.className="command-centre-meta";
    meta.innerHTML='<span class="command-dot"></span><span>LOUSIC STUDIO / PRIVATE CONTROL CENTRE</span>';
    hero.querySelector("div")?.append(meta);
  }
})();