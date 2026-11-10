package docker

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/moby/moby/client"
)

// EventEmitter delivers Wails events to the frontend once the application is initialized.
type EventEmitter struct {
	Emit func(name string, data ...any) bool
}

// Config holds optional Docker connection settings.
type Config struct {
	DockerHost       string
	DockerAPIVersion string
}

// DefaultConfig reads Docker environment variables as initial defaults.
func DefaultConfig() Config {
	return Config{
		DockerHost:       os.Getenv("DOCKER_HOST"),
		DockerAPIVersion: os.Getenv("DOCKER_API_VERSION"),
	}
}

// ConnectionStatus describes the current Docker daemon connection state.
type ConnectionStatus struct {
	Connected  bool          `json:"connected"`
	Host       string        `json:"host"`
	TargetHost string        `json:"targetHost"`
	Error      string        `json:"error,omitempty"`
	Candidates []string      `json:"candidates"`
	Profiles   []HostProfile `json:"profiles"`
}

// Manager manages a lazily-connected, thread-safe Moby client lifecycle and host profiles.
type Manager struct {
	mu         sync.RWMutex
	connectMu  sync.Mutex
	cli        *client.Client
	activeHost string
	lastErr    string
	cfg        Config
	storePath  string
	store      hostStoreData
	emitter    *EventEmitter
}

// NewManager creates a Manager, restores persisted host settings, and attempts initial connection.
func NewManager(ctx context.Context, cfg Config) *Manager {
	storePath, _ := defaultHostStorePath()
	store := loadHostStore(storePath)

	// Restore last explicitly chosen host when DOCKER_HOST is not overridden by env.
	if cfg.DockerHost == "" && store.ActiveHost != "" {
		cfg.DockerHost = store.ActiveHost
	}

	m := &Manager{
		cfg:       cfg,
		storePath: storePath,
		store:     store,
	}
	_, _ = m.reconnect(ctx, cfg.DockerHost, cfg.DockerHost != "")
	return m
}

// SetEmitter attaches an EventEmitter for live daemon connection status notifications.
func (m *Manager) SetEmitter(emitter *EventEmitter) {
	m.mu.Lock()
	m.emitter = emitter
	m.mu.Unlock()
}

// Client returns a connected Moby client, attempting to connect if none is active.
func (m *Manager) Client(ctx context.Context) (*client.Client, error) {
	m.mu.RLock()
	cli := m.cli
	m.mu.RUnlock()

	if cli != nil {
		return cli, nil
	}

	status := m.reconnectStatus(ctx, "", false)
	if !status.Connected {
		return nil, errors.New(status.Error)
	}

	m.mu.RLock()
	cli = m.cli
	m.mu.RUnlock()
	if cli == nil {
		return nil, errors.New("docker client unavailable")
	}
	return cli, nil
}

// Reconnect closes any existing client and attempts to connect to hostOverride (strictly, without fallback).
// When hostOverride is empty, it resets to default config and auto-discovers available sockets.
func (m *Manager) Reconnect(ctx context.Context, hostOverride string) (*client.Client, error) {
	trimmed := strings.TrimSpace(hostOverride)
	if trimmed == "" {
		m.mu.Lock()
		m.cfg.DockerHost = os.Getenv("DOCKER_HOST")
		m.store.ActiveHost = ""
		_ = saveHostStore(m.storePath, m.store)
		m.mu.Unlock()
		return m.reconnect(ctx, "", false)
	}

	m.mu.Lock()
	m.store.ActiveHost = trimmed
	_ = saveHostStore(m.storePath, m.store)
	m.mu.Unlock()

	return m.reconnect(ctx, trimmed, true)
}

func (m *Manager) reconnect(ctx context.Context, hostOverride string, strict bool) (*client.Client, error) {
	m.connectMu.Lock()
	defer m.connectMu.Unlock()

	m.mu.Lock()

	if m.cli != nil {
		_ = m.cli.Close()
		m.cli = nil
		m.activeHost = ""
	}

	if hostOverride != "" {
		m.cfg.DockerHost = hostOverride
	}

	target := m.cfg.DockerHost
	apiVersion := m.cfg.DockerAPIVersion
	candidates := GetCandidates(m.cfg)
	m.mu.Unlock()

	var (
		cli  *client.Client
		host string
		err  error
	)
	if strict && target != "" {
		cli, host, err = probeCandidates(ctx, []string{target}, apiVersion)
	} else {
		cli, host, err = probeCandidates(ctx, candidates, apiVersion)
	}

	m.mu.Lock()
	if err != nil {
		m.lastErr = err.Error()
		emitter := m.emitter
		m.mu.Unlock()
		m.emitStatus(emitter)
		return nil, err
	}

	m.cli = cli
	m.activeHost = host
	m.lastErr = ""
	emitter := m.emitter
	m.mu.Unlock()
	m.emitStatus(emitter)
	return cli, nil
}

func (m *Manager) emitStatus(emitter *EventEmitter) {
	if emitter != nil && emitter.Emit != nil {
		emitter.Emit("docker:status", m.Snapshot())
	}
}

// ReconnectStatus reconnects and returns the resulting ConnectionStatus.
func (m *Manager) ReconnectStatus(ctx context.Context, hostOverride string) ConnectionStatus {
	_, _ = m.Reconnect(ctx, hostOverride)
	return m.Snapshot()
}

