@echo off
title Deck da Live
chcp 65001 >nul
if not exist "%~dp0deck\deck.ps1" (
  echo.
  echo  Extraia o ZIP inteiro antes: botao direito no ZIP, "Extrair Tudo".
  echo  Depois abra este arquivo de dentro da pasta extraida.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deck\deck.ps1" %*
