(function(w){
if(w.__bcGaLite)return;w.__bcGaLite=1;
var d=w.document,n=w.navigator,l=w.location,I='G-8NLTVFVY00',K='_ga_'+I.slice(2),q=w.dataLayer=w.dataLayer||[],J=encodeURIComponent;
var N=['ad_storage','analytics_storage','ad_user_data','ad_personalization'],B=l.hostname.split('.').slice(-2).join('.');
var go=0,wt=0,C,D={},U={},R=0,X=63072e3,P=Date.now(),M={},H=0,A=0,E=0,T=0,O=0,sc=0,Z=0,Y='';
var on=(t,e,f,o)=>t.addEventListener(e,f,o),at=(e,k)=>e.getAttribute(k),pg=()=>l.href.split('#')[0];
var L=pg(),F=d.referrer;
var inR=()=>R&&(C===''||R.r.indexOf(C)>=0);
var dv=k=>R&&R.v[k]&&inR()?R.v[k]:D[k];
var ok=k=>(U[k]||dv(k))!='denied';
var ix=v=>v=='granted'?2:v=='denied'?1:0;
var gl=k=>'lmnpqrtuv'[ix(dv(k))*3+ix(U[k])];
var rc=k=>{var m=d.cookie.match('(?:^|; )'+k+'=([^;]*)');return m?m[1]:''};
var wc=(k,v)=>{d.cookie=k+'='+v+';path=/'+(/\.[a-z]+$/i.test(B)?';domain=.'+B:'')+(X?';max-age='+X:'')};
var ps=v=>{var p=v.replace(/%24/g,'$').split('.'),o={};
if(p[0]=='GS2')(p[2]||'').split('$').map(x=>o[x[0]]=x.slice(1));
else if(p[0]=='GS1')o={s:p[2],o:p[3],g:p[4],t:p[5],j:p[6],l:p[7],h:p[8]};
o.o=+o.o;o.t=+o.t;return o.s&&o.o&&o.t?o:0};
var ss=en=>{var t=Date.now()/1e3|0,a=ok(N[1]),s,f=0,x=0,g;
if(a){g=rc('_ga').split('.');if(g[3])M.c=g[2]+'.'+g[3];s=ps(rc(K))||M.s;M.k=1}
else{if(M.k)M={};s=M.s}
if(!M.c)M.c=(1+Math.random()*2147483646|0)+'.'+t,f=1;
if(!s)s={s:t,o:1,t:t},f=x=1;
else if(t>s.t+1800)s.s=t,s.o++,s.g=0,s.h=0,x=1;
if(!x&&(E>1e4||en=='page_view'))s.g=1;
s.j=Math.max(0,(+s.j||0)-Math.max(0,t-s.t))||60;
s.t=t;M.s=s;
if(a)wc('_ga','GA1.1.'+M.c),wc(K,'GS2.1.s'+s.s+'$o'+s.o+'$g'+(s.g==1?1:0)+'$t'+t+'$j'+s.j+'$l'+(s.l||0)+'$h'+(s.h||0)+(s.d?'$d'+s.d:''));
return[f,x,s]};
var tk=()=>{var t=Date.now();if(T)A+=t-T,E+=t-T;T=!O&&d.visibilityState=='visible'&&d.hasFocus()?t:0};
var hit=(en,e,ee)=>{tk();var r=ss(en),s=r[2],k,v,y,p=['v=2','tid='+I,'_p='+P,'gcs=G1'+(ok(N[0])?1:0)+(ok(N[1])?1:0),'gcd=13'+N.map(gl).join(3)+'5l1','npa='+(ok(N[0])&&ok(N[3])?0:1),'dma='+(inR()?1:0),'cid='+M.c,'ul='+J((n.language||'').toLowerCase()),'sr='+w.screen.width+'x'+w.screen.height,Y,'_s='+ ++H,'sid='+s.s,'sct='+s.o,'seg='+(s.g==1?1:0),'dl='+J(L),F&&'dr='+J(F),'dt='+J(d.title),'en='+J(en),r[0]&&'_fv=1&_nsi=1',r[1]&&'_ss=1',ee&&'_ee=1'];
for(k in e)v=e[k],y=typeof v,y=='number'?p.push('epn.'+J(k)+'='+v):v!=null&&y!='object'&&y!='function'&&p.push('ep.'+J(k)+'='+J((v+'').slice(0,100)));
A&&p.push('_et='+A);A=0;
v='https://www.google-analytics.com/g/collect?'+p.filter(x=>x).join('&');
try{n.sendBeacon&&n.sendBeacon(v)||w.fetch(v,{method:'POST',keepalive:true,mode:'no-cors'}).catch(()=>0)}catch(x){}};
var pv=(b,ee)=>{var u=new URLSearchParams(l.search),t=['q','s','search','query','keyword'].map(k=>u.get(k)).find(v=>v);
t&&hit('view_search_results',{search_term:t});
hit('page_view',b?{navigation_type:b}:{},ee);sc=0};
var nav=()=>{var u=pg();u!=L&&(F=L,L=u,pv())};
var cmd=a=>{if(!a||typeof a[0]!='string')return;var c=a[0],x=a[1],y=a[2]||{},v={},k;
if(c=='consent'){for(k in y)/^(ad|analytics)_/.test(k)&&(v[k]=y[k]);x=='default'?y.region?R={v:v,r:[].concat(y.region).map(r=>(r+'').toUpperCase())}:Object.assign(D,v):x=='update'&&Object.assign(U,v)}
else if(c=='js')P=+x||P;
else if(c=='config'&&x==I){if(y.cookie_expires!=null)X=+y.cookie_expires;y.send_page_view!==false&&pv(0,1)}
else if(c=='event'&&x&&(!y.send_to||(y.send_to+'').indexOf(I)>=0))hit(x,y,1)};
var ad=(o,k,v)=>{v&&(o[k]=v)};
var fo=(f,o)=>(ad(o,'form_id',at(f,'id')),ad(o,'form_name',at(f,'name')),o.form_destination=new URL(at(f,'action')||'',l.href).href,o.form_length=f.elements.length,o);
var run=()=>{if(go)return;go=1;T=A=E=0;tk();
q.map(a=>a&&a[0]=='consent'&&cmd(a));q.map(a=>a&&a[0]!='consent'&&cmd(a));
var p=q.push;q.push=function(){[].map.call(arguments,cmd);return p.apply(q,arguments)};
['pushState','replaceState'].map(k=>{var f=w.history[k];w.history[k]=function(){var r=f.apply(this,arguments);setTimeout(nav,100);return r}});
on(w,'popstate',()=>setTimeout(nav,100));
on(w,'scroll',()=>{sc||Z||(Z=setTimeout(()=>{Z=0;!sc&&w.innerHeight+w.scrollY>=.9*d.documentElement.scrollHeight&&(sc=1,hit('scroll',{percent_scrolled:90}))},200))},{passive:true});
on(d,'click',e=>{var a=e.target.closest&&e.target.closest('a[href]'),o={},u,m;if(!a)return;try{u=new URL(a.href)}catch(x){return}
if(!/^https?:$/.test(u.protocol))return;
m=u.pathname.match(/\.(pdf|xlsx?|docx?|txt|rtf|csv|exe|key|pp[st]x?|7z|pkg|rar|gz|zip|avi|mov|mp4|mpe?g|wmv|midi?|mp3|wav|wma)$/i);ad(o,'link_id',a.id);
if(m)o.link_url=u.href,ad(o,'link_text',a.textContent.trim()),o.file_name=u.pathname,o.file_extension=m[1].toLowerCase(),hit('file_download',o);
else if(!('.'+u.hostname).endsWith('.'+B))ad(o,'link_classes',at(a,'class')),o.link_url=u.href,o.link_domain=u.hostname,o.outbound='true',hit('click',o)},true);
on(d,'input',e=>{var f=e.target.form;f&&!f.__bcS&&(f.__bcS=1,hit('form_start',fo(f,{})))},true);
on(w,'submit',e=>{var f=e.target,s=e.submitter;f.elements&&!e.defaultPrevented&&hit('form_submit',fo(f,s?{form_submit_text:s.textContent.trim()}:{}))});
nav()};
var geo=()=>{wt=1;var t=setTimeout(()=>{C=C||'';run()},2000);
w.fetch('/cdn-cgi/trace').then(r=>r.text()).then(x=>{go||(C=(x.match(/(?:^|\n)loc=([A-Z]{2})\b/)||[0,''])[1])}).catch(()=>{C=C||''}).then(()=>{clearTimeout(t);run()})};
var st=()=>{q.map(a=>a&&a[0]=='consent'&&cmd(a));R&&!Object.keys(U).length?geo():run()};
var hd=()=>{go&&(tk(),A&&hit('user_engagement',{}))};
on(d,'visibilitychange',()=>d.visibilityState=='hidden'?hd():tk());
on(w,'focus',tk);on(w,'blur',tk);
on(w,'pagehide',()=>{O=1;if(!go){wt&&(C=C||'');run()}hd()});
on(w,'pageshow',e=>{O=0;e.persisted&&go&&pv('back_forward_cache')});
try{n.userAgentData.getHighEntropyValues(['fullVersionList','model','platformVersion']).then(h=>{Y='uafvl='+J((h.fullVersionList||[]).map(b=>J(b.brand)+';'+b.version).join('|'))+'&uamb='+(h.mobile?1:0)+'&uam='+J(h.model||'')+'&uap='+J(h.platform||'')+'&uapv='+J(h.platformVersion||'')})}catch(x){}
var id=()=>w.requestIdleCallback?w.requestIdleCallback(st,{timeout:2e3}):setTimeout(st,1);
d.readyState=='complete'?id():on(w,'load',id)})(window);