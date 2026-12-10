# Pico desktop apps

Pico desktop uses **Tauri 2** to display the live site at
https://picompiler.pages.dev/app for new native builds. Previously published
installers instead open https://picompiler.pages.dev/ and Pico detects their
native Tauri webview to render the workspace instead of the public landing
page. Both routes require an internet connection. The desktop app does not
contain a second copy of the compilers.

## How updates work

- **Website changes:** Once a push to `main` is deployed to Cloudflare Pages,
  desktop users receive the new Pico UI/features on their **next app launch or
  refresh**. No new installer is needed. Existing open sessions are not
  forcibly refreshed, to avoid losing unsaved work.
- **Existing installers:** The website detects the Tauri 2 `isTauri` or
  `__TAURI_INTERNALS__` marker. Only the native app on `/` receives Pico's
  workspace. Regular browsers still receive the landing page. This avoids a
  forced reinstall on launch URL migration.
- **Desktop wrapper changes:** On a push to `main` changing native code or the desktop build workflow, Actions builds and tests Windows, macOS and Linux. After signing keys are configured, successful native builds automatically update the existing release with the three installers, universal macOS update archive and signed manifest. A manual run on main with `publish_existing_release` enabled also publishes a new version. Pull requests only build and test. macOS PR checks also generate a disposable signing key and test both the DMG and the signed app archive. Production signing keys are never used in PRs.
- **Updates:** The native updater checks at launch and opens a bundled Pico-styled critical update window with a single Restart button and download progress. The dialog is served from a local custom protocol restricted to the update webview; the remote website has no installer permissions. It reads the saved theme identifier from the hidden workspace if available, otherwise follows system light/dark appearance. The OS message box is a fallback only if the local window fails to load. Website-only changes still use the existing live website without an installer update.

## Releases and source archives

