$ErrorActionPreference = "Stop"

$baseUrl = "http://127.0.0.1:3001/api"
$randomId = [Guid]::NewGuid().ToString("N").Substring(0, 12)
$email = "day61-$randomId@example.com"
$password = "Day61-Strong-Pass-2026"
$script:passed = 0
$script:failed = 0

function Invoke-Api {
    param(
        [string]$Method,
        [string]$Path,
        [object]$Body = $null,
        [string]$Token = $null
    )

    $headers = @{}
    if ($Token) { $headers["Authorization"] = "Bearer $Token" }

    $params = @{
        Uri = "$baseUrl$Path"
        Method = $Method
        UseBasicParsing = $true
        Headers = $headers
    }
    if ($null -ne $Body) {
        $params["ContentType"] = "application/json"
        $params["Body"] = ($Body | ConvertTo-Json -Depth 8 -Compress)
    }

    try {
        $response = Invoke-WebRequest @params
        return [pscustomobject]@{
            Status = [int]$response.StatusCode
            Data = ($response.Content | ConvertFrom-Json)
        }
    }
    catch {
        $status = 0
        $content = ""
        if ($_.Exception.Response) {
            $status = [int]$_.Exception.Response.StatusCode
            try {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $content = $reader.ReadToEnd()
                $reader.Dispose()
            } catch {}
        }
        $data = $null
        if ($content) {
            try { $data = $content | ConvertFrom-Json } catch {}
        }
        return [pscustomobject]@{ Status = $status; Data = $data }
    }
}

function Check {
    param([string]$Name, [int]$Actual, [int]$Expected)
    if ($Actual -eq $Expected) {
        $script:passed++
        Write-Host "[PASS] $Name ($Actual)" -ForegroundColor Green
    } else {
        $script:failed++
        Write-Host "[FAIL] $Name (expected $Expected, received $Actual)" -ForegroundColor Red
    }
}

Write-Host "Testing API: $baseUrl"
Write-Host "Temporary test account: $email"
Write-Host "Tokens will not be printed."

# 1. Register a valid student account
$register = Invoke-Api "POST" "/auth/register" @{
    name = "Day 61 Test User"
    email = $email
    password = $password
}
Check "Valid registration" $register.Status 201
if ($register.Status -ne 201 -or !$register.Data.user) {
    throw "Registration failed; stopping because the remaining checks need this account."
}
if ($register.Data.user.PSObject.Properties.Name -contains "passwordHash" -or
    $register.Data.user.PSObject.Properties.Name -contains "refreshHash") {
    $script:failed++
    Write-Host "[FAIL] Registration response leaked a private hash" -ForegroundColor Red
} else {
    $script:passed++
    Write-Host "[PASS] Registration response contains no passwordHash or refreshHash" -ForegroundColor Green
}

# 2. Duplicate registration
$duplicate = Invoke-Api "POST" "/auth/register" @{
    name = "Day 61 Test User"
    email = $email
    password = $password
}
Check "Duplicate email rejected" $duplicate.Status 409

# 3. Invalid email
$invalidEmail = Invoke-Api "POST" "/auth/register" @{
    name = "Day 61 Test User"
    email = "not-an-email"
    password = $password
}
Check "Invalid email rejected" $invalidEmail.Status 400

# 4. Password shorter than 8 characters
$shortPassword = Invoke-Api "POST" "/auth/register" @{
    name = "Day 61 Test User"
    email = "short-$randomId@example.com"
    password = "short"
}
Check "Short password rejected" $shortPassword.Status 400

# 5. Client-supplied roles
$rolesAttempt = Invoke-Api "POST" "/auth/register" @{
    name = "Privilege Escalation Attempt"
    email = "roles-$randomId@example.com"
    password = $password
    roles = @("ADMIN")
}
Check "Client-supplied roles rejected" $rolesAttempt.Status 400

# 6. Successful login
$login = Invoke-Api "POST" "/auth/login" @{ email = $email; password = $password }
Check "Login with correct credentials" $login.Status 201
if ($login.Status -ne 201 -or !$login.Data.accessToken -or !$login.Data.refreshToken) {
    throw "Login did not return both tokens; stopping the remaining checks."
}
$accessToken = [string]$login.Data.accessToken
$refreshToken = [string]$login.Data.refreshToken

# 7. Wrong password
$wrongPassword = Invoke-Api "POST" "/auth/login" @{
    email = $email
    password = "Wrong-Password-2026"
}
Check "Wrong password rejected" $wrongPassword.Status 401

# 8. Unknown email
$unknownEmail = Invoke-Api "POST" "/auth/login" @{
    email = "unknown-$randomId@example.com"
    password = $password
}
Check "Unknown email rejected" $unknownEmail.Status 401
if ($wrongPassword.Data.message -eq $unknownEmail.Data.message) {
    $script:passed++
    Write-Host "[PASS] Unknown email and wrong password use the same message" -ForegroundColor Green
} else {
    $script:failed++
    Write-Host "[FAIL] Login error messages differ" -ForegroundColor Red
}

# 9. /me without token
$noToken = Invoke-Api "GET" "/auth/me"
Check "Protected /me rejects missing token" $noToken.Status 401

# 10. /me with valid access token
$withToken = Invoke-Api "GET" "/auth/me" $null $accessToken
Check "Protected /me accepts valid access token" $withToken.Status 200

# 11. Tampered access token
$tampered = $accessToken.Substring(0, $accessToken.Length - 1)
$last = $accessToken.Substring($accessToken.Length - 1)
$tampered += $(if ($last -eq "A") { "B" } else { "A" })
$tamperedResult = Invoke-Api "GET" "/auth/me" $null $tampered
Check "Tampered access token rejected" $tamperedResult.Status 401

# 12. Refresh current token
$refresh = Invoke-Api "POST" "/auth/refresh" @{ refreshToken = $refreshToken }
Check "Refresh current token" $refresh.Status 201
if ($refresh.Status -ne 201 -or !$refresh.Data.refreshToken) {
    throw "Refresh failed; stopping token rotation checks."
}
$newRefreshToken = [string]$refresh.Data.refreshToken
$newAccessToken = [string]$refresh.Data.accessToken

# 13. Reuse old refresh token
$reuseOld = Invoke-Api "POST" "/auth/refresh" @{ refreshToken = $refreshToken }
Check "Old refresh token reuse rejected" $reuseOld.Status 401

# 14. Logout with access token
$logout = Invoke-Api "POST" "/auth/logout" @{} $newAccessToken
Check "Logout with access token" $logout.Status 201

# 15. Refresh after logout
$refreshAfterLogout = Invoke-Api "POST" "/auth/refresh" @{ refreshToken = $newRefreshToken }
Check "Refresh after logout rejected" $refreshAfterLogout.Status 401

# 16. Logout without access token
$logoutNoToken = Invoke-Api "POST" "/auth/logout" @{}
Check "Logout without access token rejected" $logoutNoToken.Status 401

Write-Host ""
Write-Host "Day 61 API test summary: $passed passed, $failed failed."
if ($failed -gt 0) { exit 1 }
