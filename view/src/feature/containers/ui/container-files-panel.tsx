import {useEffect, useMemo, useState} from 'react';
import {toast} from 'sonner';
import {
	ArrowUpIcon,
	ChevronDownIcon,
	ChevronRightIcon,
	CopyIcon,
	DownloadIcon,
	FileCodeIcon,
	FileIcon,
	FileTextIcon,
	FolderIcon,
	FolderOpenIcon,
	HardDriveIcon,
	Link2Icon,
	RefreshCwIcon,
	SearchIcon,
	UploadIcon,
	XIcon,
} from 'lucide-react';
import {
	Service as ContainersService,
	type FileContent,
	type FileEntry,
} from '#bindings/nimdock/src/features/containers';
import {formatBytes, getErrorMessage} from '#/lib/format.ts';
import {cn} from '#/lib/utils.ts';
import {CodeEditor} from '#/widgets/shared/code-editor.tsx';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Input} from '#/widgets/ui/input.tsx';
import {Skeleton} from '#/widgets/ui/skeleton.tsx';
import {Spinner} from '#/widgets/ui/spinner.tsx';

function detectLanguage(fileName: string): string {
	const lower = fileName.toLowerCase();
	const dot = lower.lastIndexOf('.');
	const ext = dot >= 0 ? lower.slice(dot + 1) : '';
	switch (ext) {
		case 'json':
			return 'json';
		case 'yml':
		case 'yaml':
			return 'yaml';
		case 'js':
		case 'mjs':
		case 'cjs':
			return 'javascript';
		case 'ts':
		case 'tsx':
		case 'jsx':
			return 'typescript';
		case 'sh':
		case 'bash':
		case 'zsh':
			return 'shell';
		case 'py':
			return 'python';
		case 'go':
			return 'go';
		case 'html':
		case 'htm':
			return 'html';
		case 'css':
		case 'scss':
			return 'css';
		case 'md':
		case 'markdown':
			return 'markdown';
		case 'sql':
			return 'sql';
		case 'xml':
		case 'svg':
			return 'xml';
		case 'ini':
		case 'conf':
		case 'cfg':
		case 'env':
		case 'toml':
		case 'properties':
			return 'ini';
		default:
			if (lower.startsWith('.env') || lower === 'dockerfile') {
				return 'ini';
			}
			return 'plaintext';
	}
}

function getParentPath(currentPath: string): string {
	if (currentPath === '/' || !currentPath) {
		return '/';
	}
	const idx = currentPath.lastIndexOf('/');
	if (idx <= 0) {
		return '/';
	}
	return currentPath.slice(0, idx);
}

function renderEntryIcon(entry: FileEntry, expanded: boolean) {
	if (entry.kind === 'folder') {
		return expanded ? (
			<FolderOpenIcon className="size-4 shrink-0 text-sky-400" />
		) : (
			<FolderIcon className="size-4 shrink-0 text-sky-400" />
		);
	}
	if (entry.kind === 'symlink') {
		return <Link2Icon className="size-4 shrink-0 text-violet-400" />;
	}
	const lang = detectLanguage(entry.name);
	if (lang !== 'plaintext') {
		return (
			<FileCodeIcon className="size-4 shrink-0 text-emerald-400/80" />
		);
	}
	if (entry.name.endsWith('.log') || entry.name.endsWith('.txt')) {
		return (
			<FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
		);
	}
	return <FileIcon className="size-4 shrink-0 text-muted-foreground" />;
}

interface FileTreeRowProps {
	entry: FileEntry;
	containerId: string;
	level: number;
	selectedPath: string | null;
	exportingPath: string | null;
	onSelectFile: (entry: FileEntry) => Promise<void>;
	onExportEntry: (entry: FileEntry) => Promise<void>;
	onFocusDirectory: (dirPath: string) => void;
}

