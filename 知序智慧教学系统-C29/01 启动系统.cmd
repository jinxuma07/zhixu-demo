@echo off
setlocal
chcp 65001 >nul
set "PYTHONUTF8=1"
set "PYTHONUNBUFFERED=1"
set "ZHIXU_PY=%~dp0runtime\python.exe"
if not exist "%ZHIXU_PY%" goto missing_runtime
for /d %%D in ("%~dp0*") do if exist "%%~fD\launch.py" (
  "%ZHIXU_PY%" -X utf8 -u "%%~fD\launch.py" %*
  if errorlevel 1 goto failed
  exit /b 0
)
echo [缺少系统源码] 找不到 launch.py。请将 ZIP 全部解压，再运行解压目录内的启动文件。
goto stop
:missing_runtime
echo [缺少运行时] 找不到 runtime\python.exe。请先下载分享 ZIP 并右键选择“全部解压缩”。
echo 请打开解压出来的文件夹，再双击“01 启动系统.cmd”，不要直接在 ZIP 或微信预览中运行。
goto stop
:failed
echo [启动失败] 请查看上方的报错，或打开解压目录中的“00 先看这里.txt”。
:stop
pause
exit /b 1
