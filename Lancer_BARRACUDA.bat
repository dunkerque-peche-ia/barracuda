@echo off
title BAR'RACUDA - Bar-PMU Bouchain
cd /d "%~dp0"
echo Demarrage de l'application BAR'RACUDA...
start "" http://localhost:3456
node server.js
pause
