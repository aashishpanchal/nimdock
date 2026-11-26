import * as v from 'valibot';

/** Valibot schema for connecting to or saving a Docker host profile. */
export const socketFormDto = v.object({
	profileName: v.pipe(
		v.string(),
		v.trim(),
		v.maxLength(64, 'Profile name must be at most 64 characters'),
	),
	host: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty('Host URI is required'),
		v.check(
			val =>
				val.startsWith('unix://') ||
				val.startsWith('tcp://') ||
				val.startsWith('ssh://'),
			'URI must start with unix://, tcp://, or ssh://',
		),
	),
});

export type SocketFormValues = v.InferInput<typeof socketFormDto>;
