/* Playback reliability guard: clear, actionable feedback for failed media loads. */
(()=>{"use strict";
const isTrack=a=>a instanceof HTMLAudioElement&&a.matches("audio.song-audio");
const messageFor=code=>({1:"Playback was interrupted. Press Play to try again.",2:"A network problem stopped this song from loading. Check your connection and try again.",3:"This audio file could not be decoded. The uploaded file may be damaged or unsupported.",4:"This audio format or file address is not supported."})[code]||"This song could not be played. Please try again.";
document.addEventListener("error",event=>{
 const audio=event.target;if(!isTrack(audio))return;
 const card=audio.closest(".music-card,.album-track");if(!card)return;
 const host=card.querySelector(".custom-player")||card;
 let note=host.querySelector(".playback-error,.audio-error");
 if(!note){note=document.createElement("p");note.className="playback-error";note.setAttribute("role","status");host.append(note)}
 note.textContent=messageFor(audio.error?.code);
 note.hidden=false;
},true);
document.addEventListener("playing",event=>{
 const audio=event.target;if(!isTrack(audio))return;
 const card=audio.closest(".music-card,.album-track");card?.querySelector(".playback-error")?.remove();
},true);
document.addEventListener("click",event=>{
 const button=event.target.closest(".player-play");if(!button)return;
 const card=button.closest(".music-card,.album-track");const audio=card?.querySelector("audio.song-audio");
 if(!audio)return;
 const source=audio.currentSrc||audio.src||audio.getAttribute("src");
 if(!source){let note=card.querySelector(".playback-error");if(!note){note=document.createElement("p");note.className="playback-error";note.setAttribute("role","status");card.querySelector(".custom-player")?.append(note)}note.textContent="This release has no playable audio file yet.";note.hidden=false}
},true);
})();