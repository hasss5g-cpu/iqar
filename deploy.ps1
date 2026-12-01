# نشر عقار على GitHub Pages — يتطلب git و gh
[CmdletBinding()]
param(
  [string]$Repo = 'iqar',
  [switch]$Private,
  [switch]$SkipTests
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

Write-Host '— عقار: نشر الموقع على GitHub Pages —' -ForegroundColor Green

gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
  throw 'GitHub CLI غير مسجل الدخول. نفّذ: gh auth login'
}

$owner = (gh api user --jq '.login').Trim()
if (-not $owner) { throw 'تعذر قراءة اسم المستخدم من GitHub.' }
Write-Host "الحساب: $owner"

if (-not $SkipTests) {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if ($node) {
    Write-Host '— تشغيل الاختبارات —'
    & node tests/core.test.mjs
    if ($LASTEXITCODE -ne 0) { throw 'فشلت الاختبارات — تم إيقاف النشر.' }
  } else {
    Write-Host 'تخطي الاختبارات: Node.js غير مثبت.' -ForegroundColor Yellow
  }
}

if (-not (Test-Path '.git')) { git init -b main *> $null }
git config user.name $owner
git config user.email "$owner@users.noreply.github.com"
git add -A

git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  $stamp = [DateTime]::Now.ToString('yyyy-MM-dd HH:mm', [System.Globalization.CultureInfo]::InvariantCulture)
  $msg = "عقار: إدارة العقارات وتحصيل الإيجارات $stamp"
  git commit -m $msg *> $null
  Write-Host 'تم إنشاء Commit جديد.'
} else {
  Write-Host 'لا توجد تغييرات جديدة للرفع.'
}

gh repo view "$owner/$Repo" --json name *> $null
$repoExists = $LASTEXITCODE -eq 0
$visibilityFlag = if ($Private) { '--private' } else { '--public' }

if (-not $repoExists) {
  Write-Host "إنشاء مستودع جديد: $owner/$Repo" -ForegroundColor Cyan
  gh repo create "$owner/$Repo" $visibilityFlag --source . --remote origin --push --description 'عقار — إدارة العقارات وتحصيل الإيجارات (موقع ثابت على GitHub Pages)'
} else {
  if (-not (git remote get-url origin 2>$null)) {
    git remote add origin "https://github.com/$owner/$Repo.git"
  } else {
    git remote set-url origin "https://github.com/$owner/$Repo.git"
  }
  git push -u origin main
}
if ($LASTEXITCODE -ne 0) { throw 'تعذر رفع الملفات إلى GitHub.' }

# تفعيل GitHub Pages من جذر الفرع main
$pagesBody = '{"source":{"branch":"main","path":"/"}}'
gh api "repos/$owner/$Repo/pages" *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'تفعيل GitHub Pages…'
  $pagesBody | gh api -X POST "repos/$owner/$Repo/pages" --input - *> $null
} else {
  $pagesBody | gh api -X PUT "repos/$owner/$Repo/pages" --input - *> $null
}
'{}' | gh api -X POST "repos/$owner/$Repo/pages/builds" --input - *> $null

$url = if ($Repo -eq "$owner.github.io") { "https://$owner.github.io/" } else { "https://$owner.github.io/$Repo/" }
Write-Host 'بانتظار اكتمال النشر…'
Start-Sleep -Seconds 8
$built = $false
$retries = 0
for ($i = 0; $i -lt 60; $i++) {
  $status = (gh api "repos/$owner/$Repo/pages" --jq '.status' 2>$null)
  if ($status -eq 'built') { $built = $true; break }
  if ($status -eq 'errored') {
    if ($retries -ge 2) { break }
    $retries++
    Write-Host '  إعادة محاولة البناء بعد فشل مؤقت…' -ForegroundColor Yellow
    Start-Sleep -Seconds 12
    '{}' | gh api -X POST "repos/$owner/$Repo/pages/builds" --input - *> $null
  } else {
    Write-Host "  الحالة: $status"
  }
  Start-Sleep -Seconds 5
}

Write-Host ''
if ($built) {
  Write-Host '✓ تم النشر' -ForegroundColor Green
} else {
  Write-Host '⚠ لم يكتمل البناء بعد. راجع Settings → Pages في المستودع.' -ForegroundColor Yellow
}
Write-Host "رابط الإدارة: $url#/admin"
Write-Host 'الرقم السري: 545454 (غيّره من الإعدادات)'
Write-Host "صفحة الروابط: $url#/admin/links"
Write-Host ''
Write-Host 'إن ظهرت 404، انتظر دقيقة ثم حدّث الصفحة، أو راجع Settings → Pages.'
