@echo off
title Pacote de live no OBS
chcp 65001 >nul
if not exist "%~dp0obs\instalar.ps1" (
  echo.
  echo  Extraia o ZIP inteiro antes: botao direito no ZIP, "Extrair Tudo".
  echo  Depois abra este arquivo de dentro da pasta extraida.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0obs\instalar.ps1"
