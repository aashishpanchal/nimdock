# Nimdock

> **Status: Alpha (`v0.0.1-alpha`)** — Nimdock is in early active development. Features, configuration formats, and internal APIs may change, and an automated test suite has not been added yet. Expect rough edges when testing on non-macOS targets or complex Docker setups.

A lightweight, native desktop Docker & container management client built with **Wails v3**, **Go**, and **React 19**. Designed to work cleanly with local container runtimes (**OrbStack**, **Colima**, **Rancher Desktop**, **Docker Desktop**, `/var/run/docker.sock`) as well as remote Docker hosts over **TCP** (e.g., Tailscale or private LAN).

![Nimdock Overview](docs/screenshots/overview.png)

---

## Features

- **Multi-Host Connections & Auto-Reconnect**
  - Auto-discovers local Docker sockets on macOS and Linux.
  - Supports connecting to remote hosts (`tcp://host:2375`).
  - Persists saved host profiles and the last active host (`hosts.json` in your OS config directory) with automatic startup restore and background reconnect when a connection drops.
- **Overview Dashboard**
  - Live Docker Engine summary, server version, host OS/architecture, CPU & memory capacity, and resource counts.
- **Containers**
  - Grouped by Docker Compose project or listed standalone, with bulk group actions (`Start`, `Stop`, `Remove`).
  - **Run Container** slide-over sheet with port mappings, volume mounts, network mode, restart policy, TTY/`--rm` flags, and Monaco environment editor.
  - Detailed workspace per container:
    - **Info**: Metadata, mounts, published ports, labels.
    - **Stats**: Live CPU, memory, network RX/TX, block I/O, and PIDs.
    - **Logs**: Streaming `stdout`/`stderr` log viewer with stream filters, severity highlighting, search, and jump-to-latest.
    - **Processes**: Live `top` process table.
    - **Console**: Interactive PTY shell (`xterm.js`).
    - **Files**: Finder-style filesystem explorer with expandable folder tree, inline Monaco file preview, native Import (upload local files/folders) and Export (download file or `.tar` archive). Supports running, stopped, and distroless containers.
    - **Env & Raw JSON**: Read-only Monaco inspection views.
  - Export entire container filesystem as `.tar`.
- **Images**
  - Pull images from registries, run containers directly from an image (auto-prefills exposed ports), inspect build layer history, Env, and Raw JSON.
  - Import (`.tar` via `docker load`) and Export (`.tar` via `docker save`) images using native OS file dialogs.
  - Remove and prune unused images.
- **Volumes & Networks**
  - List, search, create (driver options, labels, IPAM CIDR subnet/gateway, internal/attachable/IPv6 flags), remove, and prune unused resources.

---

## Known Alpha Limitations

- **No automated tests yet** (`*_test.go` and frontend unit/E2E tests are not implemented yet).
- **Remote auth**: Remote connections currently support plain `tcp://` endpoints (recommended only over trusted tunnels such as Tailscale); `ssh://` and TLS client certificate (`DOCKER_TLS_VERIFY`) support are not implemented yet.
- **macOS-first packaging**: Primary testing and native unified titlebar layout target macOS; Windows/Linux build recipes are present in `Justfile` but unverified in active releases.
- **Missing advanced tools**: Dockerfile builds, Compose stack `up`/`down`, image/container search & system disk-usage prune are planned for future iterations.

---

## Tech Stack

- **Backend**: Go (`1.27`), Wails (`v3`), Moby Engine Client (`github.com/moby/moby/client`)
- **Frontend**: React `19`, TypeScript, Vite `8`, Tailwind CSS `v4`, shadcn/ui (`@base-ui/react`), TanStack Router, TanStack Form + Valibot, Zustand, Monaco Editor, xterm.js
- **Tooling**: `just`, `bun`, `oxfmt`, `oxlint`, `golangci-lint`

---

## Prerequisites

- [Go](https://go.dev/) (`1.27+`)
- [Bun](https://bun.sh/) (`1.4+`)
- [Wails v3 CLI](https://v3.wails.io/) (`go install github.com/wailsapp/wails/v3/cmd/wails3@latest`)
- [Just](https://just.systems/)
- macOS Xcode Command Line Tools (for native macOS builds)

---

## Getting Started

Run in development mode with hot reload:

```bash
just dev
```

Build and package the production macOS application bundle:

```bash
# Build native production binary (tmp/nimdock)
just build

# Package macOS .app bundle (tmp/nimdock.app)
just package

# Optional: Create macOS .dmg installer (tmp/nimdock.dmg)
just package-dmg

# Launch the built app
just run
```

### Useful Maintenance Commands

```bash
just bindings   # Regenerate Wails TypeScript bindings from Go services
just format     # Format Go and frontend files (go fmt + oxfmt)
just web-check  # Run oxfmt check, oxlint, and tsc --noEmit
just lint       # Run golangci-lint (or go vet) + oxlint
just clean      # Remove tmp/ and view/dist build artifacts
```

---

## Project Structure

```text
.
├── cmd/main.go                  # Wails app bootstrap, window & service wiring
├── src/
│   ├── docker/                  # Moby client lifecycle, host profiles, native dialogs
│   └── features/                # Domain Go services (system, containers, images, volumes, networks, terminal)
├── view/
│   ├── bindings/                # Auto-generated Wails v3 TypeScript bindings
│   └── src/
│       ├── consts/              # App constants & sidebar navigation items
│       ├── feature/             # Feature modules (pages/, ui/, dto/, index.ts)
│       ├── hooks/               # Reusable React hooks
│       ├── pages/               # TanStack Router route entrypoints
│       ├── stores/              # Zustand state stores (*.store.ts)
│       ├── styles/              # Tailwind v4 theme & base desktop CSS
│       └── widgets/             # App layout, form primitives, shared & UI components
├── build/                       # Wails config, icons, and darwin/windows/linux assets
└── Justfile                     # Task runner recipes
```

---

## License

[MIT](LICENSE)
