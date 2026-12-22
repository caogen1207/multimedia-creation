const fs=require('fs');
const files=['C:/Users/Administrator/.dsh/skill-harbor/diag.jsonl'];
for(const f of files){ try{ const lines=fs.readFileSync(f,'utf8').split('\n').filter(Boolean); const out=[]; for(const l of lines){ if(!/qwen/i.test(l)) continue; let o; try{o=JSON.parse(l)}catch{ continue; } out.push({at:o.at,stage:o.stage,key:o.extra?.key,entries:(o.extra?.entries||[]).filter(e=>/qwen/i.test(e.key||'')).map(e=>e.key),err:o.error||o.extra?.error||null}); } console.log(f+' 含 qwen 记录 '+out.length+' 条，最后 8 条:'); for(const r of out.slice(-8)){ console.log('  '+r.at+' ['+r.stage+'] '+(r.key||'')+' '+(r.entries?r.entries.join(','):'')+(r.err?(' ERR:'+JSON.stringify(r.err).slice(0,200)):'')); } } catch(e){ console.log(f+' 读取失败 '+e.message); } }
// 全盘找 02:50 之后写的日志文件并 grep
const {execSync}=require('child_process');
