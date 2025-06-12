# Deploying siteless

siteless is designed to run on your own machine or a small server you control. It has no user
accounts, so anyone who can reach the web app can use it, and spend your credits if you added
paid keys.

## On your machine

```bash
cp .env.example .env    # optional: every key is optional, the defaults search for free
docker compose up -d --build
```

The web app is at <http://localhost:3000> and the API at <http://localhost:8000>. Both are
published on `127.0.0.1` only, so nothing is reachable from your network.

## On a server

1. Provision a small VM (1 vCPU and 1 GB of memory is enough) with Docker.
2. Clone the repository and create `.env` with a token (and any optional keys):
   `API_TOKEN=$(openssl rand -hex 32)`.
3. Run `docker compose up -d --build`. The ports stay on the server's loopback address.
4. Put a reverse proxy with authentication in front of port 3000, for example Caddy with
   `basic_auth`, or a zero-trust tunnel (Cloudflare Access, Tailscale). The API does not need to be
   exposed: the web app reaches it on the private Docker network.
5. Back up the `pgdata` volume if you want to keep your leads and their statuses.

## Updating

```bash
git pull
docker compose up -d --build
```

Migrations run automatically before the API and the worker start.

## Running more workers

```bash
docker compose up -d --scale worker=3
```

Each worker runs one run at a time; Postgres hands each run to exactly one worker.
