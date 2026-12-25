@echo off
title Deck da Live
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deck\deck.ps1" -Desfaz