function FileTreeRow({
	entry,
	containerId,
	level,
	selectedPath,
	exportingPath,
	onSelectFile,
	onExportEntry,
	onFocusDirectory,
}: FileTreeRowProps) {
	const [expanded, setExpanded] = useState(false);
	const [loadingChildren, setLoadingChildren] = useState(false);
	const [children, setChildren] = useState<FileEntry[] | null>(null);
	const [childError, setChildError] = useState<string | null>(null);

	const isFolder = entry.kind === 'folder';
	const isSymlink = entry.kind === 'symlink';
	const canExpand = isFolder || isSymlink;
	const isSelected = selectedPath === entry.path;

	async function toggleExpand() {
		if (!canExpand) {
			return;
		}
		if (expanded) {
			setExpanded(false);
			return;
		}
		setExpanded(true);
		if (children !== null) {
			return;
		}
		setLoadingChildren(true);
		setChildError(null);
		try {
			const list = await ContainersService.ListFiles(
				containerId,
				entry.path,
			);
			setChildren(list ?? []);
		} catch (err) {
			setChildError(getErrorMessage(err, 'Failed to open directory'));
			setChildren([]);
		} finally {
			setLoadingChildren(false);
		}
	}

	async function handleRowClick() {
		if (isFolder) {
			await toggleExpand();
			return;
		}
		if (isSymlink) {
			// Symlinks can point to either files (/etc/os-release) or directories (/bin).
			await onSelectFile(entry);
			return;
		}
		await onSelectFile(entry);
	}

	return (
		<>
			<tr
				onClick={() => void handleRowClick()}
				onDoubleClick={() => {
					if (isFolder) {
						onFocusDirectory(entry.path);
					}
				}}
				className={cn(
					'cursor-pointer border-b border-border/40 transition-colors hover:bg-muted/50',
					isSelected && 'bg-accent/70 hover:bg-accent/80',
				)}>
				<td className="py-1.5 pr-3">
					<div
						className="flex min-w-0 items-center gap-2"
						style={{paddingLeft: `${level * 18 + 10}px`}}>
						{canExpand ? (
							<button
								type="button"
								onClick={e => {
									e.stopPropagation();
									void toggleExpand();
								}}
								className="flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
								{loadingChildren ? (
									<Spinner className="size-3" />
								) : expanded ? (
									<ChevronDownIcon className="size-3.5" />
								) : (
									<ChevronRightIcon className="size-3.5" />
								)}
							</button>
						) : (
							<span className="inline-block w-4 shrink-0" />
						)}

						{renderEntryIcon(entry, expanded)}

						<span
							title={entry.path}
							className={cn(
								'truncate text-xs',
								isFolder
									? 'font-medium text-foreground'
									: 'text-foreground/90',
							)}>
							{entry.name}
						</span>

						{entry.linkTarget && (
							<span
								title={`-> ${entry.linkTarget}`}
								className="hidden truncate font-mono text-[11px] text-muted-foreground/75 sm:inline">
								→ {entry.linkTarget}
							</span>
						)}
					</div>
				</td>

				<td className="w-24 py-1.5 pr-3 text-right font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums">
					{isFolder ? '—' : formatBytes(entry.size)}
				</td>
				<td className="hidden w-32 py-1.5 pr-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums md:table-cell">
					{entry.modifiedAt || '—'}
				</td>
				<td className="hidden w-28 py-1.5 pr-3 font-mono text-[11px] whitespace-nowrap text-muted-foreground/80 xl:table-cell">
					{entry.mode || '—'}
				</td>
				<td className="w-12 py-1 pr-2 text-right">
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						disabled={exportingPath === entry.path}
						title={isFolder ? 'Export folder as .tar' : 'Export file'}
						onClick={e => {
							e.stopPropagation();
							void onExportEntry(entry);
						}}>
						{exportingPath === entry.path ? (
							<Spinner className="size-3" />
						) : (
							<DownloadIcon className="size-3.5" />
						)}
						<span className="sr-only">Export {entry.name}</span>
					</Button>
				</td>
			</tr>

			{expanded && (
				<>
					{loadingChildren && children === null ? (
						<tr>
							<td
								colSpan={5}
								className="py-1.5 text-xs text-muted-foreground italic"
								style={{paddingLeft: `${(level + 1) * 18 + 34}px`}}>
								Loading...
							</td>
						</tr>
					) : childError ? (
						<tr>
							<td
								colSpan={5}
								className="py-1.5 text-xs text-destructive"
								style={{paddingLeft: `${(level + 1) * 18 + 34}px`}}>
								{childError}
							</td>
						</tr>
					) : (children?.length ?? 0) === 0 ? (
						<tr>
							<td
								colSpan={5}
								className="py-1.5 text-xs text-muted-foreground/70 italic"
								style={{paddingLeft: `${(level + 1) * 18 + 34}px`}}>
								Empty folder
							</td>
						</tr>
					) : (
						children?.map(child => (
							<FileTreeRow
								key={child.path}
								entry={child}
								containerId={containerId}
								level={level + 1}
								selectedPath={selectedPath}
								exportingPath={exportingPath}
								onSelectFile={onSelectFile}
								onExportEntry={onExportEntry}
								onFocusDirectory={onFocusDirectory}
							/>
						))
					)}
				</>
			)}
		</>
	);
}

