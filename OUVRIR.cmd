@echo off
title Arpent Rust Editor
cd /d "%~dp0"
node coeur/serveur.ts %*
if errorlevel 1 pause
