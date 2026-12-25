@echo off
title Atualizar a live no OBS
chcp 65001 >nul
if not exist "%~dp0obs\comum.ps1" (
  echo.
  echo  Extraia o ZIP inteiro antes: botao direito no ZIP, "Extrair Tudo".
  echo  Depois abra este arquivo de dentro da pasta extraida.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0obs\instalar-chat.ps1" -Junto
if errorlevel 1 exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0obs\instalar-musica.ps1"
