package images

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"nimdock/src/docker"

	"github.com/moby/moby/client"
)

// Image is the frontend-friendly summary of a Docker image.
type Image struct {
	ID          string   `json:"id"`
	ShortID     string   `json:"shortId"`
	RepoTags    []string `json:"repoTags"`
	RepoDigests []string `json:"repoDigests"`
	Size        int64    `json:"size"`
	SharedSize  int64    `json:"sharedSize"`
	Containers  int64    `json:"containers"`
	Created     int64    `json:"created"`
}

// HistoryLayer describes a single build step/layer in an image's history.
type HistoryLayer struct {
	ID          string   `json:"id"`
	ShortID     string   `json:"shortId"`
	Created     int64    `json:"created"`
	CreatedBy   string   `json:"createdBy"`
	Instruction string   `json:"instruction"`
	Size        int64    `json:"size"`
	Comment     string   `json:"comment"`
	Tags        []string `json:"tags"`
}

// ImageDetail holds inspection metadata for a single image.
type ImageDetail struct {
	ID           string            `json:"id"`
	RepoTags     []string          `json:"repoTags"`
	RepoDigests  []string          `json:"repoDigests"`
	Architecture string            `json:"architecture"`
	OS           string            `json:"os"`
	Author       string            `json:"author"`
	Created      string            `json:"created"`
	Size         int64             `json:"size"`
	WorkingDir   string            `json:"workingDir"`
	Cmd          []string          `json:"cmd"`
	Entrypoint   []string          `json:"entrypoint"`
	Env          []string          `json:"env"`
	ExposedPorts []string          `json:"exposedPorts"`
	Labels       map[string]string `json:"labels"`
	RawJSON      string            `json:"rawJson"`
}

// PruneResult summarizes space reclaimed by pruning unused images.
type PruneResult struct {
	DeletedCount   int    `json:"deletedCount"`
	SpaceReclaimed uint64 `json:"spaceReclaimed"`
}

// Service manages Docker image operations.
type Service struct {
	manager *docker.Manager
}

// NewService creates an images feature service.
func NewService(manager *docker.Manager) *Service {
	return &Service{manager: manager}
}

// List returns all locally stored images.
func (s *Service) List(ctx context.Context) ([]Image, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.ImageList(reqCtx, client.ImageListOptions{})
	if err != nil {
		return nil, err
	}

	out := make([]Image, 0, len(res.Items))
	for _, item := range res.Items {
		out = append(out, Image{
			ID:          item.ID,
			ShortID:     shortID(item.ID),
			RepoTags:    item.RepoTags,
			RepoDigests: item.RepoDigests,
			Size:        item.Size,
			SharedSize:  item.SharedSize,
			Containers:  item.Containers,
			Created:     item.Created,
		})
	}
	return out, nil
}

// History returns the build history and layers of an image.
func (s *Service) History(ctx context.Context, id string) ([]HistoryLayer, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	res, err := cli.ImageHistory(reqCtx, id)
	if err != nil {
		return nil, err
	}

	out := make([]HistoryLayer, 0, len(res.Items))
	for _, item := range res.Items {
		layerShort := "<missing>"
		if item.ID != "" && item.ID != "<missing>" {
			layerShort = shortID(item.ID)
		}
		out = append(out, HistoryLayer{
			ID:          item.ID,
			ShortID:     layerShort,
			Created:     item.Created,
			CreatedBy:   item.CreatedBy,
			Instruction: cleanInstruction(item.CreatedBy),
			Size:        item.Size,
			Comment:     item.Comment,
			Tags:        item.Tags,
		})
	}
	return out, nil
}

