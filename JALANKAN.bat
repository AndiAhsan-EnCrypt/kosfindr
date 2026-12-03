@echo off
cd /d "%~dp0"
echo Menjalankan KosFindr...
echo Pastikan XAMPP MySQL sudah aktif (port 3306).
echo.
"C:\Program Files\nodejs\node.exe" server.js
pause
