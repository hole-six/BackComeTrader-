// node T5b-cssgrep.cjs file.css regex  -> prints matching rules (with @media wrappers)
const fs=require('fs');const css=fs.readFileSync(process.argv[2],'utf8');const re=new RegExp(process.argv[3]);
function parse(s){const out=[];let i=0;
  function block(){const items=[];while(i<s.length){while(/\s/.test(s[i]))i++;if(s[i]==='}'){i++;return items}
    let j=i,depth=0;while(i<s.length&&s[i]!=='{'&&s[i]!==';'&&s[i]!=='}')i++;
    const pre=s.slice(j,i).trim();if(s[i]===';'){i++;items.push({at:pre});continue}if(s[i]==='}'){if(pre)items.push({decl:pre});continue}
    i++;// after {
    if(pre.startsWith('@')){items.push({sel:pre,kids:block()})}else{ // rule; may contain nested blocks
      let k=i,d=1;while(i<s.length&&d>0){if(s[i]==='{')d++;else if(s[i]==='}')d--;i++}items.push({sel:pre,body:s.slice(k,i-1)})}}
    return items}
  return block()}
function walk(items,wrap){for(const it of items){if(it.kids){walk(it.kids,[...wrap,it.sel])}else if(it.sel&&re.test(it.sel)){console.log((wrap.length?wrap.join(' / ')+' :: ':'')+it.sel+' {'+it.body+'}')}}}
walk(parse(css),[]);
