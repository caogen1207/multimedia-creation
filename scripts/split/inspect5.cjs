const fs=require('fs');
const L=fs.readFileSync('lib/index.js','utf8').split('\n');
const bounds=[];L.forEach((l,i)=>{const m=l.match(/^\/\/#region (.*)/);if(m)bounds.push({line:i,name:m[1].trim()});});bounds.push({line:L.length,name:'EOF'});
const regions=[];for(let i=0;i<bounds.length-1;i++)regions.push({name:bounds[i].name,s:bounds[i].line,e:bounds[i+1].line-1});
const vendor=regions.filter(r=>r.name.startsWith('node_modules/'));
const vendDecls=new Set();for(const r of vendor)for(const t of r.text){const m=t.match(/^(?:var|const|let|function|class)\s+([A-Za-z_$][\w$]*)/);if(m)vendDecls.add(m[1]);}
const coreText=regions.filter(r=>!r.name.startsWith('node_modules/')).map(r=>r.text.join('\n')).join('\n');
const used=[...vendDecls].filter(n=>{if(/\b(?:var|const|let|function)\s+${n}\b/.test(coreText.replace(new RegExp('^.*'+n+'[^\\w$]','m'),''))){};const re=new RegExp('(?<![.\\w$])'+n+'\\s*\\(','m');return re.test(coreText);});
console.log('vendor 顶层声明 '+vendDecls.size+' 个；核心以调用形式用到: '+used.join(', '));
// 顶层执行语句扫描（入口 region）：col-0 且不是声明/注释/大括号/import/export
const last=regions[regions.length-1];
let risky=0;for(const t of last.text){if(/^\s*$/.test(t))continue;if(/^(\/\/|\/\*|\}|\{|import |export |const |let |var |function |class |@|async function )/.test(t))continue;risky++;if(risky<=10)console.log('  顶层执行? '+t.slice(0,90));}
console.log('入口 region 疑似顶层执行行数: '+risky);
