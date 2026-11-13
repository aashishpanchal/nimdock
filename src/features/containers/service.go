package containers

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"nimdock/src/docker"

	"github.com/moby/moby/api/types/container"
	"github.com/moby/moby/api/types/network"
	"github.com/moby/moby/client"
)

// PortMapping represents an exposed/published container port.
type PortMapping struct {
	IP          string `json:"ip,omitempty"`
	PrivatePort uint16 `json:"privatePort"`
	PublicPort  uint16 `json:"publicPort,omitempty"`
	Type        string `json:"type"`
}

// Container is the frontend-friendly summary of a Docker container.
type Container struct {
	ID             string            `json:"id"`
	ShortID        string            `json:"shortId"`
	Name           string            `json:"name"`
	Image          string            `json:"image"`
	ImageID        string            `json:"imageId"`
	Command        string            `json:"command"`
	Created        int64             `json:"created"`
	State          string            `json:"state"`
	Status         string            `json:"status"`
	NetworkMode    string            `json:"networkMode"`
	ComposeProject string            `json:"composeProject"`
	ComposeService string            `json:"composeService"`
	MountsCount    int               `json:"mountsCount"`
	Ports          []PortMapping     `json:"ports"`
	Labels         map[string]string `json:"labels"`
}

// Detail holds inspection metadata for a single container.
type Detail struct {
	ID           string            `json:"id"`
	Name         string            `json:"name"`
	Image        string            `json:"image"`
	State        string            `json:"state"`
	RestartCount int               `json:"restartCount"`
	Platform     string            `json:"platform"`
	Driver       string            `json:"driver"`
	StartedAt    string            `json:"startedAt"`
	Env          []string          `json:"env"`
	Cmd          []string          `json:"cmd"`
	Entrypoint   []string          `json:"entrypoint"`
	WorkingDir   string            `json:"workingDir"`
	Labels       map[string]string `json:"labels"`
	Mounts       []string          `json:"mounts"`
	Ports        []PortMapping     `json:"ports"`
	RawJSON      string            `json:"rawJson"`
}

// ProcessList contains running processes inside a container.
type ProcessList struct {
	Titles    []string   `json:"titles"`
	Processes [][]string `json:"processes"`
}

// ContainerStats summarizes live CPU, memory, network, disk I/O, and PID usage.
type ContainerStats struct {
	CPUPercent      float64 `json:"cpuPercent"`
	NumCPUs         uint32  `json:"numCpus"`
	MemoryUsage     uint64  `json:"memoryUsage"`
	MemoryLimit     uint64  `json:"memoryLimit"`
	MemoryPercent   float64 `json:"memoryPercent"`
	NetRxBytes      uint64  `json:"netRxBytes"`
	NetTxBytes      uint64  `json:"netTxBytes"`
	BlockReadBytes  uint64  `json:"blockReadBytes"`
	BlockWriteBytes uint64  `json:"blockWriteBytes"`
	PIDs            uint64  `json:"pids"`
	PIDsLimit       uint64  `json:"pidsLimit"`
	ReadAt          string  `json:"readAt"`
}

// PortBindInput describes a host-to-container port mapping when creating a container.
type PortBindInput struct {
	HostPort      string `json:"hostPort"`
	ContainerPort string `json:"containerPort"`
	Protocol      string `json:"protocol"`
}

// CreateRequest defines options for creating and optionally starting a container from an image.
type CreateRequest struct {
	Image         string          `json:"image"`
	Name          string          `json:"name"`
	Cmd           string          `json:"cmd"`
	Env           []string        `json:"env"`
	Ports         []PortBindInput `json:"ports"`
	Volumes       []string        `json:"volumes"`
	NetworkMode   string          `json:"networkMode"`
	RestartPolicy string          `json:"restartPolicy"`
	AutoRemove    bool            `json:"autoRemove"`
	TTY           bool            `json:"tty"`
	StartNow      bool            `json:"startNow"`
}

// Service manages container lifecycle and inspection operations.
type Service struct {
	manager    *docker.Manager
	emitter    *docker.EventEmitter
	logMu      sync.Mutex
	logStreams map[string]context.CancelFunc
	logSeq     atomic.Uint64
}

// NewService creates a containers feature service.
func NewService(manager *docker.Manager, emitter *docker.EventEmitter) *Service {
	return &Service{
		manager:    manager,
		emitter:    emitter,
		logStreams: make(map[string]context.CancelFunc),
	}
}

