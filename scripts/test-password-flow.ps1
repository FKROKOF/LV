# 密码找回 & 修改全流程测试
$ErrorActionPreference = "Stop"
$BASE = "http://localhost:3000"
$TEST_PHONE = "13900139999"
$TEST_EMAIL = "flow@test.com"
$INITIAL_PWD = "initial123"
$RESET_PWD = "reset456"
$FINAL_PWD = "final789"

function Test-API {
    param(
        [string]$Name,
        [string]$Method = "POST",
        [string]$Path,
        [object]$Body = $null,
        [int]$ExpectedStatus = 200,
        [hashtable]$Headers = @{}
    )
    Write-Host "`n>>> $Name" -ForegroundColor Cyan
    Write-Host "    $Method $Path" -ForegroundColor Gray
    try {
        $params = @{
            Uri         = "$BASE$Path"
            Method      = $Method
            ContentType = "application/json"
            UseBasicParsing = $true
        }
        if ($Body) { $params.Body = ($Body | ConvertTo-Json -Compress) }
        foreach ($k in $Headers.Keys) { $params.Headers[$k] = $Headers[$k] }

        $resp = Invoke-WebRequest @params
        $status = [int]$resp.StatusCode
        Write-Host "    Status: $status" -ForegroundColor $(if ($status -eq $ExpectedStatus) {"Green"} else {"Red"})
        $content = $resp.Content
        if ($content) { Write-Host "    Body: $($content.Substring(0, [Math]::Min(200, $content.Length)))" -ForegroundColor Gray }
        if ($status -ne $ExpectedStatus) {
            Write-Host "    ✗ Expected $ExpectedStatus but got $status" -ForegroundColor Red
        }
        return $resp
    } catch {
        $status = $_.Exception.Response.StatusCode.value__
        Write-Host "    Status: $status" -ForegroundColor Red
        $reader = [System.IO.StreamReader]::new($_.Exception.Response.GetResponseStream())
        $errBody = $reader.ReadToEnd()
        Write-Host "    Body: $($errBody.Substring(0, [Math]::Min(200, $errBody.Length)))" -ForegroundColor Red
        if ($status -ne $ExpectedStatus) {
            Write-Host "    ✗ Expected $ExpectedStatus but got $status" -ForegroundColor Red
        }
        return $null
    }
}

Write-Host "========== 1. 注册新账号（带安全问题）==========" -ForegroundColor Yellow
$body = @{
    account           = $TEST_PHONE
    password          = $INITIAL_PWD
    nickname          = "全流程测试"
    securityQuestion  = "你最喜欢的城市？"
    securityAnswer    = "北京"
}
Test-API -Name "注册-正常" -Path "/api/auth/register" -Body $body -ExpectedStatus 201

Write-Host "`n========== 2. 重复注册 → 应 409 ==========" -ForegroundColor Yellow
Test-API -Name "注册-重复" -Path "/api/auth/register" -Body $body -ExpectedStatus 409

Write-Host "`n========== 3. 注册-安全问题只给一个 → 应 400 ==========" -ForegroundColor Yellow
Test-API -Name "注册-只给问题不给答案" -Path "/api/auth/register" -Body @{
    account          = "13900139998"
    password         = "654321"
    securityQuestion = "问题"
} -ExpectedStatus 400

Write-Host "`n========== 4. 忘记密码 ==========" -ForegroundColor Yellow
$forgotResp = Test-API -Name "忘记密码-正常" -Path "/api/auth/forgot-password" -Body @{
    account = $TEST_PHONE
} -ExpectedStatus 200

$question = ""
if ($forgotResp) {
    try { $question = ($forgotResp.Content | ConvertFrom-Json).question } catch {}
    Write-Host "    拿到问题: $question" -ForegroundColor Green
}

Write-Host "`n========== 5. 忘记密码-不存在的账号 → 应 400 ==========" -ForegroundColor Yellow
Test-API -Name "忘记密码-不存在" -Path "/api/auth/forgot-password" -Body @{
    account = "13900000000"
} -ExpectedStatus 400

Write-Host "`n========== 6. 重置密码-错误答案 → 应 400 ==========" -ForegroundColor Yellow
Test-API -Name "重置密码-错误答案" -Path "/api/auth/reset-password" -Body @{
    account          = $TEST_PHONE
    securityAnswer   = "重庆"
    newPassword      = $RESET_PWD
} -ExpectedStatus 400

Write-Host "`n========== 7. 重置密码-正确答案 → 应 200 ==========" -ForegroundColor Yellow
Test-API -Name "重置密码-正确答案" -Path "/api/auth/reset-password" -Body @{
    account          = $TEST_PHONE
    securityAnswer   = "北京"
    newPassword      = $RESET_PWD
} -ExpectedStatus 200

Write-Host "`n========== 8. 重置密码-新密码太短 → 应 400 ==========" -ForegroundColor Yellow
Test-API -Name "重置密码-密码太短" -Path "/api/auth/reset-password" -Body @{
    account          = $TEST_PHONE
    securityAnswer   = "北京"
    newPassword      = "123"
} -ExpectedStatus 400

Write-Host "`n========== 9. 注册-不带安全问题（纯账号）==========" -ForegroundColor Yellow
Test-API -Name "注册-不带问题" -Path "/api/auth/register" -Body @{
    account  = $TEST_EMAIL
    password = "nopass123"
    nickname = "无安全问题账号"
} -ExpectedStatus 201

Write-Host "`n========== 10. 忘记密码-无安全问题账号 → 应 400 ==========" -ForegroundColor Yellow
Test-API -Name "忘记密码-无安全问题" -Path "/api/auth/forgot-password" -Body @{
    account = $TEST_EMAIL
} -ExpectedStatus 400

Write-Host "`n========== 11. change-password-未登录 → 应 401 ==========" -ForegroundColor Yellow
Test-API -Name "修改密码-未登录" -Path "/api/auth/change-password" -Body @{
    currentPassword = $RESET_PWD
    newPassword     = $FINAL_PWD
} -ExpectedStatus 401

Write-Host "`n========== DONE ==========" -ForegroundColor Green
