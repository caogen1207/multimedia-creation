const fs=require('fs');
const dir='workspace/_split_work/build6';
const modFiles=fs.readdirSync(dir+'/modules').filter(f=>f.endsWith('.js'));
const files=['index.js', ...modFiles.map(f=>'modules/'+f)];
const exportsOf=new Map();
for(const f of files){const t=fs.readFileSync(dir+'/'+f,'utf8');const m=t.match(/^export \{([^}]*)\};$/m);exportsOf.set(f,new Set(m?m[1].split(',').map(s=>s.trim()):[]));}
let bad=0;
for(const f of files){const t=fs.readFileSync(dir+'/'+f,'utf8');for(const im of t.matchAll(/import \{([^}]+)\} from "\.\/([^"]+)"/g)){for(const name of im[1].split(',')){const n=name.trim().split(/\s+as\s+/)[0];if(!exportsOf.get('modules/'+im[2])?.has(n)){bad++;console.log('缺失: '+f+' 从 '+im[2]+' 导入 '+n);}}}}
console.log(bad? 'import 对账 '+bad+' 处缺失' : 'import 对账: 全部命中 ✓');
for(const f of modFiles){ try { const m=await import('../build6/modules/'+f); console.log('冒烟 ✓ '+f+' 导出'+Object.keys(m).length+'个'); } catch(e){ const kind=/Cannot find package|MODULE_NOT_FOUND/.test(e.message)?'(缺依赖包,预期内)':'!! ' ; console.log('冒烟 '+kind+' '+f+': '+e.message.slice(0,80)); } }
