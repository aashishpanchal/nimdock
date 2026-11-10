package docker

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// HostProfile defines a user-saved Docker daemon endpoint.
type HostProfile struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Host      string `json:"host"`
	CreatedAt string `json:"createdAt"`
}

type hostStoreData struct {
	ActiveHost string        `json:"activeHost"`
	Profiles   []HostProfile `json:"profiles"`
}

func defaultHostStorePath() (string, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(cfgDir, "nimdock", "hosts.json"), nil
}

func loadHostStore(path string) hostStoreData {
	if path == "" {
		return hostStoreData{}
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return hostStoreData{}
	}
	var data hostStoreData
	if err := json.Unmarshal(raw, &data); err != nil {
		return hostStoreData{}
	}
	if data.Profiles == nil {
		data.Profiles = []HostProfile{}
	}
	return data
}

func saveHostStore(path string, data hostStoreData) error {
	if path == "" {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	payload, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, payload, 0o600)
}

func validateHostURI(host string) (string, error) {
	trimmed := strings.TrimSpace(host)
	if trimmed == "" {
		return "", errors.New("host URI is required")
	}
	if !strings.HasPrefix(trimmed, "unix://") &&
		!strings.HasPrefix(trimmed, "tcp://") &&
		!strings.HasPrefix(trimmed, "ssh://") {
		return "", errors.New("host URI must start with unix://, tcp://, or ssh://")
	}
	return trimmed, nil
}

func generateProfileID() string {
	var buf [6]byte
	if _, err := rand.Read(buf[:]); err == nil {
		return hex.EncodeToString(buf[:])
	}
	return time.Now().UTC().Format("20060102150405.000")
}

func upsertProfile(profiles []HostProfile, name string, host string) ([]HostProfile, error) {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return nil, errors.New("profile name is required")
	}
	cleanHost, err := validateHostURI(host)
	if err != nil {
		return nil, err
	}

	out := make([]HostProfile, len(profiles), len(profiles)+1)
	copy(out, profiles)

	for i := range out {
		if strings.EqualFold(out[i].Host, cleanHost) {
			out[i].Name = cleanName
			out[i].Host = cleanHost
			return out, nil
		}
	}

	out = append(out, HostProfile{
		ID:        generateProfileID(),
		Name:      cleanName,
		Host:      cleanHost,
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
	})
	return out, nil
}

func removeProfile(profiles []HostProfile, id string) []HostProfile {
	out := make([]HostProfile, 0, len(profiles))
	for _, p := range profiles {
		if p.ID != id {
			out = append(out, p)
		}
	}
	return out
}
