@echo off
rem Ouvre la visualisation en plein ecran verrouille (mode kiosque de Microsoft Edge).
rem Pour quitter : Alt+F4.
set "PAGE=%~dp0index.html"
set "PAGE=%PAGE:\=/%"
start "" msedge --kiosk "file:///%PAGE%" --edge-kiosk-type=fullscreen --no-first-run --user-data-dir="%TEMP%\iut-meaux-kiosque"
