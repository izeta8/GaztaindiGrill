# Deploying on the home lab

The web (pages and API) runs as a Docker container on Proxmox CT 103 (port 3000). It is opened
**through Home Assistant**: the HACS "Ingress" integration serves it in the "Parrilla" panel with
HA's login, the same at home as from outside (`ha.gaztaindi.com`), without exposing the CT to the
internet. The broker's WebSocket also goes through HA, on the same entry (`/api/ingress/parrilla/mqtt`). HA configuration: `homeassistant/ingress.yaml`.
MariaDB and Mosquitto stay on Home Assistant (`192.168.1.102`).

## How it works

```mermaid
flowchart LR
    PR["PR to main"] --> C["checks<br/>GitHub runner<br/>lint, typecheck, build"]
    M["merge to main"] --> C
    C -->|"green and a push to main"| D["deploy<br/>self-hosted runner on CT 103"]
    D --> B["docker compose up --build --wait<br/>image gaztaindigrill-web:&lt;sha&gt;"]
    B -->|"never gets healthy"| F["the job fails"]
```

| Piece | Where |
|---|---|
| Workflow | `.github/workflows/web.yml` |
| Image | `Dockerfile` (multi-stage, `standalone`, `HEALTHCHECK` against `/api/ingress/parrilla/api/health`) |
| Containers | `compose.yml`, project `gaztaindigrill`: `web` (Next.js) and `proxy` (nginx, `nginx.conf`) on port 3000, which sends `/api/ingress/parrilla/mqtt` to the broker's WebSocket and everything else to `web` |
| Variables (`DB_*`, `MQTT_*`) | `/etc/gaztaindigrill-web.env` on the CT (template: `.env.example`) |
| Node version | `.nvmrc` in CI; `node:22-alpine` in the Dockerfile |

Each deploy builds the image on the CT tagged with the commit (`gaztaindigrill-web:<sha>`)
and replaces the container; `latest` always points at the one running. While it builds, the previous version keeps serving. Images
younger than 30 days are kept for rolling back.

## Setting up CT 103 (once)

CT: unprivileged Debian 12 or 13, 2 cores, **3 GB of RAM** (`next build` with three.js needs
1.5–2 GB), 10 GB of disk, fixed IP `192.168.1.103/24`. In Options → Features, `nesting=1` and
`keyctl=1` (without them Docker does not start inside).

As root on the CT:

```bash
# 1. Docker from its official repository (Debian's docker.io lags behind and has no Compose)
apt update && apt install -y ca-certificates curl git
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
apt update && apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
docker run --rm hello-world

# 2. Runner user, allowed to use Docker
useradd --create-home --shell /bin/bash github-runner
usermod -aG docker github-runner

# 3. Variables: copy .env.example and fill in DB_USER, DB_PASSWORD, MQTT_* (in Bitwarden)
install -m 640 -o root -g github-runner /dev/null /etc/gaztaindigrill-web.env
nano /etc/gaztaindigrill-web.env
```

⚠️ Being in the `docker` group is the same as being root on the CT: that is why the `deploy` job never runs
on PRs and outside PRs need your approval (below).

Runner:

1. GitHub → repo → Settings → Actions → Runners → **New self-hosted runner** → Linux x64.
2. On the CT, `su - github-runner` and paste the download and `./config.sh` commands GitHub gives.
   When it asks for labels, add `homelab`.
3. `exit` (back to root), and in the runner's folder: `./svc.sh install github-runner && ./svc.sh start`.
4. Check it shows **Idle** in Settings → Actions → Runners.

On GitHub, before the first deploy:

- Settings → Actions → General → **Require approval for all external contributors**.
- First deploy: Actions → Web → **Run workflow** on `main`.
- Once `checks` has run once: in the `main` ruleset, **Require status checks to pass** with `Lint, typecheck and build`.

## Rolling back to an earlier version

On the CT, from the runner's work folder (`~github-runner/actions-runner/_work/GaztaindiGrill/GaztaindiGrill/GaztaindiGrill-NextJS`):

```bash
docker images gaztaindigrill-web                 # tags = commits
IMAGE_TAG=<sha> docker compose up -d --wait
docker tag gaztaindigrill-web:<sha> gaztaindigrill-web:latest
```

No compiling: it takes as long as the startup. The next merge to `main` deploys the latest again.

## When something fails

`docker compose` commands run from the folder above.

| Symptom | Look at |
|---|---|
| The `deploy` job does not start | The runner shows "Offline" in Settings → Actions → Runners: `systemctl status 'actions.runner.*'` on the CT |
| `deploy` fails at `--wait` | `docker compose logs web`; the container never got `healthy` |
| The web loads but the grill shows disconnected | `docker compose logs proxy` (the `/api/ingress/parrilla/mqtt` route) and `MQTT_PATH` in `/etc/gaztaindigrill-web.env` |
| The build dies on the CT | Not enough RAM: 3 GB |
| Programs do not load, `/api/programs` gives 500 | The message carries MariaDB's error. `ECONNREFUSED` = HA's IP changed or 3306 not exposed |
| I changed a variable | `docker compose up -d` (recreates the container without compiling) |
