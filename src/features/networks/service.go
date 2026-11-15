package networks

import (
	"context"
	"errors"
	"fmt"
	"net/netip"
	"strings"
	"time"

	"nimdock/src/docker"

	"github.com/moby/moby/api/types/network"
	"github.com/moby/moby/client"
)

// CreateNetworkRequest defines options for creating a Docker network.
type CreateNetworkRequest struct {
	Name       string            `json:"name"`
	Driver     string            `json:"driver"`
	Subnet     string            `json:"subnet"`
	Gateway    string            `json:"gateway"`
	Internal   bool              `json:"internal"`
	Attachable bool              `json:"attachable"`
	EnableIPv6 bool              `json:"enableIpv6"`
	Labels     map[string]string `json:"labels"`
}

// Network is the frontend-friendly summary of a Docker network.
type Network struct {
	ID         string `json:"id"`
	ShortID    string `json:"shortId"`
	Name       string `json:"name"`
	Driver     string `json:"driver"`
	Scope      string `json:"scope"`
	Internal   bool   `json:"internal"`
	Attachable bool   `json:"attachable"`
	EnableIPv4 bool   `json:"enableIpv4"`
	EnableIPv6 bool   `json:"enableIpv6"`
	Subnet     string `json:"subnet"`
	Gateway    string `json:"gateway"`
	Created    string `json:"created"`
}

// PruneResult summarizes networks removed by pruning.
type PruneResult struct {
	DeletedCount int `json:"deletedCount"`
}

// Service manages Docker network operations.
type Service struct {
	manager *docker.Manager
}

// NewService creates a networks feature service.
func NewService(manager *docker.Manager) *Service {
	return &Service{manager: manager}
}

// List returns all networks configured on the Docker host.
func (s *Service) List(ctx context.Context) ([]Network, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.NetworkList(reqCtx, client.NetworkListOptions{})
	if err != nil {
		return nil, err
	}

	out := make([]Network, 0, len(res.Items))
	for _, item := range res.Items {
		subnet := ""
		gateway := ""
		if len(item.IPAM.Config) > 0 {
			cfg := item.IPAM.Config[0]
			if cfg.Subnet.IsValid() {
				subnet = cfg.Subnet.String()
			}
			if cfg.Gateway.IsValid() {
				gateway = cfg.Gateway.String()
			}
		}

		created := ""
		if !item.Created.IsZero() {
			created = item.Created.Format(time.RFC3339)
		}

		out = append(out, Network{
			ID:         item.ID,
			ShortID:    shortID(item.ID),
			Name:       item.Name,
			Driver:     item.Driver,
			Scope:      item.Scope,
			Internal:   item.Internal,
			Attachable: item.Attachable,
			EnableIPv4: item.EnableIPv4,
			EnableIPv6: item.EnableIPv6,
			Subnet:     subnet,
			Gateway:    gateway,
			Created:    created,
		})
	}
	return out, nil
}

// Create creates a new Docker network with optional IPAM subnet/gateway and flags.
func (s *Service) Create(ctx context.Context, req CreateNetworkRequest) (string, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return "", errors.New("network name is required")
	}

	driver := strings.TrimSpace(req.Driver)
	if driver == "" {
		driver = "bridge"
	}

	opts := client.NetworkCreateOptions{
		Driver:     driver,
		Internal:   req.Internal,
		Attachable: req.Attachable,
		Labels:     req.Labels,
	}
	if req.EnableIPv6 {
		enableIPv6 := true
		opts.EnableIPv6 = &enableIPv6
	}

	subnetStr := strings.TrimSpace(req.Subnet)
	gatewayStr := strings.TrimSpace(req.Gateway)
	if gatewayStr != "" && subnetStr == "" {
		return "", errors.New("subnet is required when specifying a gateway")
	}
	if subnetStr != "" {
		prefix, err := netip.ParsePrefix(subnetStr)
		if err != nil {
			return "", fmt.Errorf("invalid subnet %q: %w", subnetStr, err)
		}
		ipamCfg := network.IPAMConfig{Subnet: prefix}
		if gatewayStr != "" {
			gw, err := netip.ParseAddr(gatewayStr)
			if err != nil {
				return "", fmt.Errorf("invalid gateway %q: %w", gatewayStr, err)
			}
			ipamCfg.Gateway = gw
		}
		opts.IPAM = &network.IPAM{Config: []network.IPAMConfig{ipamCfg}}
	}

	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	res, err := cli.NetworkCreate(reqCtx, name, opts)
	if err != nil {
		return "", err
	}
	return res.ID, nil
}

// Remove deletes a network by ID or name.
func (s *Service) Remove(ctx context.Context, id string) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	_, err = cli.NetworkRemove(reqCtx, id, client.NetworkRemoveOptions{})
	return err
}

// Prune removes unused networks.
func (s *Service) Prune(ctx context.Context) (PruneResult, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return PruneResult{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	res, err := cli.NetworkPrune(reqCtx, client.NetworkPruneOptions{})
	if err != nil {
		return PruneResult{}, err
	}

	return PruneResult{
		DeletedCount: len(res.Report.NetworksDeleted),
	}, nil
}

func shortID(id string) string {
	if len(id) > 12 {
		return id[:12]
	}
	return id
}
