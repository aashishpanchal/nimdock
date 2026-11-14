package containers

import (
	"bufio"
	"bytes"
	"context"
	"fmt"
	"io"
	"strings"
	"sync"
	"time"

	"github.com/moby/moby/api/pkg/stdcopy"
	"github.com/moby/moby/client"
)

// LogEntry represents a single stdout/stderr log line from a container.
type LogEntry struct {
	Stream  string `json:"stream"`
	Message string `json:"message"`
}

// Logs fetches a snapshot tail of structured stdout and stderr log lines for a container.
func (s *Service) Logs(ctx context.Context, id string, tail string) ([]LogEntry, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return nil, err
	}

	if tail == "" {
		tail = "300"
	}

	reqCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	inspectRes, err := cli.ContainerInspect(reqCtx, id, client.ContainerInspectOptions{})
	if err != nil {
		return nil, err
	}

	stream, err := cli.ContainerLogs(reqCtx, id, client.ContainerLogsOptions{
		ShowStdout: true,
		ShowStderr: true,
		Timestamps: true,
		Tail:       tail,
	})
	if err != nil {
		return nil, err
	}
	defer func() {
		_ = stream.Close()
	}()

	var entries []LogEntry
	var mu sync.Mutex
	appendLine := func(streamName, line string) {
		mu.Lock()
		entries = append(entries, LogEntry{
			Stream:  streamName,
			Message: line,
		})
		mu.Unlock()
	}

	isTTY := inspectRes.Container.Config != nil && inspectRes.Container.Config.Tty
	if err := readLogsInto(io.LimitReader(stream, 2<<20), isTTY, appendLine); err != nil {
		return nil, err
	}
	return entries, nil
}

// StartLogStream starts a live-following log stream and emits batched LogEntry slices via Wails events.
func (s *Service) StartLogStream(ctx context.Context, id string, tail string) (string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	if tail == "" {
		tail = "300"
	}

	inspectCtx, cancelInspect := context.WithTimeout(ctx, 5*time.Second)
	inspectRes, err := cli.ContainerInspect(inspectCtx, id, client.ContainerInspectOptions{})
	cancelInspect()
	if err != nil {
		return "", err
	}

	streamCtx, cancelStream := context.WithCancel(context.Background())
	stream, err := cli.ContainerLogs(streamCtx, id, client.ContainerLogsOptions{
		ShowStdout: true,
		ShowStderr: true,
		Timestamps: true,
		Follow:     true,
		Tail:       tail,
	})
	if err != nil {
		cancelStream()
		return "", err
	}

	streamID := fmt.Sprintf("logs-%d", s.logSeq.Add(1))
	s.logMu.Lock()
	s.logStreams[streamID] = cancelStream
	s.logMu.Unlock()

	isTTY := inspectRes.Container.Config != nil && inspectRes.Container.Config.Tty
	go s.runLogStream(streamCtx, streamID, stream, isTTY)

	return streamID, nil
}

// StopLogStream cancels an active container log stream.
func (s *Service) StopLogStream(streamID string) {
	s.logMu.Lock()
	cancel, ok := s.logStreams[streamID]
	if ok {
		delete(s.logStreams, streamID)
	}
	s.logMu.Unlock()

	if ok {
		cancel()
	}
}

// CloseLogStreams cancels all active log streams on application exit.
func (s *Service) CloseLogStreams() {
	s.logMu.Lock()
	cancels := make([]context.CancelFunc, 0, len(s.logStreams))
	for id, cancel := range s.logStreams {
		cancels = append(cancels, cancel)
		delete(s.logStreams, id)
	}
	s.logMu.Unlock()

	for _, cancel := range cancels {
		cancel()
	}
}

func (s *Service) emitLogEvent(name string, data ...any) {
	if s.emitter != nil && s.emitter.Emit != nil {
		s.emitter.Emit(name, data...)
	}
}

func (s *Service) runLogStream(
	ctx context.Context,
	streamID string,
	stream io.ReadCloser,
	isTTY bool,
) {
	ch := make(chan LogEntry, 256)
	done := make(chan struct{})

	go func() {
		defer close(done)
		defer func() {
			_ = stream.Close()
		}()
		_ = readLogsInto(stream, isTTY, func(streamName, line string) {
			select {
			case ch <- LogEntry{Stream: streamName, Message: line}:
			case <-ctx.Done():
			}
		})
	}()

	ticker := time.NewTicker(50 * time.Millisecond)
	defer func() {
		ticker.Stop()
		s.StopLogStream(streamID)
		s.emitLogEvent("logs:end:"+streamID, true)
	}()

	batch := make([]LogEntry, 0, 64)
	flush := func() {
		if len(batch) == 0 {
			return
		}
		out := make([]LogEntry, len(batch))
		copy(out, batch)
		batch = batch[:0]
		s.emitLogEvent("logs:batch:"+streamID, out)
	}

	for {
		select {
		case <-ctx.Done():
			return
		case entry := <-ch:
			batch = append(batch, entry)
			if len(batch) >= 100 {
				flush()
			}
		case <-ticker.C:
			flush()
		case <-done:
			for {
				select {
				case entry := <-ch:
					batch = append(batch, entry)
					if len(batch) >= 100 {
						flush()
					}
				default:
					flush()
					return
				}
			}
		}
	}
}

func readLogsInto(
	r io.Reader,
	isTTY bool,
	onLine func(streamName, line string),
) error {
	if isTTY {
		scanner := bufio.NewScanner(r)
		scanner.Buffer(make([]byte, 64*1024), 1024*1024)
		for scanner.Scan() {
			line := strings.TrimSuffix(scanner.Text(), "\r")
			onLine("stdout", line)
		}
		return scanner.Err()
	}

	stdoutW := newLineEmitterWriter("stdout", onLine)
	stderrW := newLineEmitterWriter("stderr", onLine)
	_, err := stdcopy.StdCopy(stdoutW, stderrW, r)
	stdoutW.Flush()
	stderrW.Flush()
	return err
}

type lineEmitterWriter struct {
	stream string
	onLine func(streamName, line string)
	buf    bytes.Buffer
}

func newLineEmitterWriter(stream string, onLine func(streamName, line string)) *lineEmitterWriter {
	return &lineEmitterWriter{
		stream: stream,
		onLine: onLine,
	}
}

func (w *lineEmitterWriter) Write(p []byte) (int, error) {
	n := len(p)
	for len(p) > 0 {
		idx := bytes.IndexByte(p, '\n')
		if idx < 0 {
			w.buf.Write(p)
			break
		}
		w.buf.Write(p[:idx])
		line := strings.TrimSuffix(w.buf.String(), "\r")
		w.buf.Reset()
		w.onLine(w.stream, line)
		p = p[idx+1:]
	}
	return n, nil
}

func (w *lineEmitterWriter) Flush() {
	if w.buf.Len() > 0 {
		line := strings.TrimSuffix(w.buf.String(), "\r")
		w.buf.Reset()
		w.onLine(w.stream, line)
	}
}
