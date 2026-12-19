# 图像网关 + 音乐服务：没在听就拉起（登录时由计划任务调用）
$ErrorActionPreference='Continue'
$py='D:\AI\ComfyUI-aki-v3\python\python.exe'
if(-not (Get-NetTCPConnection -LocalPort 19488 -State Listen -ErrorAction SilentlyContinue)){
  Start-Process -FilePath $py -ArgumentList 'qwen_gateway.py' -WorkingDirectory 'D:\AI\ComfyUI-aki-v3' -WindowStyle Hidden -RedirectStandardOutput 'D:\AI\ComfyUI-aki-v3\gw.out.log' -RedirectStandardError 'D:\AI\ComfyUI-aki-v3\gw.err.log'
}
if(-not (Get-NetTCPConnection -LocalPort 19491 -State Listen -ErrorAction SilentlyContinue)){
  Start-Process -FilePath $py -ArgumentList 'D:\AI\deepseek\plugins\dsh-qwen-studio-custom\video\yue2_service.py' -WorkingDirectory 'D:\AI\deepseek\plugins\dsh-qwen-studio-custom' -WindowStyle Hidden -RedirectStandardOutput 'D:\AI\deepseek\plugins\dsh-qwen-studio-custom\video\yue2_service.out.log' -RedirectStandardError 'D:\AI\deepseek\plugins\dsh-qwen-studio-custom\video\yue2_service.err.log'
}
