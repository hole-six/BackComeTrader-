(function(){var K='bc_riskbar_v1',b=document.getElementById('bc-rb');if(!b)return;
try{if(localStorage.getItem(K)==='1')return}catch(e){}
function pad(){var h=b.offsetHeight;if(h>0)h+=parseFloat(getComputedStyle(b).bottom)||0;var v=h>0?h+'px':'0px';var d=document.documentElement;d.style.paddingBottom=h>0?h+'px':'';d.style.setProperty('--bc-rb-h',v)}
b.hidden=false;b.style.translate='none';
if(window.ResizeObserver){new ResizeObserver(pad).observe(b)}else{pad();window.addEventListener('resize',pad)}
var x=document.getElementById('bc-rb-x');if(x)x.addEventListener('click',function(){
try{localStorage.setItem(K,'1')}catch(e){}
b.style.translate='';document.documentElement.style.paddingBottom='';
document.documentElement.style.setProperty('--bc-rb-h','0px');
setTimeout(function(){b.hidden=true},320)})})()