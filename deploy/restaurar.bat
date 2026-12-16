@echo off
setlocal
cd /d "%~dp0"

if not exist "logs" mkdir "logs"
set "CODIGO=0"

echo ============================================================
echo RESTAURAR UN RESPALDO
echo ============================================================
echo.
echo Esta operacion REEMPLAZA los datos actuales por el respaldo
echo que se preparo desde la aplicacion. Se pierden los cambios
echo hechos despues de ese respaldo.
echo.
echo La aplicacion se detendra y volvera a iniciar al finalizar.
echo Antes de continuar, cierre la ventana de la aplicacion.
echo.
set /p CONFIRMA=Escriba RESTAURAR y presione Enter para continuar: 
if /i not "%CONFIRMA%"=="RESTAURAR" (
  echo Operacion cancelada.
  goto :fin
)

echo Deteniendo el servidor...
call "%~dp0stop.bat"

echo Esperando a que el servidor termine...
powershell -NoProfile -Command "$target=(Resolve-Path 'runtime\node.exe').Path; for($i=0;$i -lt 60;$i++){ $p=Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $target }; if(-not $p){ exit 0 }; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
  echo ERROR: el servidor no se detuvo. Ejecute stop.bat y vuelva a intentar.
  set "CODIGO=1"
  goto :reiniciar
)

echo Aplicando la restauracion...
set "DATABASE_PATH=%CD%\data\sistema.db"
"runtime\node.exe" "restore.js"
set "CODIGO=%ERRORLEVEL%"

if not "%CODIGO%"=="0" (
  echo.
  echo La restauracion no se completo correctamente.
  echo Revise logs\restauracion.log. Si el proceso pudo revertir,
  echo la base anterior sigue funcionando.
) else (
  echo Restauracion completada correctamente.
)

:reiniciar
echo Iniciando la aplicacion...
start "" "%SystemRoot%\System32\wscript.exe" "%~dp0init.vbs"

:fin
echo.
pause
exit /b %CODIGO%
