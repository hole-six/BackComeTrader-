(function(){var I="1043666184690051";
function L(){if(window.fbq)return;!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
window.fbq('init',I);window.fbq('track','PageView')}
try{var o=JSON.parse(localStorage.getItem("bc_consent_v1")||'null');
if(o&&o.rev===2&&typeof o.ts==='number'&&Date.now()-o.ts<=31536000000&&o.marketing===true)L()}catch(e){}
window.addEventListener('bc:consent',function(e){if(e&&e.detail&&e.detail.marketing===true)L()})})();