@echo off
rem Double-cliquez : met les donnees a jour (autre fenetre) puis ouvre l'application.
start "Mise a jour des ventes" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\update.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\serve.ps1" -Open