interface FilesDirectoryViewProps {
	containerId: string;
	currentPath: string;
	search: string;
	selectedPath: string | null;
	exportingPath: string | null;
	onSelectFile: (entry: FileEntry) => Promise<void>;
	onExportEntry: (entry: FileEntry) => Promise<void>;
	onFocusDirectory: (dirPath: string) => void;
}

function FilesDirectoryView({
	containerId,
	currentPath,
	search,
	selectedPath,
	exportingPath,
	onSelectFile,
	onExportEntry,
	onFocusDirectory,
}: FilesDirectoryViewProps) {
	const [entries, setEntries] = useState<FileEntry[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		ContainersService.ListFiles(containerId, currentPath)
			.then(list => {
				if (!cancelled) {
					setEntries(list ?? []);
					setError(null);
					setLoading(false);
				}
			})
			.catch(err => {
				if (!cancelled) {
					setError(
						getErrorMessage(err, `Failed to browse ${currentPath}`),
					);
					setLoading(false);
				}
			});

		return () => {
			cancelled = true;
		};
	}, [containerId, currentPath]);

	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();
		if (!query) {
			return entries;
		}
		return entries.filter(entry =>
			entry.name.toLowerCase().includes(query),
		);
	}, [entries, search]);

	if (loading) {
		return (
			<div className="flex flex-col gap-2 p-4">
				{Array.from({length: 8}).map((_, i) => (
					<Skeleton key={i} className="h-7 w-full" />
				))}
			</div>
		);
	}

	if (error) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<Empty className="max-w-md border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<FolderIcon />
						</EmptyMedia>
						<EmptyTitle>Could not list directory</EmptyTitle>
						<EmptyDescription>{error}</EmptyDescription>
					</EmptyHeader>
				</Empty>
			</div>
		);
	}

	if (filtered.length === 0) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<Empty className="max-w-md border border-dashed">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<FolderOpenIcon />
						</EmptyMedia>
						<EmptyTitle>No entries found</EmptyTitle>
						<EmptyDescription>
							{search.trim()
								? 'No files or folders match the current filter.'
								: 'This directory is empty.'}
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			</div>
		);
	}

	return (
		<div className="absolute inset-0 overflow-auto">
			<table className="w-full border-collapse text-left">
				<thead className="sticky top-0 z-10 border-b border-border/70 bg-card/95 backdrop-blur-sm">
					<tr className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
						<th className="py-2 pr-3 pl-3">Name</th>
						<th className="w-24 py-2 pr-3 text-right">Size</th>
						<th className="hidden w-32 py-2 pr-3 md:table-cell">
							Modified
						</th>
						<th className="hidden w-28 py-2 pr-3 xl:table-cell">Mode</th>
						<th className="w-12 py-2 pr-2 text-right">
							<span className="sr-only">Export</span>
						</th>
					</tr>
				</thead>
				<tbody>
					{filtered.map(entry => (
						<FileTreeRow
							key={entry.path}
							entry={entry}
							containerId={containerId}
							level={0}
							selectedPath={selectedPath}
							exportingPath={exportingPath}
							onSelectFile={onSelectFile}
							onExportEntry={onExportEntry}
							onFocusDirectory={onFocusDirectory}
						/>
					))}
				</tbody>
			</table>
		</div>
	);
}

