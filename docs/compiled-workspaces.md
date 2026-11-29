# Java and Visual Basic execution

Java and VB.NET use a real, configured remote compiler. Source storage is local. Run sends one source file and pre-entered stdin to the same-origin Pages endpoint.

## Deployment setup

Cloudflare Pages cannot spawn javac or dotnet. Provision a dedicated, isolated Piston-compatible execution service (https://github.com/engineer-man/piston), not on a machine holding personal data or production credentials. Install supported, patched Java and VB.NET runtimes (java and basic.net). Verify their exact identifiers and versions against the runtime list. Do not use obsolete runtimes merely to pass a smoke test.

Use an authenticated ingress exposing only POST /api/v2/execute to Pico, enforcing a bearer token, global concurrency and request limits. Disable sandbox network access. Do not expose package management or interactive endpoints publicly. Verify sandbox isolation, memory, process, output, compilation and execution limits, temporary file cleanup and exclusion of source/stdin from logs before opening execution to public use.

Set these Cloudflare Pages variables in preview and production, with separate credentials:
- PISTON_EXECUTE_URL: full HTTPS endpoint ending in /api/v2/execute
- PISTON_API_TOKEN: secret bearer credential
- PISTON_JAVA_VERSION: installed exact semantic version
- PISTON_VB_VERSION: installed exact semantic version

The existing DB and RATE_LIMIT_SECRET bindings are required. No D1 migration is needed. Configure global limits at ingress. Missing configuration fails closed. No public API fallback.

Smoke-test both starter programs (42), syntax errors, stdin, nonzero exits and infinite loops, plus isolation and resource limits. 

Initial scope: single-file console apps (Main.java and Program.vb), pre-entered input, output and compiler diagnostics. Stop waiting cancels the browser request, not necessarily the remote job, which remains time-limited. No debugger, GUI, package installation, cloud storage or analytics counters for these languages yet.