// Inspect returns detailed configuration and raw JSON for an image.
func (s *Service) Inspect(ctx context.Context, id string) (ImageDetail, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return ImageDetail{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	var raw bytes.Buffer
	res, err := cli.ImageInspect(reqCtx, id, client.ImageInspectWithRawResponse(&raw))
	if err != nil {
		return ImageDetail{}, err
	}

	detail := ImageDetail{
		ID:           res.ID,
		RepoTags:     res.RepoTags,
		RepoDigests:  res.RepoDigests,
		Architecture: res.Architecture,
		OS:           res.Os,
		Author:       res.Author,
		Created:      res.Created,
		Size:         res.Size,
	}

	if res.Config != nil {
		detail.WorkingDir = res.Config.WorkingDir
		detail.Cmd = res.Config.Cmd
		detail.Entrypoint = res.Config.Entrypoint
		detail.Env = res.Config.Env
		detail.Labels = res.Config.Labels
		for port := range res.Config.ExposedPorts {
			detail.ExposedPorts = append(detail.ExposedPorts, port)
		}
	}

	var pretty bytes.Buffer
	if err := json.Indent(&pretty, raw.Bytes(), "", "  "); err == nil {
		detail.RawJSON = pretty.String()
	} else {
		detail.RawJSON = raw.String()
	}

	return detail, nil
}

// Pull downloads an image from a registry (e.g., "nginx:latest").
func (s *Service) Pull(ctx context.Context, imageRef string) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	ref := strings.TrimSpace(imageRef)
	if ref == "" {
		return nil
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	resp, err := cli.ImagePull(reqCtx, ref, client.ImagePullOptions{})
	if err != nil {
		return err
	}
	defer func() {
		_ = resp.Close()
	}()

	return resp.Wait(reqCtx)
}

// Remove deletes an image by ID or tag.
func (s *Service) Remove(ctx context.Context, id string, force bool) error {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	_, err = cli.ImageRemove(reqCtx, id, client.ImageRemoveOptions{
		Force:         force,
		PruneChildren: true,
	})
	return err
}

// Prune removes unused dangling images.
func (s *Service) Prune(ctx context.Context) (PruneResult, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return PruneResult{}, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()

	res, err := cli.ImagePrune(reqCtx, client.ImagePruneOptions{})
	if err != nil {
		return PruneResult{}, err
	}

	return PruneResult{
		DeletedCount:   len(res.Report.ImagesDeleted),
		SpaceReclaimed: res.Report.SpaceReclaimed,
	}, nil
}

// ExportImage saves an image as a portable .tar archive using a native save dialog.
func (s *Service) ExportImage(ctx context.Context, id string, defaultName string) (string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	filename := docker.SanitizeFilename(defaultName, shortID(id)) + ".tar"
	savePath, err := docker.PickSaveFile("Export Docker Image", filename)
	if err != nil || savePath == "" {
		return "", err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	stream, err := cli.ImageSave(reqCtx, []string{id})
	if err != nil {
		return "", err
	}
	defer func() {
		_ = stream.Close()
	}()

	if err := docker.SaveStreamToFile(savePath, stream); err != nil {
		return "", err
	}
	return savePath, nil
}

// ImportImage loads an image from a local .tar archive using a native open dialog.
func (s *Service) ImportImage(ctx context.Context) (string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	archivePath, err := docker.PickOpenArchive("Import Docker Image (.tar)")
	if err != nil || archivePath == "" {
		return "", err
	}

	f, err := os.Open(archivePath)
	if err != nil {
		return "", err
	}
	defer func() {
		_ = f.Close()
	}()

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	res, err := cli.ImageLoad(reqCtx, f)
	if err != nil {
		return "", err
	}
	defer func() {
		_ = res.Close()
	}()

	var summary string
	scanner := bufio.NewScanner(res)
	for scanner.Scan() {
		var msg struct {
			Stream string `json:"stream"`
			Error  string `json:"error"`
		}
		if jsonErr := json.Unmarshal(scanner.Bytes(), &msg); jsonErr == nil {
			if msg.Error != "" {
				return "", errors.New(strings.TrimSpace(msg.Error))
			}
			if trimmed := strings.TrimSpace(msg.Stream); trimmed != "" {
				summary = trimmed
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return "", err
	}
	if summary != "" {
		return summary, nil
	}
	return "Loaded " + filepath.Base(archivePath), nil
}

func cleanInstruction(cmd string) string {
	const nopPrefix = "/bin/sh -c #(nop) "
	const shPrefix = "/bin/sh -c "
	if strings.HasPrefix(cmd, nopPrefix) {
		return strings.TrimSpace(strings.TrimPrefix(cmd, nopPrefix))
	}
	if strings.HasPrefix(cmd, shPrefix) {
		return strings.TrimSpace(strings.TrimPrefix(cmd, shPrefix))
	}
	return strings.TrimSpace(cmd)
}

func shortID(id string) string {
	id = strings.TrimPrefix(id, "sha256:")
	if len(id) > 12 {
		return id[:12]
	}
	return id
}
