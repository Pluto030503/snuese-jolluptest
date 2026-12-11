# GitHub Pages deployment

Repository: https://github.com/Pluto030503/snuese-jolluptest

Website: https://pluto030503.github.io/snuese-jolluptest/

Pages source: GitHub Actions. `.github/workflows/pages.yml` deploys `web/` after relevant pushes and checks school sources daily during 04:00–05:00 Asia/Seoul, with a stable seven-day source partition or on manual dispatch. Ordinary website pushes use the latest checked data without fetching school sites again. Source changes create notices; they do not silently replace validated graduation requirements.

Every website change must also be deployed and verified on the public Pages site. Build the reviewed archive with `python scripts/package_site.py`. Upload only changed public files, commit on `main`, and verify the Actions deployment and public assets. `scripts/read_publish_blob.py` exposes archive paths, sizes and Git blob SHA-1 hashes, or base64 chunks for the connected GitHub API.

Personal transcripts, private student records, raw research archives, temporary files and backend secret keys must never be committed. The public account configuration may contain only a Supabase project URL and publishable/anon key. Follow `docs/ACCOUNTS.md` before enabling registration.

Initial source commit: `256b75d4b9f4647348c6240c468dddf314964757`.

A separate daily 03:47 KST database heartbeat workflow calls a constant-only RPC. It creates no accounts and runs independently of Pages collection. See OPERATIONS.md.
