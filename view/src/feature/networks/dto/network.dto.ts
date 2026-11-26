import * as v from 'valibot';

/** Valibot schema for creating a Docker network with optional IPAM subnet/gateway. */
export const networkFormDto = v.pipe(
	v.object({
		name: v.pipe(
			v.string(),
			v.trim(),
			v.nonEmpty('Network name is required'),
			v.maxLength(255, 'Name must be at most 255 characters'),
		),
		driver: v.pipe(v.string(), v.trim(), v.nonEmpty('Driver is required')),
		subnet: v.pipe(
			v.string(),
			v.trim(),
			v.check(
				val => val === '' || val.includes('/'),
				'Use CIDR format (e.g. 172.28.0.0/16)',
			),
		),
		gateway: v.pipe(v.string(), v.trim()),
		internal: v.boolean(),
		attachable: v.boolean(),
		enableIpv6: v.boolean(),
		labels: v.array(v.object({key: v.string(), value: v.string()})),
	}),
	v.forward(
		v.partialCheck(
			[['subnet'], ['gateway']],
			input =>
				!(input.gateway.trim() !== '' && input.subnet.trim() === ''),
			'Subnet is required when specifying a gateway',
		),
		['subnet'],
	),
);

export type NetworkFormValues = v.InferInput<typeof networkFormDto>;
