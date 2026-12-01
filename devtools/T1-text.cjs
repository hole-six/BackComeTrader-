const fs=require('fs');
for(const f of process.argv.slice(2)){
let s=fs.readFileSync(f,'utf8');
let b=s.split('<body')[1]||s;
b=b.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<style[\s\S]*?<\/style>/g,'').replace(/<svg[\s\S]*?<\/svg>/g,'');
let t=b.replace(/<[^>]+>/g,'\n').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ');
const lines=t.split('\n').map(l=>l.trim()).filter(Boolean);
fs.writeFileSync(f.replace('.html','.txt'),lines.join('\n'));
console.log(f,lines.length);
}
