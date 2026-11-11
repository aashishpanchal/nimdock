package system

import (
	"context"
	"time"

	"nimdock/src/docker"

	"github.com/moby/moby/client"
)

// Overview summarizes the connected Docker daemon and host resources.
type Overview struct {
	Connected         bool   `json:"connected"`
	Host              string `json:"host"`
	Name              string `json:"name"`
	Platform          string `json:"platform"`
	ServerVersion     string `json:"serverVersion"`
	APIVersion        string `json:"apiVersion"`
	OperatingSystem   string `json:"operatingSystem"`
	OSType            string `json:"osType"`
	Architecture      string `json:"architecture"`
	KernelVersion     string `json:"kernelVersion"`
	NCPU              int    `json:"ncpu"`
	MemTotal          int64  `json:"memTotal"`
	Containers        int    `json:"containers"`
	ContainersRunning int    `json:"containersRunning"`
	ContainersPaused  int    `json:"containersPaused"`
	ContainersStopped int    `json:"containersStopped"`
	Images            int    `json:"images"`
	StorageDriver     string `json:"storageDriver"`
	DockerRootDir     string `json:"dockerRootDir"`
}

// Service exposes Docker daemon status and host overview operations to the frontend.
type Service struct {
	manager *docker.Manager
}

// NewService creates a system feature service.
func NewService(manager *docker.Manager) *Service {
	return &Service{manager: manager}
}

// Status checks and returns the current Docker daemon connection status.
func (s *Service) Status(ctx context.Context) docker.ConnectionStatus {
	return s.manager.Status(ctx)
}

// Reconnect attempts to connect to the provided host (or auto-discovers if empty).
func (s *Service) Reconnect(ctx context.Context, host string) docker.ConnectionStatus {
	return s.manager.ReconnectStatus(ctx, host)
}

// SaveHostProfile saves or updates a named Docker host profile.
func (s *Service) SaveHostProfile(_ context.Context, name string, host string) (docker.ConnectionStatus, error) {
	return s.manager.SaveHostProfile(name, host)
}

// DeleteHostProfile removes a saved Docker host profile by ID.
func (s *Service) DeleteHostProfile(_ context.Context, id string) (docker.ConnectionStatus, error) {
	return s.manager.DeleteHostProfile(id)
}

// Overview returns engine version, resource capacity, and container/image counts.
func (s *Service) Overview(ctx context.Context) (Overview, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return Overview{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	infoRes, err := cli.Info(reqCtx, client.InfoOptions{})
	if err != nil {
		return Overview{}, err
	}

	verRes, err := cli.ServerVersion(reqCtx, client.ServerVersionOptions{})
	if err != nil {
		return Overview{}, err
	}

	status := s.manager.Snapshot()
	info := infoRes.Info

	return Overview{
		Connected:         true,
		Host:              status.Host,
		Name:              info.Name,
		Platform:          verRes.Platform.Name,
		ServerVersion:     info.ServerVersion,
		APIVersion:        verRes.APIVersion,
		OperatingSystem:   info.OperatingSystem,
		OSType:            info.OSType,
		Architecture:      info.Architecture,
		KernelVersion:     info.KernelVersion,
		NCPU:              info.NCPU,
		MemTotal:          info.MemTotal,
		Containers:        info.Containers,
		ContainersRunning: info.ContainersRunning,
		ContainersPaused:  info.ContainersPaused,
		ContainersStopped: info.ContainersStopped,
		Images:            info.Images,
		StorageDriver:     info.Driver,
		DockerRootDir:     info.DockerRootDir,
	}, nil
}
