// split turbopack chunk into modules; light pretty-print
const fs=require('fs'),path=require('path');
const [file,outdir]=process.argv.slice(2);
const s=fs.readFileSync(file,'utf8');
const re=/[,\[](\d{3,6}),(?:\(?e(?:,t)?\)?|e)=>\{/g;
let m,idx=[];while((m=re.exec(s)))idx.push([m.index+1,m[1]]);
const base=path.basename(file,'.js');
idx.forEach(([i,id],k)=>{const end=k+1<idx.length?idx[k+1][0]:s.length;let code=s.slice(i,end);
 code=code.replace(/;(?=[a-zA-Z_$])/g,';\n').replace(/\},\(0,t\.jsx/g,'},\n(0,t.jsx');
 fs.writeFileSync(path.join(outdir,`${base}-${id}.js`),code);
 const ex=(code.match(/e\.s\(\[([^\]]{0,200})/)||[])[1]||'';
 console.log(id,code.length,ex.slice(0,120));});
