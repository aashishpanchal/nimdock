import {useEffect, useState} from 'react';
import {CpuIcon, RefreshCwIcon} from 'lucide-react';
import {
	Service as ContainersService,
	type ProcessList,
} from '#bindings/nimdock/src/features/containers';
import {waitForPendingTerminalClose} from '#/feature/containers/utils.ts';
import {getErrorMessage} from '#/lib/format.ts';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Skeleton} from '#/widgets/ui/skeleton.tsx';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '#/widgets/ui/table.tsx';

/** ContainerProcessesPanel polls and renders running processes inside a container. */
export function ContainerProcessesPanel({
	containerId,
	isRunning,
}: {
	containerId: string;
	isRunning: boolean;
}) {
	if (!isRunning) {
		return (
			<Empty className="border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<CpuIcon />
					</EmptyMedia>
					<EmptyTitle>Container is stopped</EmptyTitle>
					<EmptyDescription>
						Start this container to inspect its running OS processes.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	return (
		<ContainerProcessesBody key={containerId} containerId={containerId} />
	);
}

function ContainerProcessesBody({containerId}: {containerId: string}) {
	const [data, setData] = useState<ProcessList | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');

	function refresh() {
		setLoading(true);
		setError('');
		waitForPendingTerminalClose()
			.then(() => ContainersService.Processes(containerId))
			.then(res => setData(res))
			.catch(err =>
				setError(getErrorMessage(err, 'Failed to fetch processes')),
			)
			.finally(() => setLoading(false));
	}

	useEffect(() => {
		let cancelled = false;
		waitForPendingTerminalClose()
			.then(() => ContainersService.Processes(containerId))
			.then(res => {
				if (!cancelled) {
					setData(res);
				}
			})
			.catch(err => {
				if (!cancelled) {
					setError(getErrorMessage(err, 'Failed to fetch processes'));
				}
			})
			.finally(() => {
				if (!cancelled) {
					setLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [containerId]);

	const titles = data?.titles ?? [];
	const rows = data?.processes ?? [];

	return (
		<div className="flex flex-col gap-3">
			<div className="flex items-center justify-between">
				<span className="text-xs text-muted-foreground">
					{rows.length} running process(es)
				</span>
				<Button
					variant="outline"
					size="sm"
					onClick={refresh}
					disabled={loading}>
					<RefreshCwIcon
						data-icon="inline-start"
						className={loading ? 'animate-spin' : undefined}
					/>
					Refresh
				</Button>
			</div>

			{loading && !data ? (
				<div className="flex flex-col gap-2 rounded-lg border p-4">
					{Array.from({length: 4}).map((_, i) => (
						<Skeleton key={i} className="h-8 w-full" />
					))}
				</div>
			) : error ? (
				<p className="text-sm text-destructive">{error}</p>
			) : rows.length === 0 ? (
				<Empty className="border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<CpuIcon />
						</EmptyMedia>
						<EmptyTitle>No processes reported</EmptyTitle>
					</EmptyHeader>
				</Empty>
			) : (
				<div className="rounded-lg border">
					<Table>
						<TableHeader>
							<TableRow>
								{titles.map((title, idx) => (
									<TableHead key={idx} className="font-mono text-xs">
										{title}
									</TableHead>
								))}
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.map((proc, rowIdx) => (
								<TableRow key={rowIdx}>
									{(proc ?? []).map((cell, cellIdx) => (
										<TableCell
											key={cellIdx}
											className="max-w-72 truncate font-mono text-xs">
											{cell}
										</TableCell>
									))}
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
		</div>
	);
}
