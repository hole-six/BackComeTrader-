// pretty print html file: node T2-pp.cjs file [start-marker] [maxlines]
const fs=require('fs');const [f,mark='',max='300']=process.argv.slice(2);
let s=fs.readFileSync(f,'utf8');if(mark){const i=s.indexOf(mark);s=s.slice(i)}
s=s.replace(/<!-- -->/g,'').replace(/>([^<]{110,})</g,(m,t)=>'>'+t.slice(0,100)+'…<');
let d=0;const out=[];
for(const tok of s.split(/(?=<)/)){ if(!tok.trim())continue; const close=/^<\//.test(tok); const self=/^<(img|input|br|hr|meta|source|path|rect|circle)\b/.test(tok)||/\/>$/.test(tok.split('>')[0]+'>');
 if(close)d--; out.push('  '.repeat(Math.max(0,d))+tok.trim()); if(!close&&!self&&/^<[a-z]/.test(tok))d++; if(out.length>=+max)break;}
console.log(out.join('\n'));
