const fs=require('fs');
const L=fs.readFileSync('lib/index.js','utf8').split('\n');
console.log('总行数 '+L.length);
// 顶层声明清单
const decls=[];
for(let i=0;i<L.length;i++){const m=L[i].match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/);const f=L[i].match(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/);const c=L[i].match(/^class\s+([A-Za-z_$][\w$]*)/);if(m||f||c)decls.push({i:i+1,name:(m||f||c)[1],kind:f?'fn':m?'var':'class'});}
console.log('顶层声明数 '+decls.length);
// 顶层 function 的行跨度（到下一个 col0 非缩进行）
const spans=[];
for(let k=0;k<decls.length;k++){const d=decls[k];if(d.kind!=='fn')continue;let end=d.i;for(let j=d.i;j<L.length;j++){const l=L[j];if(/^\}/.test(l)){end=j+1;break;}}spans.push({name:d.name,line:d.i,len:end-d.i+1});}
spans.sort((a,b)=>b.len-a.len);
console.log('最大的顶层函数:');spans.slice(0,18).forEach(s=>console.log('  '+String(s.len).padStart(5)+'行  L'+s.line+'  '+s.name));
// webServer 注册点
console.log('webServer.register 出现:');
for(let i=0;i<L.length;i++){if(L[i].includes('webServer.register')){let path='';for(let j=i;j<Math.min(i+4,L.length);j++){const pm=L[j].match(/path:\s*([^,]+)/);if(pm){path=pm[1].trim();break;}}console.log('  L'+(i+1)+'  '+path+'  ['+L[i].trim().slice(0,60)+']');}}
// for (const route of 循环
const fi=L.findIndex(l=>l.includes('for (const route of'));
if(fi>=0){console.log('route 循环 L'+(fi+1)+' 起的 6 行:');for(let j=fi;j<fi+8&&j<L.length;j++)console.log('  L'+(j+1)+': '+L[j].trim().slice(0,90));
  // 找循环结束: 数花括号
  let d=0,end=fi;for(let j=fi;j<L.length;j++){for(const ch of L[j]){if(ch==='{')d++;else if(ch==='}')d--;}if(d===0&&j>fi){end=j;break;}}
  console.log('循环结束于 L'+(end+1)+'（共 '+(end-fi+1)+' 行）');
  const names=[];for(let j=fi;j<=end;j++){const m=L[j].match(/^\s*"([^"]+)",?$/);if(m)names.push(m[1]);}
  console.log('路由名: '+names.join(', '));
}
