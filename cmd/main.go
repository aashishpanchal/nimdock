package main

import (
	"context"
	"log"

	"nimdock/src/docker"
	"nimdock/src/features/containers"
	"nimdock/src/features/images"
	"nimdock/src/features/networks"
	"nimdock/src/features/system"
	"nimdock/src/features/terminal"
	"nimdock/src/features/volumes"
	"nimdock/view"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func main() {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	dockerMgr := docker.NewManager(ctx, docker.DefaultConfig())
	defer func() {
		_ = dockerMgr.Close()
	}()

	emitter := &docker.EventEmitter{}
	containersSvc := containers.NewService(dockerMgr, emitter)
	defer containersSvc.CloseLogStreams()

	termSvc := terminal.NewService(dockerMgr, emitter)
	defer termSvc.CloseAll()

	app := application.New(application.Options{
		Name:        "Nimdock",
		Description: "A lightweight Docker Desktop alternative",
		Services: []application.Service{
			application.NewService(system.NewService(dockerMgr)),
			application.NewService(containersSvc),
			application.NewService(images.NewService(dockerMgr)),
			application.NewService(volumes.NewService(dockerMgr)),
			application.NewService(networks.NewService(dockerMgr)),
			application.NewService(termSvc),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(view.Assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	emitter.Emit = app.Event.Emit
	dockerMgr.SetEmitter(emitter)
	system.StartEventWatcher(ctx, dockerMgr, app.Event.Emit)

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Nimdock",
		Width:            1240,
		Height:           780,
		MinWidth:         900,
		MinHeight:        600,
		BackgroundColour: application.NewRGB(23, 23, 23),
		URL:              "/",
		Mac: application.MacWindow{
			TitleBar:                application.MacTitleBarHiddenInsetUnified,
			InvisibleTitleBarHeight: 52,
		},
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
