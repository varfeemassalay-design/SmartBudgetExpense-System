$url = 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe'
$out = Join-Path $env:TEMP 'python-3.12.10-amd64.exe'
Write-Host "Downloading Python installer to $out"
Invoke-WebRequest -Uri $url -OutFile $out
Write-Host "Running installer..."
Start-Process -FilePath $out -ArgumentList '/quiet','InstallAllUsers=0','PrependPath=1','Include_launcher=1' -Wait
Write-Host "Installer completed."
$pythonPath = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
if (Test-Path $pythonPath) {
    & $pythonPath --version
} else {
    Write-Host 'Python executable not found at expected install path.'
}
