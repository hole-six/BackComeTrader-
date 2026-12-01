(function(){var K='bc_disc_v1',TTL=2592000000,p=document.getElementById('bcdc');if(!p)return;
try{if(Date.now()-(+localStorage.getItem(K)||0)<TTL)return}catch(e){}
var prev=null;
function items(){return [].slice.call(p.querySelectorAll('a[href],button:not([disabled])')).filter(function(n){return n.getClientRects().length>0})}
function ok(){try{localStorage.setItem(K,String(Date.now()))}catch(e){}
p.style.opacity='';p.style.pointerEvents='none';document.removeEventListener('keydown',key);
setTimeout(function(){p.hidden=true;if(prev&&typeof prev.focus==='function')prev.focus()},220)}
function key(e){if(e.key==='Escape'){ok();return}
if(e.key!=='Tab')return;var f=items();if(!f.length)return;
var first=f[0],last=f[f.length-1],cur=document.activeElement,inside=p.contains(cur);
if(e.shiftKey){if(!inside||cur===first||cur===p){e.preventDefault();last.focus()}}
else if(!inside||cur===last){e.preventDefault();first.focus()}}
prev=document.activeElement;p.hidden=false;p.style.opacity='1';
requestAnimationFrame(function(){setTimeout(function(){try{p.focus({preventScroll:true})}catch(e){p.focus()}},0)});
var b=document.getElementById('bcdc-ok');if(b)b.addEventListener('click',ok);
document.addEventListener('keydown',key)})()