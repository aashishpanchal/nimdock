import * as v from 'valibot';

/** Valibot schema for pulling a Docker image from a registry. */
export const pullImageFormDto = v.object({
	imageRef: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty('Image reference is required'),
	),
});

export type PullImageFormValues = v.InferInput<typeof pullImageFormDto>;
