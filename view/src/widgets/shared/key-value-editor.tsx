import {PlusIcon, Trash2Icon} from 'lucide-react';
import {Button} from '#/widgets/ui/button.tsx';
import {FieldLabel} from '#/widgets/ui/field.tsx';
import {Input} from '#/widgets/ui/input.tsx';

export interface KeyValuePair {
	key: string;
	value: string;
}

/** Converts non-empty key/value rows into a string record, or null when empty. */
export function pairsToRecord(
	pairs: KeyValuePair[],
): Record<string, string> | null {
	const out: Record<string, string> = {};
	for (const pair of pairs) {
		const k = pair.key.trim();
		if (k) {
			out[k] = pair.value.trim();
		}
	}
	return Object.keys(out).length > 0 ? out : null;
}

interface KeyValueEditorProps {
	label: string;
	pairs: KeyValuePair[];
	onChange: (next: KeyValuePair[]) => void;
	disabled?: boolean;
	keyPlaceholder?: string;
	valuePlaceholder?: string;
	addLabel?: string;
}

/** KeyValueEditor manages dynamic key/value input rows for Docker options and labels. */
export function KeyValueEditor({
	label,
	pairs,
	onChange,
	disabled = false,
	keyPlaceholder = 'key',
	valuePlaceholder = 'value',
	addLabel = 'Add',
}: KeyValueEditorProps) {
	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-center justify-between">
				<FieldLabel className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
					{label}
				</FieldLabel>
				<Button
					type="button"
					variant="outline"
					size="xs"
					disabled={disabled}
					onClick={() => onChange([...pairs, {key: '', value: ''}])}>
					<PlusIcon data-icon="inline-start" />
					{addLabel}
				</Button>
			</div>

			{pairs.length > 0 && (
				<div className="flex flex-col gap-2">
					{pairs.map((pair, idx) => (
						<div key={idx} className="flex items-center gap-2">
							<Input
								value={pair.key}
								onChange={e => {
									const next = e.currentTarget.value;
									onChange(
										pairs.map((item, i) =>
											i === idx ? {...item, key: next} : item,
										),
									);
								}}
								placeholder={keyPlaceholder}
								className="font-mono text-xs"
								disabled={disabled}
							/>
							<Input
								value={pair.value}
								onChange={e => {
									const next = e.currentTarget.value;
									onChange(
										pairs.map((item, i) =>
											i === idx ? {...item, value: next} : item,
										),
									);
								}}
								placeholder={valuePlaceholder}
								className="font-mono text-xs"
								disabled={disabled}
							/>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								disabled={disabled}
								onClick={() =>
									onChange(pairs.filter((_, i) => i !== idx))
								}>
								<Trash2Icon />
								<span className="sr-only">Remove row</span>
							</Button>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
