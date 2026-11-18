import {cn} from '#/lib/utils.ts';

export function StatusDot({
	state,
	label,
	className,
}: {
	state: string;
	label?: string;
	className?: string;
}) {
	const normalized = state.toLowerCase();
	const dotClass =
		normalized === 'running' || normalized === 'connected'
			? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
			: normalized === 'paused' || normalized === 'restarting'
				? 'bg-amber-500'
				: normalized === 'dead' || normalized === 'offline'
					? 'bg-destructive'
					: 'bg-muted-foreground/45';

	return (
		<span
			className={cn(
				'inline-flex items-center gap-2 text-xs font-medium text-foreground',
				className,
			)}>
			<span className={cn('size-2 shrink-0 rounded-full', dotClass)} />
			<span className="capitalize">{label ?? state}</span>
		</span>
	);
}
