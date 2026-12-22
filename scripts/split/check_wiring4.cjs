const fs=require('fs');
const dir='workspace/_split_work/build6';
const modFiles=fs.readdirSync(dir+'/modules').filter(f=>f.endsWith('.js'));
const exportsOf=new Map();
for(const f of modFiles){const t=fs.readFileSync(dir+'/modules/'+f,'utf8');const m=t.match(/^export \{([^}]*)\};$/m);exportsOf.set(f,new Set(m?m[1].split(',').map(s=>s.trim()):[])); console.log('exports '+f+': '+(m?exportsOf.get(f).size:'无export')+' 个');}
let bad=0;
for(const im of fs.readFileSync(dir+'/index.js','utf8').matchAll(/import \{([^}]+)\} from "\.\/modules\/([^"]+)"/g)){for(const name of im[1].split(',')){const n=name.trim().split(/\s+as\s+/)[0];if(!exportsOf.get(im[2])?.has(n)){bad++;console.log('缺失: index 从 '+im[2]+' 导入 '+n);}}}
console.log(bad? 'index import 对账 '+bad+' 处缺失' : 'index import 对账: 全部命中 ✓');
for(const f of modFiles){const t=fs.readFileSync(dir+'/modules/'+f,'utf8');for(const im of t.matchAll(/import \{([^}]+)\} from "\.\/([^"]+)"/g)){for(const name of im[1].split(',')){const n=name.trim().split(/\s+as\s+/)[0];if(!exportsOf.get(im[2])?.has(n)){bad++;console.log('缺失: '+f+' 从 '+im[2]+' 导入 '+n);}}}}
console.log(bad? '总计 '+bad+' 处缺失' : '模块间 import 对账: 全部命中 ✓');
(async()=>{ for(const f of modFiles){ try { const m=await import('./build6/modules/'+f); console.log('冒烟 ✓ '+f+' 导出 '+Object.keys(m).length+' 个'); } catch(e){ const kind=/Cannot find (package|module)/.test(e.message)?'缺外部依赖包(本机无 node_modules,预期内)':'!! 真错误'; console.log('冒烟 '+kind+' '+f+': '+String(e.message).slice(0,100)); } } })();