The existing stable [Pico for Desktop release](https://github.com/mztaq/pico/releases/tag/desktop-v0.1.0-build.10) remains the sole release. Signed releases include three normal installers, a macOS update archive, and `Pico_latest.json`. Cloudflare hosts the reconstructed downloads and signed update manifest. The workflow deploys again after a successful desktop release. No second GitHub release is created.

The website reads the public `/download-assets/manifest.json` and serves
downloads from `/downloads/` on Cloudflare, not from GitHub release URLs.
Therefore download visitors never need access to the GitHub repository, even
after the repository is made private.

The **Update desktop release source archives** workflow runs after every push
to `main` (or manually on `main`) and force-moves the existing
`desktop-v0.1.0-build.10` tag to the latest `main` commit. GitHub generates
**Source code (zip)** and **Source code (tar.gz)** from that tag, so their
contents follow `main` without creating a new release or uploading files.
GitHub/CDN caching may delay archive updates. This deliberately makes the
published release tag mutable; do not use it for reproducible builds or
commit-specific source references.

Website-only updates still reach desktop users through Cloudflare without
reinstalling the desktop app. Keep `logs.txt` and `public/logs.txt` in sync
for the site's changelog.

The Windows webview disables native file-drop interception so that HTML5
dragging from the Flowchart and Logic Sim component palettes works. Normal
dragging within those canvases uses pointer events.

## Installer outputs

- Windows: `Pico_x64-setup.exe` (NSIS)
- macOS: `Pico_universal.dmg` (one file for Apple Silicon and Intel)
- Linux: `Pico_amd64.AppImage` (x86-64 Linux)

The older `.msi`, separate architecture-specific `.dmg` and `.deb`
installers remain available only until the replacement files are verified
and published to the existing release.

The macOS and Windows builds are not signed/notarized for public distribution.
They may show security warnings. Signing/notarization should be configured
before distributing to schools or the public.

## Building locally

Install Rust, the Tauri 2 prerequisites for your OS, Node.js and the Tauri CLI:

```sh
npm install --global @tauri-apps/cli@^2
tauri icon public/pico-logo.svg --output src-tauri/icons
tauri build --bundles nsis    # Windows
# tauri build --bundles app,dmg --target universal-apple-darwin   # macOS
# tauri build --bundles appimage   # Linux
```

The `src-tauri/icons` directory is generated from Pico's SVG and ignored by
Git. The website's own offline connection overlay remains in charge of
connectivity once the page loads. On a fresh launch without a connection,
the system webview may initially show its network error page.

## Discord Rich Presence

New native builds use local Discord IPC on Windows, macOS and Linux. They
display the current public workspace label, Pico logo and elapsed
session time, with an Open Pico button. Discord must be running locally and
activity sharing must be enabled in Discord's Activity Privacy settings.
No Discord login, token, API proxy, or paid service is required. The native
app retries if Discord starts later; closing Pico disconnects the activity.
On unsupported pages the activity is cleared. No code, project names,
console input, or arbitrary URLs are sent to Discord.

This is a native wrapper change: users of older installers must reinstall
after the existing release is rebuilt and published. Website-only changes
cannot add local IPC support to older wrappers.

Rich Presence is exclusive to the desktop application.

## One-time updater setup

Tauri requires signed update payloads. Generate and securely back up the signing key on a trusted computer, not inside the repository:

```sh
npm install --global @tauri-apps/cli@^2
tauri signer generate -w ~/.tauri/pico.key
```

On Windows PowerShell use `tauri signer generate -w "$HOME/.tauri/pico.key"`.
Keep the private key and its password offline as a backup. Never commit or
share the private key. In GitHub > Settings > Secrets and variables > Actions:

- **Variables:** `PICO_UPDATER_PUBLIC_KEY` = entire contents of `pico.key.pub`.
- **Secrets:** `TAURI_SIGNING_PRIVATE_KEY` = entire contents of `pico.key`.
- **Secrets:** `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` = the password used to create the key (if any).

Merge the Discord Rich Presence PR before the updater PR. After setting the
keys, run Desktop installers on main with publish_existing_release enabled
if a new signed native build has not already published. Each signed build uses
a monotonic version `0.2.<workflow run number>`. Never rotate or lose the
signing key without planning a migration. The build fails rather than publishing
unsigned artifacts. Unsigned PR/local builds do not run the updater. Do not
distribute them to users.

The existing website checks legacy desktop webviews before mounting the workspace. A valid published update manifest triggers a centered blocking Critical update dialog with a single Download update action and no dismissal. Windows
users run the new NSIS installer over their copy; macOS users replace Pico.app
in Applications; Linux users replace their old AppImage. Close Pico and save
work first. Keep the same app identifier and data directories. A legacy app
has no native updater and cannot install or restart itself from the website.
Once the signed updater-enabled build is installed, future native updates
are checked at launch and installed after the user presses Restart. There is no Later button. The signed native build checks before showing the workspace, with an eight-second check timeout. Closing the prompt exits Pico rather than bypassing the update or installing silently. If checking or installing fails, the current version remains available. Legacy builds do not mount workspaces, keyboard shortcuts, or app overlays once a required update is detected. Legacy launches without internet skip the update gate, including when an earlier version cached an update requirement. If connectivity is lost during the check, the server is unreachable, or the eight-second timeout expires, the workspace opens. Reconnecting during that session does not trigger an update or interrupt work. A new online launch checks the current manifest again. An update dialog already shown during an online session remains mandatory until the app closes. Offline access requires the website and relevant workspace assets to have been cached previously. Legacy builds cannot install updates themselves.
Normal website visitors never see the legacy prompt.

The manifest is served at
`https://picompiler.pages.dev/download-assets/latest.json`. Tauri checks the
embedded public key against each downloaded update before installation.
The webview has no updater IPC capabilities. A mismatched versioned download
returns 409 instead of returning an unrelated release binary. OS signing
and notarization are separate from Tauri update signatures; security warnings
and OS permissions may still apply. Verify Windows, Intel and Apple Silicon
macOS and Linux updates from a real installed older signed build before
announcing the feature.
