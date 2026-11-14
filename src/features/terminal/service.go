package terminal

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"sync"
	"sync/atomic"
	"time"

	"nimdock/src/docker"

	"github.com/moby/moby/client"
)

type termSession struct {
	execID string
	hijack client.ExecAttachResult
	cancel context.CancelFunc
}

// Service manages interactive container exec PTY sessions over Wails events.
type Service struct {
	manager  *docker.Manager
	emitter  *docker.EventEmitter
	mu       sync.Mutex
	sessions map[string]*termSession
	seq      atomic.Uint64
}

// NewService creates a terminal feature service.
func NewService(manager *docker.Manager, emitter *docker.EventEmitter) *Service {
	return &Service{
		manager:  manager,
		emitter:  emitter,
		sessions: make(map[string]*termSession),
	}
}

// Open creates and attaches an interactive PTY exec session inside a running container.
func (s *Service) Open(
	ctx context.Context,
	containerID string,
	shell string,
	cols uint,
	rows uint,
) (string, error) {
	cli, err := s.manager.Client(ctx)
	if err != nil {
		return "", err
	}

	if shell == "" {
		shell = "/bin/sh"
	}
	if cols == 0 {
		cols = 80
	}
	if rows == 0 {
		rows = 24
	}

	reqCtx, cancelReq := context.WithTimeout(ctx, 10*time.Second)
	defer cancelReq()

	execRes, err := cli.ExecCreate(reqCtx, containerID, client.ExecCreateOptions{
		TTY:          true,
		AttachStdin:  true,
		AttachStdout: true,
		AttachStderr: true,
		ConsoleSize: client.ConsoleSize{
			Height: rows,
			Width:  cols,
		},
		Cmd: []string{shell},
	})
	if err != nil {
		return "", err
	}

	sessCtx, cancelSess := context.WithCancel(context.Background())
	hijack, err := cli.ExecAttach(sessCtx, execRes.ID, client.ExecAttachOptions{
		TTY: true,
		ConsoleSize: client.ConsoleSize{
			Height: rows,
			Width:  cols,
		},
	})
	if err != nil {
		cancelSess()
		return "", err
	}

	_, _ = cli.ExecResize(reqCtx, execRes.ID, client.ExecResizeOptions{
		Height: rows,
		Width:  cols,
	})

	sessionID := fmt.Sprintf("term-%d", s.seq.Add(1))
	s.mu.Lock()
	s.sessions[sessionID] = &termSession{
		execID: execRes.ID,
		hijack: hijack,
		cancel: cancelSess,
	}
	s.mu.Unlock()

	go s.streamOutput(sessionID, hijack)
	return sessionID, nil
}

func (s *Service) emitEvent(name string, data ...any) {
	if s.emitter != nil && s.emitter.Emit != nil {
		s.emitter.Emit(name, data...)
	}
}

func (s *Service) streamOutput(sessionID string, hijack client.ExecAttachResult) {
	defer func() {
		_ = s.Close(sessionID)
		s.emitEvent("terminal:exit:"+sessionID, true)
	}()

	buf := make([]byte, 4096)
	for {
		n, err := hijack.Reader.Read(buf)
		if n > 0 {
			encoded := base64.StdEncoding.EncodeToString(buf[:n])
			s.emitEvent("terminal:data:"+sessionID, encoded)
		}
		if err != nil {
			if !errors.Is(err, io.EOF) {
				msg := base64.StdEncoding.EncodeToString([]byte("\r\n[session closed]\r\n"))
				s.emitEvent("terminal:data:"+sessionID, msg)
			}
			return
		}
	}
}

// Write sends raw terminal input bytes from xterm.js to the container PTY.
func (s *Service) Write(sessionID string, data string) error {
	s.mu.Lock()
	sess, ok := s.sessions[sessionID]
	s.mu.Unlock()
	if !ok {
		return errors.New("terminal session not found")
	}

	_, err := sess.hijack.Conn.Write([]byte(data))
	return err
}

// Resize updates the PTY dimensions for an active terminal session.
func (s *Service) Resize(ctx context.Context, sessionID string, cols uint, rows uint) error {
	s.mu.Lock()
	sess, ok := s.sessions[sessionID]
	s.mu.Unlock()
	if !ok {
		return errors.New("terminal session not found")
	}

	cli, err := s.manager.Client(ctx)
	if err != nil {
		return err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()

	_, err = cli.ExecResize(reqCtx, sess.execID, client.ExecResizeOptions{
		Height: rows,
		Width:  cols,
	})
	return err
}

// Close terminates a terminal session, sends EOF to exit the shell, and releases the connection.
func (s *Service) Close(sessionID string) error {
	s.mu.Lock()
	sess, ok := s.sessions[sessionID]
	if ok {
		delete(s.sessions, sessionID)
	}
	s.mu.Unlock()

	if !ok {
		return nil
	}

	// Send Ctrl+C, Ctrl+U, Ctrl+D (EOF) so interactive shells exit instead of lingering in ContainerTop.
	_, _ = sess.hijack.Conn.Write([]byte("\x03\x15\x04"))
	_ = sess.hijack.CloseWrite()

	ctx, cancel := context.WithTimeout(context.Background(), 600*time.Millisecond)
	defer cancel()
	if cli, err := s.manager.Client(ctx); err == nil {
		for range 12 {
			info, inspectErr := cli.ExecInspect(ctx, sess.execID, client.ExecInspectOptions{})
			if inspectErr != nil || !info.Running {
				break
			}
			select {
			case <-ctx.Done():
			case <-time.After(40 * time.Millisecond):
			}
		}
	}

	sess.cancel()
	sess.hijack.Close()
	return nil
}

// CloseAll shuts down all active terminal sessions on application exit.
func (s *Service) CloseAll() {
	s.mu.Lock()
	sessions := make([]*termSession, 0, len(s.sessions))
	for id, sess := range s.sessions {
		sessions = append(sessions, sess)
		delete(s.sessions, id)
	}
	s.mu.Unlock()

	for _, sess := range sessions {
		sess.cancel()
		sess.hijack.Close()
	}
}
