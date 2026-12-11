# Microsoft Store distribution

Build a separate x64 MSIX using the Rust microsoft-store feature. Store updates
are managed by Microsoft; direct NSIS, macOS and Linux installers retain their
signed native updater. The Store version uses the live website and Discord IPC.

1. Register an eligible publisher at https://storedeveloper.microsoft.com/.
   Reserve an app name and open its Product identity page.
2. Copy the exact Identity Name, Publisher (CN=...), and PublisherDisplayName.
3. Run Actions > Microsoft Store MSIX on main with those values and a
   monotonically increasing four-part version ending in .0.
4. Download the pico-store-submission artifact. The CI dummy-identity package
   is not for submission. The MSIX is unsigned; the Store signs approved
   packages. Do not distribute it as a direct installer.
5. Upload it in Partner Center, complete free pricing, listing, screenshots,
   age ratings, and privacy/support details. Review the existing policy at
   https://picompiler.pages.dev/app/privacy. Explain runFullTrust as required
   for the standard Win32 Tauri app and local Discord IPC. Accurately disclose
   the live website dependency and educational simulations/games.
6. Test a signed package on clean Windows 10/11 systems, WebView2 availability,
   launch, cached offline access, projects, Discord and Store updates. Run the
   Windows App Certification Kit. Verify that no standalone update prompt
   appears. Existing NSIS data might not migrate to a separate package identity.

The workflow creates an artifact only; no publishing credentials or automatic
submission are included. Microsoft certification is required.
