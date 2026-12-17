(()=>{"use strict";
const c=window.LOUSIC_CONFIG||{};
if(!window.supabase||!c.supabaseUrl||!c.supabaseAnonKey)return;
const db=window.supabase.createClient(c.supabaseUrl,c.supabaseAnonKey);
const nav=document.querySelector(".site-header nav");if(!nav)return;
const b=document.createElement("button");b.type="button";b.className="lousic-account-button";b.textContent="Sign in";nav.appendChild(b);
const m=document.createElement("div");m.className="lousic-auth-modal";m.hidden=true;
m.innerHTML='<section class="lousic-auth-panel" role="dialog" aria-modal="true"><button type="button" class="lousic-auth-close" aria-label="Close">×</button><p class="eyebrow">YOUR MUSIC. YOUR LOUSIC.</p><h2>Welcome to Lousic</h2><p class="lousic-auth-intro">Sign in or create a free listener account.</p><div class="lousic-auth-tabs"><button type="button" data-mode="signin" class="active">Sign in</button><button type="button" data-mode="signup">Create account</button></div><form class="lousic-auth-form"><label class="name-field" hidden>Display name<input name="display_name" maxlength="80" autocomplete="name"></label><label>Email address<input name="email" type="email" autocomplete="email" required maxlength="254"></label><label>Password<input name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128"></label><button class="button button-primary" type="submit">Sign in</button></form><form class="lousic-code-form" hidden><p>We sent a 6-digit verification code to <strong class="lousic-code-email"></strong>.</p><label>Email verification code<input name="token" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required></label><button class="button button-primary" type="submit">Verify email</button><button type="button" class="lousic-resend">Send a new code</button></form><p class="lousic-auth-status" role="status" aria-live="polite"></p><button type="button" class="lousic-forgot">Forgot password?</button><div class="lousic-account-details" hidden><p class="account-email"></p><button type="button" class="lousic-signout">Sign out</button></div><p class="lousic-auth-footnote">Free listener accounts. Verify your email before signing in.</p></section>';
document.body.appendChild(m);
const f=m.querySelector(".lousic-auth-form"),codeForm=m.querySelector(".lousic-code-form"),s=m.querySelector(".lousic-auth-status"),tabs=m.querySelector(".lousic-auth-tabs"),name=m.querySelector(".name-field"),submit=f.querySelector('[type="submit"]'),details=m.querySelector(".lousic-account-details"),forgot=m.querySelector(".lousic-forgot"),resend=m.querySelector(".lousic-resend");
let mode="signin",pendingEmail="";
const msg=(t,e)=>{s.textContent=t;s.classList.toggle("error",!!e)};
function setMode(v){mode=v;f.hidden=false;codeForm.hidden=true;tabs.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x.dataset.mode===v));name.hidden=v!=="signup";submit.textContent=v==="signup"?"Create free account":"Sign in";forgot.hidden=v!=="signin";msg("")}
function session(x){const u=x?.user;b.textContent=u?"My account":"Sign in";f.hidden=!!u;codeForm.hidden=true;tabs.hidden=!!u;details.hidden=!u;forgot.hidden=!!u||mode!=="signin";m.querySelector("h2").textContent=u?"Your Lousic account":"Welcome to Lousic";m.querySelector(".lousic-auth-intro").textContent=u?"Your listener account is ready.":"Sign in or create a free listener account.";m.querySelector(".account-email").textContent=u?.email||""}
function showCode(email){pendingEmail=email;f.hidden=true;tabs.hidden=true;codeForm.hidden=false;forgot.hidden=true;m.querySelector(".lousic-code-email").textContent=email;msg("Check your inbox (and spam folder) for the 6-digit code.");codeForm.elements.token.focus()}
b.onclick=async()=>{m.hidden=false;document.body.classList.add("lousic-auth-open");const {data}=await db.auth.getSession();session(data.session)};
m.querySelector(".lousic-auth-close").onclick=()=>{m.hidden=true;document.body.classList.remove("lousic-auth-open")};
m.onclick=e=>{if(e.target===m)m.querySelector(".lousic-auth-close").click()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!m.hidden)m.querySelector(".lousic-auth-close").click()});
tabs.onclick=e=>{const x=e.target.closest("[data-mode]");if(x)setMode(x.dataset.mode)};
f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;const d=new FormData(f),email=String(d.get("email")).trim(),password=String(d.get("password"));msg(mode==="signup"?"Creating account…":"Signing in…");let r;
if(mode==="signup"){const display_name=String(d.get("display_name")||"").trim();if(!display_name){msg("Enter a display name.",true);submit.disabled=false;return}r=await db.auth.signUp({email,password,options:{data:{display_name}}})}
else r=await db.auth.signInWithPassword({email,password});
submit.disabled=false;
if(r.error){msg(r.error.message,true);return}
if(mode==="signup"&&!r.data.session){showCode(email);return}
msg("You're signed in.");session(r.data.session);f.reset()
};
codeForm.onsubmit=async e=>{e.preventDefault();const token=String(new FormData(codeForm).get("token")||"").trim();if(!/^\d{6}$/.test(token)){msg("Enter the 6-digit code.",true);return}const verify=codeForm.querySelector('[type="submit"]');verify.disabled=true;msg("Verifying code…");const {data,error}=await db.auth.verifyOtp({email:pendingEmail,token,type:"email"});verify.disabled=false;if(error){msg(error.message,true);return}msg("Email verified. Your account is ready.");session(data.session)};
resend.onclick=async()=>{if(!pendingEmail)return;resend.disabled=true;const {error}=await db.auth.resend({type:"signup",email:pendingEmail});resend.disabled=false;msg(error?error.message:"A new verification code has been sent.",!!error)};
forgot.onclick=async()=>{const email=String(f.elements.email.value||"").trim();if(!email){msg("Enter your email address first.",true);return}const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});msg(error?"Could not send reset email.":"If an account exists, a password-reset email has been sent.",!!error)};
m.querySelector(".lousic-signout").onclick=async()=>{const {error}=await db.auth.signOut();if(error)msg(error.message,true);else{session(null);msg("Signed out.")}};
db.auth.getSession().then(({data})=>session(data.session));
db.auth.onAuthStateChange((_e,x)=>session(x));
})();