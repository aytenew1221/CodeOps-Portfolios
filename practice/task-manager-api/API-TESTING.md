# Quick API testing (PowerShell)

Start the API, then use a second PowerShell window. Set the base URL:

```powershell
$base = 'http://localhost:3000/api'
```

## 1. Register and login a regular user

```powershell
$register = @{
  name = 'Test User'
  email = 'test.user@example.com'
  password = 'StrongPassword123!'
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$base/auth/register" -ContentType 'application/json' -Body $register

$login = @{
  email = 'test.user@example.com'
  password = 'StrongPassword123!'
} | ConvertTo-Json
$auth = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType 'application/json' -Body $login
$token = $auth.access_token
$headers = @{ Authorization = "Bearer $token" }
```

## 2. Create and list tasks

```powershell
$taskBody = @{ title = 'Test task'; description = 'Created from PowerShell' } | ConvertTo-Json
$task = Invoke-RestMethod -Method Post -Uri "$base/tasks" -Headers $headers -ContentType 'application/json' -Body $taskBody
Invoke-RestMethod -Method Get -Uri "$base/tasks/mine" -Headers $headers
Invoke-RestMethod -Method Get -Uri "$base/tasks/$($task.id)" -Headers $headers
```

## 3. Update and delete

```powershell
$update = @{ title = 'Updated task title' } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri "$base/tasks/$($task.id)" -Headers $headers -ContentType 'application/json' -Body $update
Invoke-RestMethod -Method Delete -Uri "$base/tasks/$($task.id)" -Headers $headers
```

## 4. Staff-only endpoint

Set `STAFF_SEED_EMAIL` and `STAFF_SEED_PASSWORD` in `.env`, restart the API, then log in with those credentials and call `GET /api/tasks/all`. A regular user should receive `403 Forbidden`.

## 5. Upload

```powershell
$filePath = 'C:\path\to\sample.pdf'
$form = @{ file = Get-Item $filePath }
Invoke-RestMethod -Method Post -Uri "$base/uploads" -Headers $headers -Form $form
```

Expected behavior: files larger than 5 MB or types other than JPEG, PNG and PDF are rejected. Uploads are saved under the API's `uploads` folder.