// List returns containers from the connected Docker daemon.
func (s *Service) List(ctx context.Context, all bool) ([]Container, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.ContainerList(reqCtx, client.ContainerListOptions{All: all})
	if err != nil {
		return nil, err
	}

	out := make([]Container, 0, len(res.Items))
	for _, item := range res.Items {
		name := shortID(item.ID)
		if len(item.Names) > 0 {
			name = strings.TrimPrefix(item.Names[0], "/")
		}

		ports := make([]PortMapping, 0, len(item.Ports))
		for _, p := range item.Ports {
			ip := ""
			if p.IP.IsValid() {
				ip = p.IP.String()
			}
			ports = append(ports, PortMapping{
				IP:          ip,
				PrivatePort: p.PrivatePort,
				PublicPort:  p.PublicPort,
				Type:        p.Type,
			})
		}

		out = append(out, Container{
			ID:             item.ID,
			ShortID:        shortID(item.ID),
			Name:           name,
			Image:          item.Image,
			ImageID:        item.ImageID,
			Command:        item.Command,
			Created:        item.Created,
			State:          string(item.State),
			Status:         item.Status,
			NetworkMode:    item.HostConfig.NetworkMode,
			ComposeProject: item.Labels["com.docker.compose.project"],
			ComposeService: item.Labels["com.docker.compose.service"],
			MountsCount:    len(item.Mounts),
			Ports:          ports,
			Labels:         item.Labels,
		})
	}
	return out, nil
}

// CreateAndRun creates a new container from an image and optionally starts it immediately.
func (s *Service) CreateAndRun(ctx context.Context, req CreateRequest) (string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	imageRef := strings.TrimSpace(req.Image)
	if imageRef == "" {
		return "", fmt.Errorf("image name is required")
	}

	exposedPorts := make(network.PortSet)
	portBindings := make(network.PortMap)
	for _, p := range req.Ports {
		cPort := strings.TrimSpace(p.ContainerPort)
		if cPort == "" {
			continue
		}
		proto := strings.TrimSpace(strings.ToLower(p.Protocol))
		if proto == "" {
			proto = "tcp"
		}
		parsedPort, parseErr := network.ParsePort(fmt.Sprintf("%s/%s", cPort, proto))
		if parseErr != nil {
			return "", fmt.Errorf("invalid container port %q: %w", cPort, parseErr)
		}
		exposedPorts[parsedPort] = struct{}{}

		hPort := strings.TrimSpace(p.HostPort)
		if hPort != "" {
			portBindings[parsedPort] = append(portBindings[parsedPort], network.PortBinding{
				HostPort: hPort,
			})
		}
	}

	var cmdParts []string
	if strings.TrimSpace(req.Cmd) != "" {
		cmdParts = splitCommandArgs(req.Cmd)
	}

	binds := make([]string, 0, len(req.Volumes))
	for _, v := range req.Volumes {
		if trimmed := strings.TrimSpace(v); trimmed != "" {
			binds = append(binds, trimmed)
		}
	}

	envList := make([]string, 0, len(req.Env))
	for _, e := range req.Env {
		if trimmed := strings.TrimSpace(e); trimmed != "" && !strings.HasPrefix(trimmed, "#") {
			envList = append(envList, trimmed)
		}
	}

	cfg := &container.Config{
		Image:        imageRef,
		Env:          envList,
		Cmd:          cmdParts,
		ExposedPorts: exposedPorts,
		Tty:          req.TTY,
		OpenStdin:    req.TTY,
	}

	hostCfg := &container.HostConfig{
		Binds:        binds,
		PortBindings: portBindings,
		AutoRemove:   req.AutoRemove,
	}
	if mode := strings.TrimSpace(req.NetworkMode); mode != "" {
		hostCfg.NetworkMode = container.NetworkMode(mode)
	}
	if rp := strings.TrimSpace(req.RestartPolicy); rp != "" && !req.AutoRemove {
		hostCfg.RestartPolicy = container.RestartPolicy{
			Name: container.RestartPolicyMode(rp),
		}
	}

	reqCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()

	res, err := cli.ContainerCreate(reqCtx, client.ContainerCreateOptions{
		Name:       strings.TrimSpace(req.Name),
		Config:     cfg,
		HostConfig: hostCfg,
	})
	if err != nil {
		return "", err
	}

	if req.StartNow {
		if _, err := cli.ContainerStart(reqCtx, res.ID, client.ContainerStartOptions{}); err != nil {
			return res.ID, err
		}
	}

	return res.ID, nil
}

