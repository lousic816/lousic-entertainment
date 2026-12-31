/* Temporary New Year greeting: active 1–2 January 2027 in Malawi time. */
(()=>{"use strict";
 const zone="Africa/Blantyre";
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const date=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 if(date.year!=="2027"||date.month!=="01"||!["01","02"].includes(date.day))return;
 if(document.getElementById("lousic-new-year"))return;
 const overlay=document.createElement("div");
 overlay.id="lousic-new-year";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby","ly-title");
 overlay.innerHTML='<span class="ly-spark"></span><span class="ly-spark"></span><span class="ly-spark"></span><span class="ly-spark"></span><span class="ly-burst one"></span><span class="ly-burst two"></span><section class="ly-card"><div class="ly-kicker">Lousic Entertainment</div><h2 id="ly-title">Happy New Year</h2><span class="ly-year">2027</span><p>Wishing you a year filled with great music, fresh beginnings and unforgettable moments. Thank you for being part of Lousic.</p><button class="ly-close" type="button">Let’s celebrate</button></section>';
 document.body.appendChild(overlay);
 const close=()=>{overlay.remove();};
 overlay.querySelector(".ly-close").addEventListener("click",close);
 overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
 const onKey=e=>{if(e.key==="Escape"){close();document.removeEventListener("keydown",onKey);}};
 document.addEventListener("keydown",onKey);
 setTimeout(()=>{if(overlay.isConnected)close();},11000);
})();
