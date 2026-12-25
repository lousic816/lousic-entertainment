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

  // Turn the existing, working single-song form into a guided multi-step release flow.
  const form=document.getElementById("song-form");
  if(form&&!form.dataset.wizardBuilt){
    form.dataset.wizardBuilt="1";
    const labels=[...form.children].filter(node=>node.tagName==="LABEL"||node.classList.contains("featured-artist-field"));
    const groups=[
      {title:"01 · Release identity",hint:"Start with the song's identity.",ids:["song-title","song-artist","song-genre"]},
      {title:"02 · Artist credits",hint:"Add every featured artist separately.",ids:["featured-artists-text"]},
      {title:"03 · Audio & artwork",hint:"Choose the master audio and cover image.",ids:["song-audio","song-cover"]},
      {title:"04 · Release details",hint:"Add optional lyrics, links or a publishing time.",ids:["song-lyrics","song-publish-at","song-spotify","song-youtube","song-audiomack"]}
    ];
    const steps=groups.map((group,index)=>{
      const panel=document.createElement("section");panel.className="release-step";panel.dataset.step=String(index);
      panel.innerHTML='<div class="release-step-heading"><span>'+group.title+'</span><p>'+group.hint+'</p></div>';
      form.insertBefore(panel,form.querySelector('button[type="submit"]'));
      return panel;
    });
    const assigned=new Set();
    labels.forEach(node=>{
      const ids=[...node.querySelectorAll("[id]")].map(el=>el.id);
      const stepIndex=groups.findIndex(group=>group.ids.some(id=>ids.includes(id)) || (node.classList.contains("featured-artist-field")&&group.ids.includes("featured-artists-text")));
      if(stepIndex>=0){steps[stepIndex].appendChild(node);ids.forEach(id=>assigned.add(id));}
    });
    const progress=document.createElement("div");progress.className="release-wizard-progress";
    progress.innerHTML='<div class="release-progress-copy"><b>Release setup</b><span class="release-progress-count">Step 1 of 4</span></div><div class="release-progress-track"><i></i></div><div class="release-progress-tabs">'+groups.map((g,i)=>'<span data-tab="'+i+'">'+g.title.split(" · ")[1]+'</span>').join("")+'</div>';
    form.insertBefore(progress,form.firstChild);
    const actions=document.createElement("div");actions.className="release-wizard-actions";
    actions.innerHTML='<button type="button" class="button button-outline" data-wizard-back disabled>Back</button><button type="button" class="button button-primary" data-wizard-next>Continue</button>';
    form.insertBefore(actions,form.querySelector('button[type="submit"]'));
    const submit=form.querySelector('button[type="submit"]');
    submit.textContent="Publish release";
    let current=0;
    const showStep=()=>{
      steps.forEach((step,i)=>step.hidden=i!==current);
      progress.querySelector(".release-progress-count").textContent="Step "+(current+1)+" of "+steps.length;
      progress.querySelector(".release-progress-track i").style.width=((current+1)/steps.length*100)+"%";
      progress.querySelectorAll("[data-tab]").forEach((tab,i)=>tab.classList.toggle("active",i===current));
      actions.querySelector("[data-wizard-back]").disabled=current===0;
      actions.querySelector("[data-wizard-next]").hidden=current===steps.length-1;
      submit.hidden=current!==steps.length-1;
    };
    const validate=()=>{
      const required=[...steps[current].querySelectorAll("input[required],select[required],textarea[required]")];
      for(const field of required){if(!field.reportValidity())return false;}
      return true;
    };
    actions.querySelector("[data-wizard-back]").addEventListener("click",()=>{if(current>0){current--;showStep();}});
    actions.querySelector("[data-wizard-next]").addEventListener("click",()=>{if(!validate())return;if(current<steps.length-1){current++;showStep();steps[current].querySelector("input,select,textarea")?.focus({preventScroll:true});}});
    showStep();
    form.addEventListener("reset",()=>{current=0;showStep();});
    // Structured distribution-style credits. Keep the old field only as a hidden
    // compatibility bridge for the existing artist-profile linker.
    const legacy=document.getElementById("featured-artists-text");
    if(legacy){
      legacy.hidden=true;
      const oldLabel=legacy.closest("label");if(oldLabel)oldLabel.hidden=true;
      const field=legacy.closest(".featured-artist-field");
      const oldPicker=field.querySelector(".featured-artist-picker-details");
      const intro=field.querySelector(":scope > p");
      if(intro)intro.remove();
      const roleWrap=document.createElement("div");roleWrap.className="credit-workspace";
      roleWrap.innerHTML=
        '<div class="credit-group"><div class="credit-group-head"><span>01</span><div><b>Primary artist</b><small>Main artist already entered in Release identity.</small></div><em>Required</em></div><div class="credit-readonly" data-primary-credit></div></div>'+
        '<div class="credit-group"><div class="credit-group-head"><span>02</span><div><b>Secondary artists</b><small>Additional main performers, each entered separately.</small></div></div><div class="credit-entry-row"><input data-credit-input="secondary" placeholder="Add a secondary artist" maxlength="100"><button type="button" class="button button-outline" data-credit-add="secondary">Add</button></div><div class="credit-chips" data-credit-list="secondary"></div></div>'+
        '<div class="credit-group"><div class="credit-group-head"><span>03</span><div><b>Featured artists</b><small>Guest performers on this release.</small></div></div><div class="credit-entry-row"><input data-credit-input="featured" placeholder="Add a featured artist" maxlength="100"><button type="button" class="button button-outline" data-credit-add="featured">Add</button></div><div class="credit-chips" data-credit-list="featured"></div></div>'+
        '<div class="credit-grid">'+
        '<label>Producer<input data-credit-single="producer" maxlength="160" placeholder="Producer name"></label>'+
        '<label>Songwriter<input data-credit-single="songwriter" maxlength="160" placeholder="Songwriter name"></label>'+
        '<label>Composer<input data-credit-single="composer" maxlength="160" placeholder="Composer name"></label>'+
        '<label>Music publisher<input data-credit-single="publisher" maxlength="160" placeholder="Publisher name"></label>'+
        '<label>Record label<input data-credit-single="label" maxlength="160" placeholder="Label name"></label>'+
        '<label>Copyright owner (C)<input data-credit-single="copyright_c" maxlength="160" placeholder="Name or company"></label>'+
        '<label>Phonogram owner (P)<input data-credit-single="copyright_p" maxlength="160" placeholder="Name or company"></label>'+
        '</div><p class="credit-footnote">Credits are saved with the release. Add only accurate names and rights information.</p>';
      field.insertBefore(roleWrap,legacy);
      const lists={secondary:[],featured:[]};
      const renderList=(role)=>{
        const target=roleWrap.querySelector('[data-credit-list="'+role+'"]');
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
        const input=roleWrap.querySelector('[data-credit-input="'+role+'"]');
        const add=()=>{
          const value=input.value.trim();
          if(!value)return;
          if(!lists[role].some(name=>name.toLowerCase()===value.toLowerCase()))lists[role].push(value);
          input.value="";renderList(role);syncFeatured();input.focus();
        };
        roleWrap.querySelector('[data-credit-add="'+role+'"]').addEventListener("click",add);
        input.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();add();}});
      });
      const primary=roleWrap.querySelector("[data-primary-credit]");
      const mainArtist=document.getElementById("song-artist");
      const refreshPrimary=()=>{primary.textContent=mainArtist.value.trim()||"Enter the main artist in Release identity";};
      mainArtist.addEventListener("input",refreshPrimary);refreshPrimary();
      form.addEventListener("reset",()=>{
        Object.keys(lists).forEach(role=>{lists[role].splice(0);renderList(role);});
        roleWrap.querySelectorAll("[data-credit-single]").forEach(input=>input.value="");
        refreshPrimary();syncFeatured();
      });
      // Remove the legacy artist-profile checkbox picker completely. It is
      // replaced by the individual secondary/featured artist entry controls.
      field.querySelectorAll(".featured-artist-picker-details, #featured-artists-picker").forEach(node=>node.remove());
      if(oldPicker)oldPicker.remove();
      window.lousicCollectReleaseCredits=()=>{
        const single={};
        roleWrap.querySelectorAll("[data-credit-single]").forEach(input=>{single[input.dataset.creditSingle]=input.value.trim();});
        return {
          primary_artist:mainArtist.value.trim(),
          secondary_artists:[...lists.secondary],
          featured_artists:[...lists.featured],
          ...single
        };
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