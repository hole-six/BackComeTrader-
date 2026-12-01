// pretty print html: node T5b-pretty.cjs in out
const fs=require('fs');let s=fs.readFileSync(process.argv[2],'utf8');
s=s.replace(/<!-- -->/g,'').replace(/<script[\s\S]*?<\/script>/g,'').replace(/<svg[\s\S]*?<\/svg>/g,'<svg/>');
let out='',d=0;const toks=s.split(/(<[^>]+>)/);const voids=/^<(img|br|hr|input|meta|link|source|svg\/)/;
for(const t of toks){if(!t.trim())continue;if(t.startsWith('</')){d=Math.max(0,d-1);out+='  '.repeat(d)+t+'\n'}else if(t.startsWith('<')){out+='  '.repeat(d)+t+'\n';if(!voids.test(t)&&!t.endsWith('/>'))d++}else out+='  '.repeat(d)+t.trim()+'\n'}
fs.writeFileSync(process.argv[3],out);
