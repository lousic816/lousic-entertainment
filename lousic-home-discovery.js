/* LOUSIC HOME DISCOVERY — playlist shortcuts and live trending artwork */
(() => {
  "use strict";
  const music = document.getElementById("music-list");
  if (!music) return;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const songs = () => Array.from(music.querySelectorAll(".music-card")).map(card => ({
    id: card.id.replace(/^song-/,""),
    title: card.querySelector(".card-content h3")?.textContent.trim() || "Untitled",
    artist: card.querySelector(".card-content > .muted")?.textContent.trim() || "Unknown artist",
    genre: card.querySelector(".song-genre")?.textContent.trim() || "",
    streams: Number((card.querySelector(".stream-count")?.textContent || "0").replace(/,/g,"")) || 0,
    cover: card.querySelector(".cover img")?.src || "",
    card
  }));
  const playlistDefs = [
    {name:"Lousic Vibes",sub:"The Lousic selection",terms:[],tag:"LOUSIC VIBES"},
    {name:"Dancehall Heat",sub:"Dancehall & reggae",terms:["dancehall","reggae","ragga","soca"],tag:"DANCEHALL"},
    {name:"Afrobeats Flow",sub:"Afrobeats & African sounds",terms:["afrobeats","afro","amapiano","bongo","afro-pop"],tag:"AFROBEATS"},
    {name:"Trap World",sub:"Hip-hop, trap & drill",terms:["trap","hip-hop","rap","drill"],tag:"TRAP WORLD"}
  ];
  function ensureHome(){
    const search=document.querySelector(".site-global-search");
    const hero=document.getElementById("hero-section");
    if(search && hero && !search.dataset.homePositioned){hero.insertAdjacentElement("afterend",search);search.dataset.homePositioned="true";}
    if(!document.querySelector(".lousic-made-for-you")){
      const section=document.createElement("section");
      section.className="section lousic-made-for-you";
      section.innerHTML='<div class="section-heading"><div><p class="eyebrow">YOUR SOUNDTRACK</p><h2>Made for you</h2></div></div><div class="lousic-playlist-row"></div>';
      const featured=document.getElementById("featured-track");
      (featured?.parentNode || music.parentNode).insertBefore(section,featured || music);
      section.querySelector(".lousic-playlist-row").innerHTML=playlistDefs.map((p,i)=>{
        const match=songs().find(s=>p.terms.length ? p.terms.some(t=>s.genre.toLowerCase().includes(t)) : true) || songs()[i] || songs()[0];
        const art=match?.cover ? '<img src="'+esc(match.cover)+'" alt="" loading="lazy">' : "";
        return '<button type="button" class="lousic-playlist" data-playlist="'+i+'"><span class="lousic-playlist-art">'+art+'<b>'+esc(p.tag)+'</b></span><strong>'+esc(p.name)+'</strong><small>'+esc(p.sub)+'</small></button>';
      }).join("");
      section.addEventListener("click",event=>{
        const button=event.target.closest("[data-playlist]");
        if(!button)return;
        const p=playlistDefs[Number(button.dataset.playlist)];
        const match=songs().find(s=>p.terms.length ? p.terms.some(t=>s.genre.toLowerCase().includes(t)) : true);
        document.getElementById("music")?.scrollIntoView({behavior:"smooth"});
        if(match)match.card.scrollIntoView({behavior:"smooth",block:"center"});
      });
    }
    const recent=document.getElementById("recently-played");
    const recommendations=document.getElementById("recommended-for-you");
    if(recent && recommendations && !document.querySelector(".lousic-home-lower")){
      const lower=document.createElement("div");
      lower.className="lousic-home-lower";
      recent.parentNode.insertBefore(lower,recent);
      lower.append(recent);
      const trend=document.createElement("section");
      trend.className="section lousic-home-trending";
      trend.innerHTML='<div class="section-heading"><div><p class="eyebrow">LOCAL DISCOVERY</p><h2>Trending in Malawi</h2></div><a href="section.html?view=charts">See all →</a></div><div class="lousic-home-trending-grid"></div>';
      lower.append(trend);
    }
    renderTrending();
  }
  function renderTrending(){
    const target=document.querySelector(".lousic-home-trending-grid");
    if(!target)return;
    const list=songs().sort((a,b)=>b.streams-a.streams).slice(0,3);
    target.innerHTML=list.length?list.map(s=>'<button type="button" class="lousic-trending-card" data-trend-song="'+esc(s.id)+'">'+(s.cover?'<img src="'+esc(s.cover)+'" alt="" loading="lazy">':'<span class="lousic-playlist-art"></span>')+'<strong>'+esc(s.title)+'</strong><small>'+esc(s.artist)+'</small></button>').join(""):'<p class="muted">New releases will appear here.</p>';
    target.onclick=event=>{const button=event.target.closest("[data-trend-song]");if(!button)return;document.getElementById("song-"+button.dataset.trendSong)?.scrollIntoView({behavior:"smooth",block:"center"});};
  }
  const observer=new MutationObserver(()=>{if(songs().length){ensureHome();renderTrending();}});
  observer.observe(music,{childList:true,subtree:true});
  if(songs().length)ensureHome();
  window.addEventListener("lousic:song-played",renderTrending);
})();