package docker

import (
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func attachCurrentWindow[T interface{ AttachToWindow(application.Window) T }](dlg T) T {
	if app := application.Get(); app != nil {
		if win := app.Window.Current(); win != nil {
			return dlg.AttachToWindow(win)
		}
	}
	return dlg
}

// PickSaveFile opens a native Save dialog and returns "" if the user cancels.
func PickSaveFile(title string, filename string) (string, error) {
	app := application.Get()
	if app == nil {
		return "", nil
	}

	dlg := attachCurrentWindow(app.Dialog.SaveFile())
	if title != "" {
		dlg.SetMessage(title)
	}
	if filename != "" {
		dlg.SetFilename(filename)
	}
	dlg.CanCreateDirectories(true)
	return dlg.PromptForSingleSelection()
}

// PickOpenArchive opens a native Open dialog for selecting a tar archive and returns "" on cancel.
func PickOpenArchive(title string) (string, error) {
	app := application.Get()
	if app == nil {
		return "", nil
	}

	dlg := attachCurrentWindow(app.Dialog.OpenFile())
	if title != "" {
		dlg.SetTitle(title)
	}
	dlg.CanChooseFiles(true)
	dlg.CanChooseDirectories(false)
	dlg.AddFilter("Docker Archive (*.tar, *.tar.gz, *.tgz)", "*.tar;*.tar.gz;*.tgz")
	dlg.AllowsOtherFileTypes(true)
	return dlg.PromptForSingleSelection()
}

// PickOpenFilesOrDirs opens a native Open dialog allowing multiple files or folders for upload.
func PickOpenFilesOrDirs(title string) ([]string, error) {
	app := application.Get()
	if app == nil {
		return nil, nil
	}

	dlg := attachCurrentWindow(app.Dialog.OpenFile())
	if title != "" {
		dlg.SetTitle(title)
	}
	dlg.CanChooseFiles(true)
	dlg.CanChooseDirectories(true)
	dlg.AllowsOtherFileTypes(true)
	return dlg.PromptForMultipleSelection()
}

// SaveStreamToFile writes r to savePath and removes any partial file on copy error.
func SaveStreamToFile(savePath string, r io.Reader) error {
	f, err := os.Create(savePath)
	if err != nil {
		return err
	}

	if _, copyErr := io.Copy(f, r); copyErr != nil {
		_ = f.Close()
		_ = os.Remove(savePath)
		return copyErr
	}
	return f.Close()
}

// SanitizeFilename converts a container or image reference into a safe archive filename.
func SanitizeFilename(raw string, fallback string) string {
	cleaned := strings.TrimSpace(raw)
	if cleaned == "" {
		cleaned = fallback
	}
	replacer := strings.NewReplacer("/", "-", ":", "-", "\\", "-", " ", "_")
	out := replacer.Replace(cleaned)
	out = strings.Trim(out, ".-_")
	if out == "" {
		out = fallback
	}
	return filepath.Base(out)
}
