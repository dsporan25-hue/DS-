# PORAN STORY AI — GitHub Actions & Release Signing Guide

Package ID: `com.poran.storyai` (Debug: `com.poran.storyai.debug`)
Studio: Poran Studio · Developer: Md Saiful Islam Poran

## 1. Push to GitHub
Use the **GitHub** button in AI Studio (or `git push origin main`) to sync this repository to GitHub.

## 2. Automatic Builds (`.github/workflows/android-build.yml`)
- Triggers automatically on every push to `main` and via **Actions → Run workflow** (`workflow_dispatch`).
- Builds `android/app/build/outputs/apk/debug/app-debug.apk` using JDK 17, Android SDK 35, and Gradle 8.10.2 with caching.
- Uploads **`poran-story-ai-debug-apk`** as a downloadable artifact.

## 3. Optional Signed Release APK & AAB
Release signing never uses a debug keystore and never commits passwords. To generate `app-release.apk` and `app-release.aab` in CI, add these four repository secrets in **GitHub → Settings → Secrets and variables → Actions**:
1. `KEYSTORE_BASE64` — base64-encoded `.jks` keystore (`base64 -w 0 release.jks`)
2. `KEYSTORE_PASSWORD` — keystore password
3. `KEY_ALIAS` — signing key alias
4. `KEY_PASSWORD` — key password

When all four secrets are set, GitHub Actions automatically builds and uploads:
- **`poran-story-ai-release-apk`** (`app-release.apk`)
- **`poran-story-ai-release-aab`** (`app-release.aab`)
