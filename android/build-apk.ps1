# Fırsat Radarı — APK derleme betiği (Gradle gerektirmez; Android SDK build-tools + JDK yeterli)
# Kullanım:  powershell -ExecutionPolicy Bypass -File android/build-apk.ps1
# Not: aapt2 Türkçe karakterli klasör yollarında hata verdiği için derleme ASCII bir geçici
# klasörde yapılır, APK proje köküne kopyalanır.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$androidDir = $PSScriptRoot
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { 'C:\Android\sdk' }
$buildTools = Join-Path $sdk 'build-tools\35.0.0'
$platformJar = Join-Path $sdk 'platforms\android-35\android.jar'
$aapt2 = Join-Path $buildTools 'aapt2.exe'
$zipalign = Join-Path $buildTools 'zipalign.exe'
$apksigner = Join-Path $buildTools 'apksigner.bat'
$d8 = Join-Path $buildTools 'd8.bat'

$stage = Join-Path $env:TEMP 'firsat-apk-build'
$outApk = Join-Path $root 'firsat-radar.apk'
$debugKeystore = Join-Path $stage 'debug.keystore'

Write-Host '[1/8] Gömülü mobil veri + ön yüz derleniyor (mobile-data + vite build)...'
Push-Location $root
try {
  & cmd.exe /c "node scripts\export-mobile-data.mjs > nul 2>&1"
  if ($LASTEXITCODE -ne 0) { throw 'mobil veri üretilemedi (server/data/state.json boş olabilir; önce npm run scan)' }
  if (-not (Test-Path (Join-Path $root 'public\data\state.json'))) { throw 'public/data/state.json yok' }
  & cmd.exe /c "npm run build > nul 2>&1"
  if ($LASTEXITCODE -ne 0) { throw 'vite build başarısız' }
  if (-not (Test-Path (Join-Path $root 'dist\data\state.json'))) { throw 'dist/data/state.json yok — gömülü veri pakete girmedi' }
} finally { Pop-Location }
if (-not (Test-Path (Join-Path $root 'dist\index.html'))) { throw 'dist/index.html bulunamadı' }

Write-Host '[2/8] Geçici derleme alanı hazırlanıyor...'
if (Test-Path $stage) {
  # debug.keystore'u koru
  Get-ChildItem $stage -Force | Where-Object { $_.Name -ne 'debug.keystore' } | Remove-Item -Recurse -Force
} else {
  New-Item -ItemType Directory -Force -Path $stage | Out-Null
}
Copy-Item -Recurse -Force (Join-Path $androidDir 'res') (Join-Path $stage 'res')
Copy-Item -Recurse -Force (Join-Path $androidDir 'src') (Join-Path $stage 'src')
Copy-Item -Force (Join-Path $androidDir 'AndroidManifest.xml') (Join-Path $stage 'AndroidManifest.xml')
$assetsDir = Join-Path $stage 'assets\www'
New-Item -ItemType Directory -Force -Path $assetsDir | Out-Null
Copy-Item -Recurse -Force (Join-Path $root 'dist\*') $assetsDir
New-Item -ItemType Directory -Force -Path (Join-Path $stage 'gen') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stage 'classes') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stage 'dex') | Out-Null

Write-Host '[3/8] Kaynaklar derleniyor (aapt2 compile)...'
$resZip = Join-Path $stage 'res.zip'
& $aapt2 compile --dir (Join-Path $stage 'res') -o $resZip
if ($LASTEXITCODE -ne 0) { throw 'aapt2 compile başarısız' }

Write-Host '[4/8] APK iskeleti bağlanıyor (aapt2 link)...'
$baseApk = Join-Path $stage 'base.apk'
& $aapt2 link -o $baseApk -I $platformJar --manifest (Join-Path $stage 'AndroidManifest.xml') `
  -A (Join-Path $stage 'assets') --java (Join-Path $stage 'gen') --min-sdk-version 24 --target-sdk-version 35 $resZip
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link başarısız' }

Write-Host '[5/8] Java derleniyor (javac)...'
$classes = Join-Path $stage 'classes'
$sources = @(Get-ChildItem -Recurse -Filter '*.java' (Join-Path $stage 'src') | ForEach-Object { $_.FullName }) + @(Get-ChildItem -Recurse -Filter 'R.java' (Join-Path $stage 'gen') | ForEach-Object { $_.FullName })
$srcList = ($sources | ForEach-Object { '"' + $_ + '"' }) -join ' '
& cmd.exe /c "javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath `"$platformJar`" -d `"$classes`" $srcList 2>&1" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'javac başarısız' }

Write-Host '[6/8] DEX üretiliyor (d8)...'
$classFiles = Get-ChildItem -Recurse -Filter '*.class' $classes | ForEach-Object { $_.FullName }
$dexDir = Join-Path $stage 'dex'
& $d8 --release --min-api 24 --lib $platformJar --output $dexDir @classFiles
if ($LASTEXITCODE -ne 0) { throw 'd8 başarısız' }

Write-Host '[7/8] İmzasız APK paketleniyor (yollar + STORED arsc) + zipalign...'
# ÖNEMLİ: resources.arsc STORED (sıkıştırılmamış) ve 4 bayt hizalı olmalı; aksi halde
# Android 11+ (targetSdk 30+) kurulumu INSTALL_FAILED_INVALID_APK ile reddeder.
# PowerShell 5.1'in ZipArchive'ı NoCompression'da bile DEFLATE yazabildiği için paketleme
# Node ile yapılır (android/pack-apk.mjs): aapt2 çıktısı ham kopyalanır, adlar düzeltilir,
# classes.dex eklenir.
$unsignedApk = Join-Path $stage 'unsigned.apk'
if (Test-Path $unsignedApk) { Remove-Item -Force $unsignedApk }
& node (Join-Path $androidDir 'pack-apk.mjs') $baseApk (Join-Path $dexDir 'classes.dex') $unsignedApk
if ($LASTEXITCODE -ne 0) { throw 'pack-apk başarısız' }

$aligned = Join-Path $stage 'aligned.apk'
if (Test-Path $aligned) { Remove-Item -Force $aligned }
& $zipalign -f -p 4 $unsignedApk $aligned
if ($LASTEXITCODE -ne 0) { throw 'zipalign başarısız' }
& $zipalign -c -p 4 $aligned
if ($LASTEXITCODE -ne 0) { throw 'zipalign doğrulama başarısız' }

Write-Host '[8/8] İmzalanıyor (debug keystore)...'
if (-not (Test-Path $debugKeystore)) {
  & cmd.exe /c "keytool -genkeypair -keystore `"$debugKeystore`" -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname `"CN=Firsat Radar, OU=Dev, O=FirsatRadar, L=Istanbul, C=TR`" > nul 2>&1"
  if (-not (Test-Path $debugKeystore)) { throw 'keytool başarısız' }
}
if (Test-Path $outApk) { Remove-Item -Force $outApk }
& cmd.exe /c "`"$apksigner`" sign --ks `"$debugKeystore`" --ks-pass pass:android --key-pass pass:android --out `"$outApk`" `"$aligned`""
if (-not (Test-Path $outApk)) { throw 'apksigner başarısız' }
& cmd.exe /c "`"$apksigner`" verify --print-certs `"$outApk`" > nul 2>&1"
if ($LASTEXITCODE -ne 0) { throw 'apksigner verify başarısız' }

$size = [math]::Round((Get-Item $outApk).Length / 1MB, 2)
Write-Host "APK hazır: $outApk ($size MB)"
exit 0
