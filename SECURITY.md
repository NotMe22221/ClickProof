# Security

## Reporting a problem

Please don't open a public issue for a security problem. Use GitHub's private form instead: on this repository, go to
**Security → Report a vulnerability**.

Say what you did, what happened and which version (commit) you used. This is a small volunteer project, so there is no
promised response time and no reward.

Fixes go into the latest version on `main`. Older versions don't get separate fixes.

## What ClickProof should guarantee

A way around any of these is a security problem:

- A tester can't learn the target, whether they hit it, other people's answers or the founder link.
- Nobody can see results, or change or delete a study, without its founder link.
- Founder keys are stored only as a hash, and never written to a log.
- Only PNG, JPEG and WebP pictures are stored or served.
- Deleting a study removes its answers and screenshots from the server's database and disk.
- Tester IP addresses are not stored.

## What it does not promise

- Anyone with a tester link can see that study's screenshots and answer it. A determined person can answer repeatedly.
- Anyone with the founder link has full control. It is also remembered in the browser that published the study.
- Backups, and the logs of a reverse proxy, are up to whoever runs the server.