/** ContainerFilesPanel provides a Finder-style container filesystem tree and live file previewer. */
export function ContainerFilesPanel({
	containerId,
	isRunning,
}: {
	containerId: string;
	isRunning: boolean;
}) {
	const [currentPath, setCurrentPath] = useState('/');
	const [pathInput, setPathInput] = useState('/');
	const [editingPath, setEditingPath] = useState(false);
	const [search, setSearch] = useState('');
	const [reloadKey, setReloadKey] = useState(0);

	const [selectedPath, setSelectedPath] = useState<string | null>(null);
	const [preview, setPreview] = useState<FileContent | null>(null);
	const [previewLoading, setPreviewLoading] = useState(false);
	const [previewError, setPreviewError] = useState<string | null>(null);
	const [importing, setImporting] = useState(false);
	const [exportingPath, setExportingPath] = useState<string | null>(null);

	function navigateToPath(nextPath: string) {
		const trimmed = nextPath.trim() || '/';
		const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
		setCurrentPath(normalized);
		setPathInput(normalized);
		setEditingPath(false);
	}

	async function handleImport() {
		setImporting(true);
		try {
			const items = await ContainersService.ImportToDir(
				containerId,
				currentPath,
			);
			if (items && items.length > 0) {
				toast.success(
					`Imported ${items.length} item(s) to ${currentPath}`,
				);
				setReloadKey(k => k + 1);
			}
		} catch (err) {
			toast.error(
				getErrorMessage(err, `Failed to import into ${currentPath}`),
			);
		} finally {
			setImporting(false);
		}
	}

	async function handleExportPath(targetPath: string, label?: string) {
		setExportingPath(targetPath);
		try {
			const savedPath = await ContainersService.ExportPath(
				containerId,
				targetPath,
			);
			if (savedPath) {
				toast.success(`Exported ${label || targetPath} to ${savedPath}`);
			}
		} catch (err) {
			toast.error(
				getErrorMessage(err, `Failed to export ${label || targetPath}`),
			);
		} finally {
			setExportingPath(null);
		}
	}

	async function handleSelectFile(entry: FileEntry) {
		setSelectedPath(entry.path);
		setPreview(null);
		setPreviewError(null);
		setPreviewLoading(true);
		try {
			const res = await ContainersService.ReadFile(
				containerId,
				entry.path,
			);
			setPreview(res);
		} catch (err) {
			const msg = getErrorMessage(err, `Failed to read ${entry.name}`);
			// If a symlink points to a directory, focus into it cleanly like Finder.
			if (
				entry.kind === 'symlink' &&
				msg.toLowerCase().includes('directory')
			) {
				setSelectedPath(null);
				navigateToPath(entry.path);
				return;
			}
			setPreviewError(msg);
		} finally {
			setPreviewLoading(false);
		}
	}

	const pathSegments = useMemo(() => {
		if (currentPath === '/') {
			return [];
		}
		return currentPath.split('/').filter(Boolean);
	}, [currentPath]);

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3">
			{/* Finder Toolbar */}
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex min-w-0 flex-1 items-center gap-1.5">
					<Button
						variant="outline"
						size="icon-sm"
						disabled={currentPath === '/'}
						title="Go up one folder"
						onClick={() => navigateToPath(getParentPath(currentPath))}>
						<ArrowUpIcon />
						<span className="sr-only">Up one folder</span>
					</Button>

					<Button
						variant="outline"
						size="icon-sm"
						disabled={currentPath === '/'}
						title="Go to root (/)"
						onClick={() => navigateToPath('/')}>
						<HardDriveIcon />
						<span className="sr-only">Root directory</span>
					</Button>

					{editingPath ? (
						<form
							onSubmit={e => {
								e.preventDefault();
								navigateToPath(pathInput);
							}}
							className="flex min-w-0 flex-1 items-center gap-1.5">
							<Input
								autoFocus
								value={pathInput}
								onChange={e => setPathInput(e.currentTarget.value)}
								onBlur={() => setEditingPath(false)}
								placeholder="/etc/nginx"
								className="h-8 font-mono text-xs"
							/>
						</form>
					) : (
						<div
							role="button"
							tabIndex={0}
							title="Click empty area to enter path"
							onClick={() => {
								setPathInput(currentPath);
								setEditingPath(true);
							}}
							onKeyDown={e => {
								if (e.key === 'Enter') {
									setPathInput(currentPath);
									setEditingPath(true);
								}
							}}
							className="flex h-8 min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-border/80 bg-card/50 px-2.5 text-xs">
							<button
								type="button"
								onClick={e => {
									e.stopPropagation();
									navigateToPath('/');
								}}
								className="shrink-0 rounded px-1 py-0.5 font-mono text-muted-foreground hover:bg-muted hover:text-foreground">
								/
							</button>
							{pathSegments.map((segment, idx) => {
								const target = `/${pathSegments.slice(0, idx + 1).join('/')}`;
								const isLast = idx === pathSegments.length - 1;
								return (
									<div
										key={target}
										className="flex shrink-0 items-center gap-1">
										<ChevronRightIcon className="size-3 text-muted-foreground/50" />
										<button
											type="button"
											onClick={e => {
												e.stopPropagation();
												navigateToPath(target);
											}}
											className={cn(
												'rounded px-1.5 py-0.5 font-mono transition-colors hover:bg-muted',
												isLast
													? 'font-medium text-foreground'
													: 'text-muted-foreground hover:text-foreground',
											)}>
											{segment}
										</button>
									</div>
								);
							})}
						</div>
					)}
				</div>

				<div className="flex items-center gap-2">
					{!isRunning && (
						<Badge variant="outline" className="text-[11px]">
							Stopped (archive mode)
						</Badge>
					)}

					<div className="relative w-48">
						<SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
						<Input
							value={search}
							onChange={e => setSearch(e.currentTarget.value)}
							placeholder="Filter folder..."
							className="h-8 pl-8 text-xs"
						/>
					</div>

					<Button
						variant="outline"
						size="sm"
						disabled={importing}
						title={`Import local files or folders into ${currentPath}`}
						onClick={() => void handleImport()}>
						{importing ? (
							<Spinner data-icon="inline-start" />
						) : (
							<UploadIcon data-icon="inline-start" />
						)}
						Import
					</Button>

					<Button
						variant="outline"
						size="sm"
						disabled={exportingPath === currentPath}
						title={`Export ${currentPath} as .tar`}
						onClick={() => void handleExportPath(currentPath)}>
						{exportingPath === currentPath ? (
							<Spinner data-icon="inline-start" />
						) : (
							<DownloadIcon data-icon="inline-start" />
						)}
						Export
					</Button>

					<Button
						variant="outline"
						size="icon-sm"
						title="Refresh directory"
						onClick={() => setReloadKey(k => k + 1)}>
						<RefreshCwIcon />
						<span className="sr-only">Refresh directory</span>
					</Button>
				</div>
			</div>

			{/* Split View: Tree Explorer + File Preview */}
			<div className="flex min-h-0 flex-1 gap-3">
				<div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-border/80 bg-card/40">
					<FilesDirectoryView
						key={`${containerId}:${currentPath}:${reloadKey}`}
						containerId={containerId}
						currentPath={currentPath}
						search={search}
						selectedPath={selectedPath}
						exportingPath={exportingPath}
						onSelectFile={handleSelectFile}
						onExportEntry={entry =>
							handleExportPath(entry.path, entry.name)
						}
						onFocusDirectory={navigateToPath}
					/>
				</div>

				{selectedPath && (
					<div className="flex min-h-0 w-[44%] max-w-[580px] min-w-[320px] flex-col overflow-hidden rounded-xl border border-border/80 bg-card/40">
						<div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2">
							<div className="flex min-w-0 flex-col">
								<span
									title={selectedPath}
									className="truncate font-mono text-xs font-semibold">
									{preview?.name ||
										selectedPath.split('/').pop() ||
										selectedPath}
								</span>
								<span
									title={selectedPath}
									className="truncate font-mono text-[11px] text-muted-foreground">
									{selectedPath}
								</span>
							</div>

							<div className="flex shrink-0 items-center gap-1">
								{preview && (
									<Badge
										variant="secondary"
										className="font-mono text-[10px] tabular-nums">
										{formatBytes(preview.size)}
									</Badge>
								)}
								{preview?.truncated && (
									<Badge variant="outline" className="text-[10px]">
										512 KB cap
									</Badge>
								)}
								<Button
									variant="ghost"
									size="icon-xs"
									disabled={exportingPath === selectedPath}
									title="Export file"
									onClick={() =>
										void handleExportPath(selectedPath, preview?.name)
									}>
									{exportingPath === selectedPath ? (
										<Spinner className="size-3" />
									) : (
										<DownloadIcon />
									)}
									<span className="sr-only">Export file</span>
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									title="Copy path"
									onClick={() => {
										void navigator.clipboard.writeText(selectedPath);
										toast.success('Copied file path');
									}}>
									<CopyIcon />
									<span className="sr-only">Copy path</span>
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									title="Close preview"
									onClick={() => {
										setSelectedPath(null);
										setPreview(null);
										setPreviewError(null);
									}}>
									<XIcon />
									<span className="sr-only">Close preview</span>
								</Button>
							</div>
						</div>

						{previewLoading ? (
							<div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
								<Spinner />
								<span>Reading file...</span>
							</div>
						) : previewError ? (
							<div className="flex flex-1 items-center justify-center p-4 text-center text-xs text-destructive">
								{previewError}
							</div>
						) : preview?.binary ? (
							<div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
								<FileIcon className="size-6 opacity-50" />
								<p className="font-medium text-foreground">
									Binary file ({formatBytes(preview.size)})
								</p>
								<p>Text preview is only available for UTF-8 files.</p>
							</div>
						) : (
							<CodeEditor
								readOnly
								language={detectLanguage(preview?.name ?? '')}
								value={preview?.content ?? ''}
								placeholder="Empty file"
								wrapperClassName="min-h-0 flex-1 rounded-none border-0"
								className="h-full"
							/>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
