const fs=require('fs');
const dir='workspace/_split_work/build6';
const files=['index.js', ...fs.readdirSync(dir+'/modules').filter(f=>f.endsWith('.js')).map(f=>'modules/'+f)];
const exportsOf=new Map();
for(const f of files){const t=fs.readFileSync(dir+'/'+f,'utf8');const m=t.match(/^export \{([^}]*)\};$/m);exportsOf.set(f,new Set(m?m[1].split(',').map(s=>s.trim()):[]));}
let bad=0;
for(const f of files){const t=fs.readFileSync(dir+'/'+f,'utf8');for(const im of t.matchAll(/import \{([^}]+)\} from "\.\/([^"]+)"/g)){const target=im[2].endsWith('.js')&&exportsOf.has('modules/'+im[2])?'modules/'+im[2]:im[2];for(const name of im[1].split(',')){const n=name.trim().split(/\s+as\s+/)[0];if(!exportsOf.get(target)?.has(n)){bad++;console.log('缺失: '+f+' 从 '+im[2]+' 导入 '+n);}}}}
console.log(bad? 'import 对账发现 '+bad+' 处缺失' : 'import 对账: 全部命中 ✓');
import('./'+dir+'/modules/vendor-deps.js').then(m=>console.log('vendor 独立加载 OK，导出 '+Object.keys(m).length+' 个名字')).catch(e=>console.log('vendor 加载失败: '+e.message));
import('./'+dir+'/modules/resolved-config.js').then(m=>console.log('resolved-config 独立加载 OK，导出 '+Object.keys(m).join(','))).catch(e=>console.log('resolved-config 加载失败: '+e.message));
