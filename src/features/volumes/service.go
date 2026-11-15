package volumes

import (
	"context"
	"errors"
	"strings"
	"time"

	"nimdock/src/docker"

	"github.com/moby/moby/api/types/volume"
	"github.com/moby/moby/client"
)

// CreateVolumeRequest defines options for creating a persistent Docker volume.
type CreateVolumeRequest struct {
	Name       string            `json:"name"`
	Driver     string            `json:"driver"`
	DriverOpts map[string]string `json:"driverOpts"`
	Labels     map[string]string `json:"labels"`
}

// Volume is the frontend-friendly summary of a Docker volume.
type Volume struct {
	Name       string            `json:"name"`
	Driver     string            `json:"driver"`
	Mountpoint string            `json:"mountpoint"`
	Scope      string            `json:"scope"`
	CreatedAt  string            `json:"createdAt"`
	Labels     map[string]string `json:"labels"`
}

// PruneResult summarizes space reclaimed by pruning unused volumes.
type PruneResult struct {
	DeletedCount   int    `json:"deletedCount"`
	SpaceReclaimed uint64 `json:"spaceReclaimed"`
}

// Service manages Docker volume operations.
type Service struct {
	manager *docker.Manager
}

// NewService creates a volumes feature service.
func NewService(manager *docker.Manager) *Service {
	return &Service{manager: manager}
}

// List returns all volumes configured on the Docker host.
func (s *Service) List(ctx context.Context) ([]Volume, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.VolumeList(reqCtx, client.VolumeListOptions{})
	if err != nil {
		return nil, err
	}

	out := make([]Volume, 0, len(res.Items))
	for _, item := range res.Items {
		out = append(out, mapVolume(item))
	}
	return out, nil
}

// Create creates a new Docker volume with optional driver, options, and labels.
func (s *Service) Create(ctx context.Context, req CreateVolumeRequest) (Volume, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return Volume{}, errors.New("volume name is required")
	}

	cli, err := s.manager.Client(ctx)
	if err != nil {
		return Volume{}, err
	}

	driver := strings.TrimSpace(req.Driver)
	if driver == "" {
		driver = "local"
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	res, err := cli.VolumeCreate(reqCtx, client.VolumeCreateOptions{
		Name:       name,
		Driver:     driver,
		DriverOpts: req.DriverOpts,
		Labels:     req.Labels,
	})
	if err != nil {
		return Volume{}, err
	}
	return mapVolume(res.Volume), nil
}

func mapVolume(item volume.Volume) Volume {
	return Volume{
		Name:       item.Name,
		Driver:     item.Driver,
		Mountpoint: item.Mountpoint,
		Scope:      item.Scope,
		CreatedAt:  item.CreatedAt,
		Labels:     item.Labels,
	}
}

// Remove deletes a volume by name.
func (s *Service) Remove(ctx context.Context, name string, force bool) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	_, err = cli.VolumeRemove(reqCtx, name, client.VolumeRemoveOptions{Force: force})
	return err
}

// Prune removes unused anonymous volumes.
func (s *Service) Prune(ctx context.Context) (PruneResult, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return PruneResult{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()

	res, err := cli.VolumePrune(reqCtx, client.VolumePruneOptions{})
	if err != nil {
		return PruneResult{}, err
	}

	return PruneResult{
		DeletedCount:   len(res.Report.VolumesDeleted),
		SpaceReclaimed: res.Report.SpaceReclaimed,
	}, nil
}
