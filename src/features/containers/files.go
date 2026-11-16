package containers

import (
	"archive/tar"
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"nimdock/src/docker"

	"github.com/moby/moby/api/pkg/stdcopy"
	"github.com/moby/moby/client"
)

const maxPreviewFileBytes = 512 * 1024

// FileEntry represents a directory entry inside a container filesystem.
type FileEntry struct {
	Name       string `json:"name"`
	Path       string `json:"path"`
	Kind       string `json:"kind"` // "folder" | "file" | "symlink"
	Size       int64  `json:"size"`
	Mode       string `json:"mode"`
	Owner      string `json:"owner"`
	ModifiedAt string `json:"modifiedAt"`
	LinkTarget string `json:"linkTarget,omitempty"`
}

// FileContent holds preview content and metadata for a container file.
type FileContent struct {
	Path      string `json:"path"`
	Name      string `json:"name"`
	Size      int64  `json:"size"`
	Content   string `json:"content"`
	Binary    bool   `json:"binary"`
	Truncated bool   `json:"truncated"`
}

// ListFiles returns immediate child entries for dirPath inside a container.
// Uses fast `ls -la` exec on running containers and falls back to Docker archive tar streaming for stopped/distroless containers.
func (s *Service) ListFiles(ctx context.Context, containerID string, dirPath string) ([]FileEntry, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	cleanDir := normalizeContainerPath(dirPath)

	entries, execErr := listFilesViaExec(ctx, cli, containerID, cleanDir)
	if execErr == nil {
		sortFileEntries(entries)
		return entries, nil
	}

	entries, archiveErr := listFilesViaArchive(ctx, cli, containerID, cleanDir)
	if archiveErr != nil {
		return nil, fmt.Errorf("failed to list %s: %w", cleanDir, archiveErr)
	}
	sortFileEntries(entries)
	return entries, nil
}

// ReadFile reads up to 512KB of a file inside a container via Docker's archive API.
func (s *Service) ReadFile(ctx context.Context, containerID string, filePath string) (FileContent, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return FileContent{}, err
	}

	cleanPath := normalizeContainerPath(filePath)
	if cleanPath == "/" {
		return FileContent{}, errors.New("cannot preview root directory")
	}

	reqCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	// Follow symlinks up to 3 hops so files like /etc/os-release preview seamlessly.
	targetPath := cleanPath
	for range 3 {
		res, copyErr := cli.CopyFromContainer(reqCtx, containerID, client.CopyFromContainerOptions{
			SourcePath: targetPath,
		})
		if copyErr != nil {
			return FileContent{}, copyErr
		}

		tr := tar.NewReader(res.Content)
		hdr, nextErr := tr.Next()
		if nextErr != nil {
			_ = res.Content.Close()
			return FileContent{}, nextErr
		}

		if hdr.Typeflag == tar.TypeSymlink && hdr.Linkname != "" {
			_ = res.Content.Close()
			if strings.HasPrefix(hdr.Linkname, "/") {
				targetPath = path.Clean(hdr.Linkname)
			} else {
				targetPath = path.Clean(path.Join(path.Dir(targetPath), hdr.Linkname))
			}
			continue
		}

		if hdr.Typeflag == tar.TypeDir {
			_ = res.Content.Close()
			return FileContent{}, errors.New("selected path is a directory")
		}

		limited := io.LimitReader(tr, maxPreviewFileBytes+1)
		data, readErr := io.ReadAll(limited)
		_ = res.Content.Close()
		if readErr != nil {
			return FileContent{}, readErr
		}

		truncated := len(data) > maxPreviewFileBytes || hdr.Size > maxPreviewFileBytes
		if len(data) > maxPreviewFileBytes {
			data = data[:maxPreviewFileBytes]
		}

		isBinary := bytes.IndexByte(data, 0) >= 0 || (!truncated && !utf8.Valid(data))
		content := ""
		if !isBinary {
			content = string(bytes.ToValidUTF8(data, []byte("\uFFFD")))
		}

		return FileContent{
			Path:      cleanPath,
			Name:      path.Base(cleanPath),
			Size:      hdr.Size,
			Content:   content,
			Binary:    isBinary,
			Truncated: truncated,
		}, nil
	}

	return FileContent{}, errors.New("too many symlink hops")
}