func (m *Manager) reconnectStatus(ctx context.Context, hostOverride string, strict bool) ConnectionStatus {
	_, _ = m.reconnect(ctx, hostOverride, strict)
	return m.Snapshot()
}

// Status verifies the current connection via Ping (or attempts discovery if disconnected).
func (m *Manager) Status(ctx context.Context) ConnectionStatus {
	m.mu.RLock()
	cli := m.cli
	explicitHost := m.cfg.DockerHost
	m.mu.RUnlock()

	if cli == nil {
		return m.reconnectStatus(ctx, "", explicitHost != "")
	}

	pingCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()

	if _, err := cli.Ping(pingCtx, client.PingOptions{NegotiateAPIVersion: true}); err != nil {
		return m.reconnectStatus(ctx, "", explicitHost != "")
	}

	return m.Snapshot()
}

// Snapshot returns the last known ConnectionStatus without performing I/O.
func (m *Manager) Snapshot() ConnectionStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()

	profiles := make([]HostProfile, len(m.store.Profiles))
	copy(profiles, m.store.Profiles)

	return ConnectionStatus{
		Connected:  m.cli != nil,
		Host:       m.activeHost,
		TargetHost: m.cfg.DockerHost,
		Error:      m.lastErr,
		Candidates: GetCandidates(m.cfg),
		Profiles:   profiles,
	}
}

// SaveHostProfile creates or updates a saved Docker host profile on disk.
func (m *Manager) SaveHostProfile(name string, host string) (ConnectionStatus, error) {
	m.mu.Lock()
	nextProfiles, err := upsertProfile(m.store.Profiles, name, host)
	if err != nil {
		m.mu.Unlock()
		return ConnectionStatus{}, err
	}
	m.store.Profiles = nextProfiles
	if err := saveHostStore(m.storePath, m.store); err != nil {
		m.mu.Unlock()
		return ConnectionStatus{}, err
	}
	emitter := m.emitter
	m.mu.Unlock()

	snap := m.Snapshot()
	if emitter != nil && emitter.Emit != nil {
		emitter.Emit("docker:status", snap)
	}
	return snap, nil
}

// DeleteHostProfile removes a saved Docker host profile by ID.
func (m *Manager) DeleteHostProfile(id string) (ConnectionStatus, error) {
	m.mu.Lock()
	m.store.Profiles = removeProfile(m.store.Profiles, id)
	if err := saveHostStore(m.storePath, m.store); err != nil {
		m.mu.Unlock()
		return ConnectionStatus{}, err
	}
	emitter := m.emitter
	m.mu.Unlock()

	snap := m.Snapshot()
	if emitter != nil && emitter.Emit != nil {
		emitter.Emit("docker:status", snap)
	}
	return snap, nil
}

// Close closes the underlying Moby client on application shutdown.
func (m *Manager) Close() error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.cli == nil {
		return nil
	}
	err := m.cli.Close()
	m.cli = nil
	m.activeHost = ""
	return err
}

// probeCandidates probes candidate Docker sockets, initializes a Moby client, and verifies it with Ping.
func probeCandidates(ctx context.Context, candidates []string, apiVersion string) (*client.Client, string, error) {
	var errs []string

	for _, socketPath := range candidates {
		if strings.HasPrefix(socketPath, "unix://") {
			fsPath := strings.TrimPrefix(socketPath, "unix://")
			if _, err := os.Stat(fsPath); os.IsNotExist(err) {
				continue
			}
		}

		opts := []client.Opt{client.WithHost(socketPath)}
		if apiVersion != "" {
			opts = append(opts, client.WithAPIVersion(apiVersion))
		}

		cli, err := client.New(opts...)
		if err != nil {
			errs = append(errs, fmt.Sprintf("%s: %v", socketPath, err))
			continue
		}

		pingCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
		_, pingErr := cli.Ping(pingCtx, client.PingOptions{NegotiateAPIVersion: true})
		cancel()
		if pingErr != nil {
			_ = cli.Close()
			errs = append(errs, fmt.Sprintf("%s: %v", socketPath, pingErr))
			continue
		}

		return cli, socketPath, nil
	}

	if len(errs) == 0 {
		return nil, "", errors.New("no reachable Docker socket found — start OrbStack, Colima, Rancher Desktop, or Docker Desktop")
	}
	return nil, "", fmt.Errorf("failed to connect to Docker daemon (%s)", strings.Join(errs, "; "))
}

// GetCandidates returns an ordered list of candidate Docker socket paths to probe.
func GetCandidates(cfg Config) []string {
	seen := make(map[string]struct{})
	candidates := make([]string, 0, 6)

	add := func(host string) {
		host = strings.TrimSpace(host)
		if host == "" {
			return
		}
		if _, ok := seen[host]; ok {
			return
		}
		seen[host] = struct{}{}
		candidates = append(candidates, host)
	}

	// Priority 1: Explicit config / DOCKER_HOST
	add(cfg.DockerHost)

	// Priority 2: Common macOS / user-level container runtimes
	if home, err := os.UserHomeDir(); err == nil {
		add(fmt.Sprintf("unix://%s/.orbstack/run/docker.sock", home))
		add(fmt.Sprintf("unix://%s/.rd/docker.sock", home))
		add(fmt.Sprintf("unix://%s/.colima/default/docker.sock", home))
		add(fmt.Sprintf("unix://%s/.docker/run/docker.sock", home))
	}

	// Priority 3: Standard Docker socket fallback
	add("unix:///var/run/docker.sock")
	return candidates
}
