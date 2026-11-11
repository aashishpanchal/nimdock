package system

import (
	"context"
	"time"

	"nimdock/src/docker"

	"github.com/moby/moby/api/types/events"
	"github.com/moby/moby/client"
)

// DockerEvent represents a real-time daemon event forwarded to the frontend.
type DockerEvent struct {
	Type      string `json:"type"`
	Action    string `json:"action"`
	ActorID   string `json:"actorId"`
	ActorName string `json:"actorName"`
	Time      int64  `json:"time"`
}

// StartEventWatcher subscribes to Moby daemon events in the background and emits Wails events.
func StartEventWatcher(
	ctx context.Context,
	manager *docker.Manager,
	emit func(name string, data ...any) bool,
) {
	go func() {
		for {
			if ctx.Err() != nil {
				return
			}

			cli, err := manager.Client(ctx)
			if err != nil {
				select {
				case <-ctx.Done():
					return
				case <-time.After(3 * time.Second):
					continue
				}
			}

			stream := cli.Events(ctx, client.EventsListOptions{})
			streamActive := true
			for streamActive {
				select {
				case <-ctx.Done():
					return
				case msg, ok := <-stream.Messages:
					if !ok {
						streamActive = false
						break
					}
					if shouldEmitEvent(msg) {
						emit("docker:event", DockerEvent{
							Type:      string(msg.Type),
							Action:    string(msg.Action),
							ActorID:   msg.Actor.ID,
							ActorName: msg.Actor.Attributes["name"],
							Time:      msg.Time,
						})
					}
				case err := <-stream.Err:
					_ = err
					streamActive = false
					// Re-verify daemon reachability and broadcast updated status.
					_ = manager.Status(ctx)
				}
			}

			select {
			case <-ctx.Done():
				return
			case <-time.After(2 * time.Second):
			}
		}
	}()
}

func shouldEmitEvent(msg events.Message) bool {
	switch msg.Type {
	case events.ContainerEventType,
		events.ImageEventType,
		events.VolumeEventType,
		events.NetworkEventType:
		return msg.Action != events.ActionTop
	default:
		return false
	}
}