// ExportPath downloads a container file (raw) or directory (.tar archive) via a native save dialog.
func (s *Service) ExportPath(ctx context.Context, containerID string, containerPath string) (string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	cleanPath := normalizeContainerPath(containerPath)
	statCtx, cancelStat := context.WithTimeout(ctx, 10*time.Second)
	defer cancelStat()

	statRes, err := cli.ContainerStatPath(statCtx, containerID, client.ContainerStatPathOptions{
		Path: cleanPath,
	})
	if err != nil {
		return "", err
	}

	isDir := statRes.Stat.Mode.IsDir()
	baseName := path.Base(cleanPath)
	if cleanPath == "/" || baseName == "" || baseName == "." {
		baseName = "rootfs"
		isDir = true
	}

	defaultFilename := baseName
	if isDir {
		defaultFilename = baseName + ".tar"
	}

	savePath, err := docker.PickSaveFile("Export from Container", defaultFilename)
	if err != nil || savePath == "" {
		return "", err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()

	// Follow symlinks when exporting a single file.
	targetPath := cleanPath
	for range 3 {
		res, copyErr := cli.CopyFromContainer(reqCtx, containerID, client.CopyFromContainerOptions{
			SourcePath: targetPath,
		})
		if copyErr != nil {
			return "", copyErr
		}

		if isDir {
			saveErr := docker.SaveStreamToFile(savePath, res.Content)
			_ = res.Content.Close()
			if saveErr != nil {
				return "", saveErr
			}
			return savePath, nil
		}

		tr := tar.NewReader(res.Content)
		hdr, nextErr := tr.Next()
		if nextErr != nil {
			_ = res.Content.Close()
			return "", nextErr
		}

		if hdr.Typeflag == tar.TypeSymlink && hdr.Linkname != "" {
			_ = res.Content.Close()
			if strings.HasPrefix(hdr.Linkname, "/") {
				targetPath = path.Clean(hdr.Linkname)
			} else {
				targetPath = path.Clean(path.Join(path.Dir(targetPath), hdr.Linkname))
			}
			continue
		}

		if hdr.Typeflag == tar.TypeDir {
			// Symlink pointed to a directory; re-copy entire tar stream as archive.
			_ = res.Content.Close()
			isDir = true
			continue
		}

		saveErr := docker.SaveStreamToFile(savePath, tr)
		_ = res.Content.Close()
		if saveErr != nil {
			return "", saveErr
		}
		return savePath, nil
	}

	return "", errors.New("too many symlink hops while exporting")
}

// ImportToDir uploads selected local files or folders into destDir inside a container.
func (s *Service) ImportToDir(ctx context.Context, containerID string, destDir string) ([]string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	selected, err := docker.PickOpenFilesOrDirs("Import Files or Folders into Container")
	if err != nil || len(selected) == 0 {
		return nil, err
	}

	cleanDir := normalizeContainerPath(destDir)
	pr, pw := io.Pipe()

	imported := make([]string, 0, len(selected))
	for _, p := range selected {
		imported = append(imported, filepath.Base(p))
	}

	go func() {
		tw := tar.NewWriter(pw)
		writeErr := writeLocalPathsToTar(tw, selected)
		closeErr := tw.Close()
		if writeErr != nil {
			_ = pw.CloseWithError(writeErr)
			return
		}
		if closeErr != nil {
			_ = pw.CloseWithError(closeErr)
			return
		}
		_ = pw.Close()
	}()

	reqCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()

	_, copyErr := cli.CopyToContainer(reqCtx, containerID, client.CopyToContainerOptions{
		DestinationPath:           cleanDir,
		Content:                   pr,
		AllowOverwriteDirWithFile: true,
	})
	_ = pr.Close()
	if copyErr != nil {
		return nil, copyErr
	}
	return imported, nil
}

// ExportArchive exports a container's entire filesystem as a .tar archive via native save dialog.
func (s *Service) ExportArchive(ctx context.Context, containerID string, defaultName string) (string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	filename := docker.SanitizeFilename(defaultName, "container") + ".tar"
	savePath, err := docker.PickSaveFile("Export Container Filesystem", filename)
	if err != nil || savePath == "" {
		return "", err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	stream, err := cli.ContainerExport(reqCtx, containerID, client.ContainerExportOptions{})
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

func writeLocalPathsToTar(tw *tar.Writer, localPaths []string) error {
	for _, root := range localPaths {
		baseParent := filepath.Dir(root)
		walkErr := filepath.WalkDir(root, func(curr string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			info, infoErr := d.Info()
			if infoErr != nil {
				return infoErr
			}

			rel, relErr := filepath.Rel(baseParent, curr)
			if relErr != nil {
				return relErr
			}
			tarName := filepath.ToSlash(rel)

			linkTarget := ""
			if info.Mode()&os.ModeSymlink != 0 {
				resolved, readErr := os.Readlink(curr)
				if readErr == nil {
					linkTarget = resolved
				}
			}

			hdr, hdrErr := tar.FileInfoHeader(info, linkTarget)
			if hdrErr != nil {
				return hdrErr
			}
			hdr.Name = tarName
			if info.IsDir() && !strings.HasSuffix(hdr.Name, "/") {
				hdr.Name += "/"
			}

			if err := tw.WriteHeader(hdr); err != nil {
				return err
			}
			if !info.Mode().IsRegular() {
				return nil
			}

			f, openErr := os.Open(curr)
			if openErr != nil {
				return openErr
			}
			_, copyErr := io.Copy(tw, f)
			_ = f.Close()
			return copyErr
		})
		if walkErr != nil {
			return walkErr
		}
	}
	return nil
}

func normalizeContainerPath(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "/"
	}
	cleaned := path.Clean("/" + strings.TrimPrefix(trimmed, "/"))
	if cleaned == "." {
		return "/"
	}
	return cleaned
}

func listFilesViaExec(ctx context.Context, cli *client.Client, containerID string, cleanDir string) ([]FileEntry, error) {
	reqCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()

	// Trailing slash dereferences symlink directories like /bin -> usr/bin.
	target := cleanDir
	if target != "/" {
		target += "/"
	}

	execRes, err := cli.ExecCreate(reqCtx, containerID, client.ExecCreateOptions{
		AttachStdout: true,
		AttachStderr: true,
		Cmd:          []string{"ls", "-la", target},
	})
	if err != nil {
		return nil, err
	}

	hijack, err := cli.ExecAttach(reqCtx, execRes.ID, client.ExecAttachOptions{})
	if err != nil {
		return nil, err
	}
	defer hijack.Close()

	var stdoutBuf, stderrBuf bytes.Buffer
	if _, err := stdcopy.StdCopy(&stdoutBuf, &stderrBuf, hijack.Reader); err != nil {
		return nil, err
	}

	inspectRes, err := cli.ExecInspect(reqCtx, execRes.ID, client.ExecInspectOptions{})
	if err == nil && inspectRes.ExitCode != 0 {
		errMsg := strings.TrimSpace(stderrBuf.String())
		if errMsg == "" {
			errMsg = fmt.Sprintf("ls exited with code %d", inspectRes.ExitCode)
		}
		return nil, errors.New(errMsg)
	}

	entries := make([]FileEntry, 0, 32)
	scanner := bufio.NewScanner(&stdoutBuf)
	for scanner.Scan() {
		entry, ok := parseLsLine(scanner.Text(), cleanDir)
		if ok {
			entries = append(entries, entry)
		}
	}
	return entries, scanner.Err()
}

func parseLsLine(line string, parentDir string) (FileEntry, bool) {
	trimmed := strings.TrimSpace(line)
	if trimmed == "" || strings.HasPrefix(trimmed, "total ") {
		return FileEntry{}, false
	}

	fields := strings.Fields(trimmed)
	if len(fields) < 8 {
		return FileEntry{}, false
	}

	perms := fields[0]
	if len(perms) < 9 || !strings.ContainsRune("dlcbps-", rune(perms[0])) {
		return FileEntry{}, false
	}

	kind := "file"
	switch perms[0] {
	case 'd':
		kind = "folder"
	case 'l':
		kind = "symlink"
	}

	owner := fields[2]
	if len(fields) > 3 {
		owner = fields[2] + ":" + fields[3]
	}

	// Device nodes in /dev have "major, minor" columns before the timestamp.
	var size int64
	dateIdx := 5
	if strings.HasSuffix(fields[4], ",") && len(fields) >= 9 {
		dateIdx = 6
	} else if parsed, err := strconv.ParseInt(fields[4], 10, 64); err == nil {
		size = parsed
	}

	nameIdx := dateIdx + 3
	if len(fields) <= nameIdx {
		return FileEntry{}, false
	}

	modifiedAt := strings.Join(fields[dateIdx:nameIdx], " ")
	rawName := sliceAfterField(trimmed, nameIdx)
	if rawName == "" {
		rawName = strings.Join(fields[nameIdx:], " ")
	}

	name := rawName
	linkTarget := ""
	if kind == "symlink" {
		if before, after, found := strings.Cut(rawName, " -> "); found {
			name = strings.TrimSpace(before)
			linkTarget = strings.TrimSpace(after)
		}
	}

	if name == "" || name == "." || name == ".." {
		return FileEntry{}, false
	}

	fullPath := path.Join(parentDir, name)
	return FileEntry{
		Name:       name,
		Path:       fullPath,
		Kind:       kind,
		Size:       size,
		Mode:       perms,
		Owner:      owner,
		ModifiedAt: modifiedAt,
		LinkTarget: linkTarget,
	}, true
}

func sliceAfterField(line string, fieldIndex int) string {
	inSpace := true
	field := -1
	for i := 0; i < len(line); i++ {
		isSpace := line[i] == ' ' || line[i] == '\t'
		if isSpace {
			inSpace = true
			continue
		}
		if inSpace {
			field++
			inSpace = false
			if field == fieldIndex {
				return strings.TrimSpace(line[i:])
			}
		}
	}
	return ""
}

func listFilesViaArchive(ctx context.Context, cli *client.Client, containerID string, cleanDir string) ([]FileEntry, error) {
	reqCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	sourcePath := cleanDir
	if sourcePath != "/" {
		sourcePath += "/."
	}

	res, err := cli.CopyFromContainer(reqCtx, containerID, client.CopyFromContainerOptions{
		SourcePath: sourcePath,
	})
	if err != nil {
		return nil, err
	}
	defer func() {
		_ = res.Content.Close()
	}()

	rootPrefix := ""
	if cleanDir != "/" {
		rootPrefix = path.Base(cleanDir) + "/"
	}

	entries := make([]FileEntry, 0, 32)
	seen := make(map[string]struct{})
	tr := tar.NewReader(res.Content)

	for {
		if ctxErr := reqCtx.Err(); ctxErr != nil {
			if len(entries) > 0 {
				return entries, nil
			}
			return nil, errors.New("timed out reading archive from stopped container — try inspecting a specific subpath or starting the container")
		}

		hdr, nextErr := tr.Next()
		if nextErr == io.EOF {
			break
		}
		if nextErr != nil {
			return nil, nextErr
		}

		rel := strings.TrimPrefix(hdr.Name, "./")
		rel = strings.TrimPrefix(rel, "/")
		if rootPrefix != "" {
			if !strings.HasPrefix(rel, rootPrefix) {
				continue
			}
			rel = strings.TrimPrefix(rel, rootPrefix)
		}
		rel = strings.TrimSuffix(rel, "/")
		if rel == "" || rel == "." || strings.Contains(rel, "/") {
			continue
		}
		if _, dup := seen[rel]; dup {
			continue
		}
		seen[rel] = struct{}{}

		kind := "file"
		switch hdr.Typeflag {
		case tar.TypeDir:
			kind = "folder"
		case tar.TypeSymlink:
			kind = "symlink"
		}

		owner := hdr.Uname
		if owner == "" {
			owner = strconv.Itoa(hdr.Uid)
		}
		if hdr.Gname != "" {
			owner += ":" + hdr.Gname
		} else {
			owner += ":" + strconv.Itoa(hdr.Gid)
		}

		entries = append(entries, FileEntry{
			Name:       rel,
			Path:       path.Join(cleanDir, rel),
			Kind:       kind,
			Size:       hdr.Size,
			Mode:       hdr.FileInfo().Mode().String(),
			Owner:      owner,
			ModifiedAt: hdr.ModTime.Format("Jan 02 15:04"),
			LinkTarget: hdr.Linkname,
		})
	}

	return entries, nil
}

func sortFileEntries(entries []FileEntry) {
	kindRank := func(kind string) int {
		switch kind {
		case "folder":
			return 0
		case "symlink":
			return 1
		default:
			return 2
		}
	}

	sort.Slice(entries, func(i, j int) bool {
		ri, rj := kindRank(entries[i].Kind), kindRank(entries[j].Kind)
		if ri != rj {
			return ri < rj
		}
		return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name)
	})
}
