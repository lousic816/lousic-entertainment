(() => {
  "use strict";
  const pageView = new URLSearchParams(location.search).get("view");
  if (pageView && pageView !== "report") return;
  const cfg=window.LOUSIC_CONFIG||{};
  if(!window.supabase||!cfg.appwriteEndpoint||!cfg.appwriteProjectId)return;
  const db=window.supabase.createClient(cfg.appwriteEndpoint,cfg.appwriteProjectId);
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const form=$("problem-report-form");
  if(form)form.addEventListener("submit",async e=>{
    e.preventDefault();const status=$("problem-report-status");const button=form.querySelector('button[type="submit"]');
    if($("problem-website").value.trim()){form.reset();status.textContent="Thank you. Your report has been received.";return;}
    const description=$("problem-description").value.trim();const category=$("problem-category").value;
    if(!description||!category){status.textContent="Choose a category and describe the problem.";status.className="message error";return;}
    button.disabled=true;button.textContent="Sending…";status.textContent="Sending your report…";
    try{const {error}=await db.from("problem_reports").insert({reporter_name:$("problem-name").value.trim()||null,reporter_email:$("problem-email").value.trim()||null,category,description});if(error)throw error;form.reset();status.textContent="Your report has been sent. Thank you for helping us improve Lousic.";status.className="message";}
    catch(err){status.textContent=err.message||"Could not send your report. Please try again.";status.className="message error";}
    finally{button.disabled=false;button.textContent="Send report";}
  });
  async function loadReports(){const list=$("problem-reports-list");if(!list)return;const session=await db.auth.getSession();if(session.error||!session.data.session){list.innerHTML='<p class="muted">Sign in as an administrator to view reports.</p>';return;}const access=await db.rpc("is_lousic_admin");if(access.error||access.data!==true){list.innerHTML='<p class="message error">Administrator access required.</p>';return;}list.innerHTML='<p class="muted">Loading reports…</p>';const {data,error}=await db.from("problem_reports").select("*").order("created_at",{ascending:false});if(error){list.innerHTML='<p class="message error">'+esc(error.message)+'</p>';return;}if(!data?.length){list.innerHTML='<p class="muted">No problem reports yet.</p>';return;}list.innerHTML=data.map(r=>'<article class="feature-admin-card" data-report-id="'+esc(r.id)+'"><div><p class="eyebrow">'+esc(r.status)+'</p><h3>'+esc(r.category)+'</h3><p>'+esc(r.description)+'</p><p class="muted">'+esc(r.reporter_name||"Anonymous")+' · '+esc(r.reporter_email||"No email")+' · '+esc(new Date(r.created_at).toLocaleString())+'</p></div><div class="feature-actions"><button class="button button-outline report-resolve" data-id="'+esc(r.id)+'" type="button">'+(r.status==="resolved"?"Reopen":"Mark resolved")+'</button><button class="delete-btn report-delete" data-id="'+esc(r.id)+'" type="button">Delete</button></div></article>').join("");list.querySelectorAll(".report-resolve").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;const card=b.closest("[data-report-id]");const current=card.querySelector(".eyebrow").textContent;const {error}=await db.from("problem_reports").update({status:current==="resolved"?"open":"resolved"}).eq("id",b.dataset.id);if(error)alert(error.message);await loadReports();}));list.querySelectorAll(".report-delete").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Delete this problem report?"))return;b.disabled=true;const {error}=await db.from("problem_reports").delete().eq("id",b.dataset.id);if(error)alert(error.message);await loadReports();}));}
  db.auth.onAuthStateChange(()=>{window.setTimeout(loadReports,150);});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",loadReports);else loadReports();
})();
