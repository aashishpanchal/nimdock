import * as v from 'valibot';

/** Valibot schema for creating a persistent Docker volume. */
export const volumeFormDto = v.object({
	name: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty('Volume name is required'),
		v.maxLength(255, 'Name must be at most 255 characters'),
	),
	driver: v.pipe(v.string(), v.trim(), v.nonEmpty('Driver is required')),
	driverOpts: v.array(v.object({key: v.string(), value: v.string()})),
	labels: v.array(v.object({key: v.string(), value: v.string()})),
});

export type VolumeFormValues = v.InferInput<typeof volumeFormDto>;
