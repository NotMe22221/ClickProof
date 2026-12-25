# Hosting ClickProof yourself

## Start

```sh
docker compose up -d       # build and start
docker compose logs        # see what it says
docker compose down        # stop (your data stays)
```

It listens on port 3000. To use another port, set `CLICKPROOF_PORT`.

## Settings

Put these in a file called `.env` next to `docker-compose.yml`, then run `docker compose up -d` again.

| Setting | Default | What it does |
| --- | --- | --- |
| `PUBLISH_CODE` | empty | If set, publishing a study needs this code. Testers never need it. |
| `TRUST_PROXY` | `0` | How many reverse proxies you run in front. See below. |
| `MAX_IMAGE_MB` | `8` | Largest screenshot, in MB. |
| `MAX_STORAGE_MB` | `2000` | Publishing stops when all screenshots together reach this size. |
| `MAX_RESPONSES` | `2000` | Most answers one study can hold. |
| `CLICKPROOF_PORT` | `3000` | The port on your machine (Docker Compose only). |

Without Docker, set them as environment variables for `npm start`. There you can also set `PORT`, `HOST` (default
`0.0.0.0`) and `DATA_DIR` (default `./data`).

## On the internet

Do both of these before you share links:

1. **Set `PUBLISH_CODE`.** Without it, anyone who finds the site can upload pictures to your server.
2. **Use HTTPS.** ClickProof itself speaks plain HTTP. Put a reverse proxy in front of it. With
   [Caddy](https://caddyserver.com/), which gets certificates by itself, the whole Caddyfile is:

   ```
   tests.example.com {
     reverse_proxy localhost:3000
   }
   ```

   Then set `TRUST_PROXY=1`. ClickProof limits how fast each visitor can send requests. Without this setting, all
   visitors seem to come from the proxy and share one limit. Set it only if there really is a proxy, or visitors could
   fake their address. Also make sure port 3000 can't be reached from outside, for example with your firewall.

   If your proxy limits upload size, allow at least 25 MB. (nginx: `client_max_body_size 25m;`)

Your reverse proxy may keep its own logs with IP addresses. ClickProof doesn't control those.

## Backups

Everything is in the `clickproof-data` volume: one SQLite database and a folder of screenshots. Stop the server while
you copy it, so the two match:

```sh
docker compose stop
docker compose cp clickproof:/data ./clickproof-backup
docker compose start
```

A study deleted in ClickProof is still in backups you made earlier.

## Updates

```sh
git pull
docker compose up -d --build
```

Make a backup first.

## Good to know

- Lost founder links can't be recovered. The server only has a hash.
- `docker compose down -v` deletes the volume, and with it every study.
- Run one copy of the server per data folder.