func splitCommandArgs(input string) []string {
	var args []string
	var current strings.Builder
	var quote rune

	for _, r := range input {
		switch {
		case quote != 0:
			if r == quote {
				quote = 0
			} else {
				current.WriteRune(r)
			}
		case r == '\'' || r == '"':
			quote = r
		case r == ' ' || r == '\t':
			if current.Len() > 0 {
				args = append(args, current.String())
				current.Reset()
			}
		default:
			current.WriteRune(r)
		}
	}
	if current.Len() > 0 {
		args = append(args, current.String())
	}
	return args
}

// Start starts a stopped container.
func (s *Service) Start(ctx context.Context, id string) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	_, err = cli.ContainerStart(reqCtx, id, client.ContainerStartOptions{})
	return err
}

// Stop gracefully stops a running container.
func (s *Service) Stop(ctx context.Context, id string) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()

	_, err = cli.ContainerStop(reqCtx, id, client.ContainerStopOptions{})
	return err
}

// Restart restarts a container.
func (s *Service) Restart(ctx context.Context, id string) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()

	_, err = cli.ContainerRestart(reqCtx, id, client.ContainerRestartOptions{})
	return err
}

// Remove deletes a container (optionally forcing removal if running).
func (s *Service) Remove(ctx context.Context, id string, force bool) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	_, err = cli.ContainerRemove(reqCtx, id, client.ContainerRemoveOptions{Force: force})
	return err
}

// StartGroup starts multiple containers concurrently (e.g., a Compose stack).
func (s *Service) StartGroup(ctx context.Context, ids []string) error {
	return s.runGroup(ctx, ids, s.Start)
}

// StopGroup stops multiple containers concurrently (e.g., a Compose stack).
func (s *Service) StopGroup(ctx context.Context, ids []string) error {
	return s.runGroup(ctx, ids, s.Stop)
}

// RemoveGroup removes multiple containers concurrently (e.g., a Compose stack).
func (s *Service) RemoveGroup(ctx context.Context, ids []string, force bool) error {
	return s.runGroup(ctx, ids, func(c context.Context, id string) error {
		return s.Remove(c, id, force)
	})
}

func (s *Service) runGroup(
	ctx context.Context,
	ids []string,
	fn func(context.Context, string) error,
) error {
	var wg sync.WaitGroup
	var mu sync.Mutex
	var firstErr error

	for _, id := range ids {
		wg.Add(1)
		go func(containerID string) {
			defer wg.Done()
			if err := fn(ctx, containerID); err != nil {
				mu.Lock()
				if firstErr == nil {
					firstErr = err
				}
				mu.Unlock()
			}
		}(id)
	}
	wg.Wait()
	return firstErr
}

