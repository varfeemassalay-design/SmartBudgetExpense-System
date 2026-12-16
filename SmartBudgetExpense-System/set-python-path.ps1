$add = 'C:\Users\Lovetta\AppData\Local\Programs\Python\Python314;C:\Users\Lovetta\AppData\Local\Programs\Python\Python314\Scripts'
$p = [Environment]::GetEnvironmentVariable('Path', 'User')
if ([string]::IsNullOrEmpty($p)) {
    $new = $add
} elseif ($p -notlike '*Python314*') {
    $new = "$p;$add"
} else {
    $new = $p
}
[Environment]::SetEnvironmentVariable('Path', $new, 'User')
Write-Host 'PATH updated for user.'
$cmd = 'python --version'
Write-Host 'Verifying python command from new process:'
cmd /c "%cmd%"
