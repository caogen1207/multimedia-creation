(async()=>{
 const base='file:///C:/Users/Administrator/.dsh/profiles/desktop/node_modules/';
 console.log('—— 对照组：官方 dsh-qwen-studio（单文件原版）——');
 try{ const m=await import(base+'dsh-qwen-studio/lib/index.js'); console.log('原版加载 OK，导出:', Object.keys(m).join(',')); } catch(e){ console.log('原版也失败: '+String(e.message).split('\n')[0]+' | code='+(e.code||'')); }
 console.log('—— 实验组：dsh-qwen-studio-custom（拆分后新版）——');
 try{ const m2=await import(base+'dsh-qwen-studio-custom/lib/index.js'); console.log('新版加载 OK，导出:', Object.keys(m2).join(',')); } catch(e){ console.log('新版失败: '+String(e.message).split('\n').slice(0,6).join(' / ')+' | code='+(e.code||'')); }
 process.exit(0);
})();
