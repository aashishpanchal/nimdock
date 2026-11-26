import * as v from 'valibot';

/** Valibot schema for creating and running a Docker container. */
export const runContainerFormDto = v.object({
	image: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty('Image name is required'),
	),
	name: v.string(),
	cmd: v.string(),
	envText: v.string(),
	ports: v.array(
		v.object({
			hostPort: v.string(),
			containerPort: v.string(),
			protocol: v.string(),
		}),
	),
	volumes: v.array(v.string()),
	networkMode: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty('Network mode is required'),
	),
	restartPolicy: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty('Restart policy is required'),
	),
	tty: v.boolean(),
	autoRemove: v.boolean(),
	startNow: v.boolean(),
});

export type RunContainerFormValues = v.InferInput<
	typeof runContainerFormDto
>;
