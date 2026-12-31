(() => {
  "use strict";
  const dashboard = document.getElementById("dashboard");
  if (!dashboard || dashboard.dataset.studioBuilt === "2") return;
  const topbar = dashboard.querySelector(":scope > .dashboard-top");
  const nav = dashboard.querySelector("#admin-sections-menu");
  const toggle = dashboard.querySelector(".admin-sections-toggle");
  if (!topbar || !nav) return;
  dashboard.dataset.studioBuilt = "2";

  dashboard.classList.add("studio-dashboard");
  const layout = document.createElement("div");
  layout.className = "studio-layout";
  const sidebar = document.createElement("aside");
  sidebar.className = "studio-sidebar";
  sidebar.innerHTML = '<div class="studio-brand"><img class="studio-brand-logo" src="icons/lousic.svg" alt=""><span><b>LOUSIC</b><small>ARTIST & RELEASE CONTROL</small></span></div><div class="studio-side-label">CONTROL ROOM</div>';
  const main = document.createElement("div");
  main.className = "studio-main";
  const content = document.createElement("div");
  content.className = "studio-content";
  sidebar.appendChild(nav);
  main.appendChild(topbar);
  main.appendChild(content);
  layout.append(sidebar, main);
  const children = [...dashboard.children];
  dashboard.insertBefore(layout, toggle || null);
  children.forEach(node => {
    if (node !== topbar && node !== nav && node !== toggle && node !== layout) content.appendChild(node);
  });

  const sectionTitles = {
    "analytics-panel":"Overview & analytics","song-upload-panel":"Release uploader",
    "albums-admin-panel":"Albums & EPs","submissions-panel":"Artist submissions",
    "releases-panel":"Upcoming releases","verified-artists-panel":"Artist management",
    "homepage-manager":"Homepage settings","problem-reports-panel":"Visitor reports",
    "release-subscribers-panel":"Subscribers","admin-password-panel":"Account security",
    "edit-song-panel":"Edit release"
  };
  Object.entries(sectionTitles).forEach(([id,title]) => {
    const section=document.getElementById(id);
    if(section&&!section.querySelector(".studio-section-heading")){
      const h=document.createElement("div");h.className="studio-section-heading";h.textContent=title;section.insertBefore(h,section.firstChild);
    }
  });

  // Distribution-inspired launchpad built from real Lousic workspaces.
  const overview=document.getElementById("analytics-panel");
  if(overview&&!overview.querySelector(".studio-launchpad")){
    const launchpad=document.createElement("section");
    launchpad.className="studio-launchpad";
    launchpad.innerHTML =
      '<div class="studio-launchpad-head"><div><span class="studio-kicker">LOUSIC RELEASE DESK</span><h3>What would you like to work on?</h3><p>Start a release, organise your catalogue or review incoming music.</p></div><span class="studio-platform-tag">LOUSIC PLATFORM</span></div>' +
      '<div class="studio-action-grid">' +
      '<button type="button" class="studio-action-card" data-open-workspace="song-upload-panel"><span class="studio-action-icon">＋</span><strong>Release a single</strong><small>Upload one track with its artwork, credits and release details.</small><b>Start single <i>→</i></b></button>' +
      '<button type="button" class="studio-action-card" data-open-workspace="albums-admin-panel"><span class="studio-action-icon">▤</span><strong>Create an EP or album</strong><small>Build a multi-track project and arrange its tracklist.</small><b>Build project <i>→</i></b></button>' +
      '<button type="button" class="studio-action-card" data-open-workspace="manage-list"><span class="studio-action-icon">♫</span><strong>Manage catalogue</strong><small>Find and manage music already published on Lousic.</small><b>Open catalogue <i>→</i></b></button>' +
      '<button type="button" class="studio-action-card" data-open-workspace="submissions-panel"><span class="studio-action-icon">↗</span><strong>Review submissions</strong><small>Check demos and music sent in by artists.</small><b>Review music <i>→</i></b></button>' +
      '</div><div class="studio-data-note"><span>●</span><p><strong>Platform scope</strong> These tools manage releases on Lousic Entertainment. External store delivery and royalty payouts are not connected, so no store-delivery or earnings figures are being claimed here.</p></div>';
    const heading=overview.querySelector(".studio-section-heading");
    if(heading) heading.after(launchpad); else overview.prepend(launchpad);
  }
  const links=[...nav.querySelectorAll('a[href^="#"]')];
  const activateWorkspace=(target,activeLink)=>{
    if(!target)return;
    const page=[...content.children].find(child=>child===target||child.contains(target));
    if(page) [...content.children].forEach(child=>{child.hidden=child!==page;});
    links.forEach(item=>item.classList.toggle("active",item===activeLink));
    target.scrollIntoView({behavior:"smooth",block:"start"});
    sidebar.classList.remove("studio-sidebar-open");
    if(toggle){toggle.setAttribute("aria-expanded","false");toggle.querySelector("span").textContent="Open workspace navigation";}
  };
  links.forEach(link=>{
    const target=document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1)));
    if(!target)return;
    link.addEventListener("click",event=>{
      event.preventDefault();
      const workspace=target.id==="manage-list"?(target.closest(".admin-panel")||target):target;
      activateWorkspace(workspace,link);
    });
  });
  dashboard.addEventListener("click",event=>{
    const action=event.target.closest("[data-open-workspace]");
    if(!action)return;
    const id=action.dataset.openWorkspace;
    const link=links.find(item=>item.getAttribute("href")==="#"+id);
    if(link)link.click();
  });
  const overviewLink=links.find(link=>link.getAttribute("href")==="#analytics-panel");
  activateWorkspace(document.getElementById("analytics-panel"),overviewLink);
  document.addEventListener("click",event=>{
    if(event.target.closest(".edit-btn")){
      window.setTimeout(()=>activateWorkspace(document.getElementById("edit-song-panel"),null),0);
    }
  });
  if(toggle){
    toggle.classList.add("studio-mobile-sections-toggle");
    toggle.querySelector("span").textContent="Open workspace navigation";
    toggle.addEventListener("click",()=>{
      const open=sidebar.classList.toggle("studio-sidebar-open");
      toggle.setAttribute("aria-expanded",String(open));
      toggle.querySelector("span").textContent=open?"Close navigation":"Open workspace navigation";
    });
  }

  // Stable single-page release form: required controls stay visible to mobile browsers.
  const form=document.getElementById("song-form");
  if(form){
    const creditField=form.querySelector(".artist-credits-field");
    const legacy=document.getElementById("featured-artists-text");
    if(creditField&&legacy&&!form.dataset.creditsBound){
      form.dataset.creditsBound="1";
      const lists={secondary:[],featured:[]};
      const renderList=(role)=>{
        const target=creditField.querySelector("[data-credit-list='"+role+"']");
        if(!target)return;
        target.replaceChildren();
        lists[role].forEach((name,index)=>{
          const chip=document.createElement("span");chip.className="credit-chip";
          const label=document.createElement("span");label.textContent=name;
          const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Remove "+name);
          remove.addEventListener("click",()=>{lists[role].splice(index,1);renderList(role);syncFeatured();});
          chip.append(label,remove);target.append(chip);
        });
      };
      const syncFeatured=()=>{legacy.value=lists.featured.join(", ");};
      ["secondary","featured"].forEach(role=>{
        const input=creditField.querySelector("[data-credit-input='"+role+"']");
        const add=()=>{
          const value=input.value.trim();if(!value)return;
          if(!lists[role].some(name=>name.toLowerCase()===value.toLowerCase()))lists[role].push(value);
          input.value="";renderList(role);syncFeatured();input.focus();
        };
        creditField.querySelector("[data-credit-add='"+role+"']")?.addEventListener("click",add);
        input?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();add();}});
      });
      form.addEventListener("reset",()=>{
        Object.keys(lists).forEach(role=>{lists[role].splice(0);renderList(role);});
        creditField.querySelectorAll("[data-credit-single]").forEach(input=>input.value="");
        syncFeatured();
      });
      window.lousicCollectReleaseCredits=()=>{
        const single={};
        creditField.querySelectorAll("[data-credit-single]").forEach(input=>{single[input.dataset.creditSingle]=input.value.trim();});
        return {primary_artist:document.getElementById("song-artist").value.trim(),secondary_artists:[...lists.secondary],featured_artists:[...lists.featured],...single};
      };
    }
  }

  const uploadForm=document.getElementById("song-form");
  if(uploadForm){
    const status=document.getElementById("song-message");
    if(status){status.setAttribute("aria-live","polite");status.classList.add("studio-upload-status");}
    uploadForm.addEventListener("submit",()=>{uploadForm.classList.add("studio-uploading");if(status)status.textContent="Uploading your release securely…";});
    uploadForm.addEventListener("reset",()=>uploadForm.classList.remove("studio-uploading"));
  }
  window.addEventListener("lousic:song-saved",()=>{
    const link=nav.querySelector('a[href="#manage-list"]');if(link)link.classList.add("studio-has-update");
  });
})();