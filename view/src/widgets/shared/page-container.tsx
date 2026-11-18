import {isValidElement} from 'react';
import type {LucideIcon} from 'lucide-react';
import {cn} from '#/lib/utils.ts';

export interface PageContainerProps {
	icon?:
		| LucideIcon
		| React.ComponentType<{className?: string}>
		| React.ReactNode;
	title?: React.ReactNode;
	description?: React.ReactNode;
	actions?: React.ReactNode;
	children: React.ReactNode;
	className?: string;
}

export function PageContainer({
	icon: Icon,
	title,
	description,
	actions,
	children,
	className,
}: PageContainerProps) {
	const hasHeader = title || description || actions || Icon;

	function renderIcon() {
		if (!Icon) {
			return null;
		}
		if (isValidElement(Icon)) {
			return Icon;
		}
		const Comp = Icon as React.ComponentType<{className?: string}>;
		return <Comp className="size-5" />;
	}

	return (
		<div className="min-h-0 flex-1 overflow-auto">
			<div
				className={cn(
					'mx-auto flex w-full max-w-7xl animate-in flex-col gap-5 p-6 duration-200 fade-in',
					className,
				)}>
				{hasHeader && (
					<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
						<div className="min-w-0">
							<div className="flex items-center gap-2.5">
								{Icon && (
									<div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
										{renderIcon()}
									</div>
								)}
								{title &&
									(typeof title === 'string' ? (
										<h1 className="truncate text-xl font-bold tracking-tight text-foreground">
											{title}
										</h1>
									) : (
										title
									))}
							</div>
							{description &&
								(typeof description === 'string' ? (
									<p className="mt-1 truncate text-xs text-muted-foreground">
										{description}
									</p>
								) : (
									description
								))}
						</div>
						{actions && (
							<div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-center">
								{actions}
							</div>
						)}
					</div>
				)}
				{children}
			</div>
		</div>
	);
}