// Processes returns the running processes inside a container via ContainerTop.
func (s *Service) Processes(ctx context.Context, id string) (ProcessList, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return ProcessList{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.ContainerTop(reqCtx, id, client.ContainerTopOptions{})
	if err != nil {
		return ProcessList{}, err
	}

	return ProcessList{
		Titles:    res.Titles,
		Processes: res.Processes,
	}, nil
}

// Stats returns a single resource usage sample (with previous CPU delta) for a running container.
func (s *Service) Stats(ctx context.Context, id string) (ContainerStats, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return ContainerStats{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.ContainerStats(reqCtx, id, client.ContainerStatsOptions{
		Stream:                false,
		IncludePreviousSample: true,
	})
	if err != nil {
		return ContainerStats{}, err
	}
	defer func() {
		_ = res.Body.Close()
	}()

	var raw container.StatsResponse
	if err := json.NewDecoder(res.Body).Decode(&raw); err != nil {
		return ContainerStats{}, err
	}

	return computeStats(raw), nil
}

func computeStats(raw container.StatsResponse) ContainerStats {
	numCPUs := raw.CPUStats.OnlineCPUs
	if numCPUs == 0 {
		numCPUs = uint32(len(raw.CPUStats.CPUUsage.PercpuUsage))
	}
	if numCPUs == 0 {
		numCPUs = 1
	}

	var cpuPercent float64
	if raw.CPUStats.CPUUsage.TotalUsage >= raw.PreCPUStats.CPUUsage.TotalUsage &&
		raw.CPUStats.SystemUsage > raw.PreCPUStats.SystemUsage {
		cpuDelta := float64(raw.CPUStats.CPUUsage.TotalUsage - raw.PreCPUStats.CPUUsage.TotalUsage)
		sysDelta := float64(raw.CPUStats.SystemUsage - raw.PreCPUStats.SystemUsage)
		if sysDelta > 0 && cpuDelta > 0 {
			cpuPercent = (cpuDelta / sysDelta) * float64(numCPUs) * 100.0
		}
	}

	memUsage := raw.MemoryStats.Usage
	if cache, ok := raw.MemoryStats.Stats["inactive_file"]; ok && cache < memUsage {
		memUsage -= cache
	} else if cache, ok := raw.MemoryStats.Stats["cache"]; ok && cache < memUsage {
		memUsage -= cache
	}

	var memPercent float64
	if raw.MemoryStats.Limit > 0 {
		memPercent = (float64(memUsage) / float64(raw.MemoryStats.Limit)) * 100.0
	}

	var netRx, netTx uint64
	for _, netStats := range raw.Networks {
		netRx += netStats.RxBytes
		netTx += netStats.TxBytes
	}

	var blockRead, blockWrite uint64
	for _, entry := range raw.BlkioStats.IoServiceBytesRecursive {
		switch strings.ToLower(entry.Op) {
		case "read":
			blockRead += entry.Value
		case "write":
			blockWrite += entry.Value
		}
	}

	readAt := time.Now().Format(time.RFC3339)
	if !raw.Read.IsZero() {
		readAt = raw.Read.Format(time.RFC3339)
	}

	return ContainerStats{
		CPUPercent:      cpuPercent,
		NumCPUs:         numCPUs,
		MemoryUsage:     memUsage,
		MemoryLimit:     raw.MemoryStats.Limit,
		MemoryPercent:   memPercent,
		NetRxBytes:      netRx,
		NetTxBytes:      netTx,
		BlockReadBytes:  blockRead,
		BlockWriteBytes: blockWrite,
		PIDs:            raw.PidsStats.Current,
		PIDsLimit:       raw.PidsStats.Limit,
		ReadAt:          readAt,
	}
}

// Inspect returns detailed configuration and state for a container.
func (s *Service) Inspect(ctx context.Context, id string) (Detail, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return Detail{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.ContainerInspect(reqCtx, id, client.ContainerInspectOptions{})
	if err != nil {
		return Detail{}, err
	}

	c := res.Container
	detail := Detail{
		ID:           c.ID,
		Name:         strings.TrimPrefix(c.Name, "/"),
		Image:        c.Image,
		RestartCount: c.RestartCount,
		Platform:     c.Platform,
		Driver:       c.Driver,
	}

	if c.State != nil {
		detail.State = string(c.State.Status)
		detail.StartedAt = c.State.StartedAt
	}
	if c.Config != nil {
		detail.Env = c.Config.Env
		detail.Cmd = c.Config.Cmd
		detail.Entrypoint = c.Config.Entrypoint
		detail.WorkingDir = c.Config.WorkingDir
		detail.Labels = c.Config.Labels
	}

	detail.Mounts = make([]string, 0, len(c.Mounts))
	for _, m := range c.Mounts {
		detail.Mounts = append(detail.Mounts, fmt.Sprintf("%s -> %s (%s)", m.Source, m.Destination, m.Type))
	}

	if c.NetworkSettings != nil {
		for portProto, bindings := range c.NetworkSettings.Ports {
			if len(bindings) == 0 {
				detail.Ports = append(detail.Ports, PortMapping{
					PrivatePort: portProto.Num(),
					Type:        string(portProto.Proto()),
				})
				continue
			}
			for _, b := range bindings {
				var pub uint16
				if _, err := fmt.Sscanf(b.HostPort, "%d", &pub); err != nil {
					pub = 0
				}
				ip := ""
				if b.HostIP.IsValid() {
					ip = b.HostIP.String()
				}
				detail.Ports = append(detail.Ports, PortMapping{
					IP:          ip,
					PrivatePort: portProto.Num(),
					PublicPort:  pub,
					Type:        string(portProto.Proto()),
				})
			}
		}
	}

	var pretty bytes.Buffer
	if err := json.Indent(&pretty, res.Raw, "", "  "); err == nil {
		detail.RawJSON = pretty.String()
	} else {
		detail.RawJSON = string(res.Raw)
	}

	return detail, nil
}

func shortID(id string) string {
	id = strings.TrimPrefix(id, "sha256:")
	if len(id) > 12 {
		return id[:12]
	}
	return id
}
