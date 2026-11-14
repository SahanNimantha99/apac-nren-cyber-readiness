(function(){
const order=['light','dark','system'],labels={light:'Light theme',dark:'Dark theme',system:'System theme'};
const icons={light:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',dark:'<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',system:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>'};
function read(){try{const p=localStorage.getItem('theme');return order.includes(p)?p:'system'}catch{return 'system'}}
let pref=read();
function apply(){document.documentElement.dataset.theme=pref==='dark'||(pref==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';const b=document.getElementById('theme-toggle');if(!b)return;const next=order[(order.indexOf(pref)+1)%3];b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[pref]+'</svg>';b.setAttribute('aria-label',labels[pref]+'. Switch to '+labels[next].toLowerCase());b.title=labels[pref]+' (click for '+labels[next].toLowerCase()+')'}
function sync(){pref=read();apply()}apply();window.addEventListener('pageshow',sync);window.addEventListener('storage',sync);matchMedia('(prefers-color-scheme: dark)').addEventListener('change',apply);
document.addEventListener('DOMContentLoaded',()=>{apply();document.getElementById('theme-toggle').addEventListener('click',()=>{pref=order[(order.indexOf(pref)+1)%3];try{localStorage.setItem('theme',pref)}catch{}apply()})});
})();
