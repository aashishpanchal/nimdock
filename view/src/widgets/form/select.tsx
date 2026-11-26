import React from 'react';
import type {AnyFieldApi} from '@tanstack/react-form';
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from '#/widgets/ui/field.tsx';
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '#/widgets/ui/select.tsx';
import {getFieldErrors} from './utils.ts';

export interface SelectOption {
	label: string;
	value: string;
}

export interface FormSelectFieldProps {
	field: AnyFieldApi;
	label?: string;
	description?: string;
	options: SelectOption[];
	disabled?: boolean;
	triggerClassName?: string;
}

/** FormSelectField binds a shadcn Select dropdown to a string TanStack Form field. */
export const FormSelectField: React.FC<FormSelectFieldProps> = ({
	field,
	label,
	description,
	options,
	disabled,
	triggerClassName,
}) => {
	const errors = getFieldErrors(field);
	const isInvalid = errors.length > 0;

	return (
		<Field data-invalid={isInvalid}>
			{label && (
				<FieldLabel className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
					{label}
				</FieldLabel>
			)}
			<Select
				items={options}
				value={String(field.state.value ?? '')}
				onValueChange={val => {
					if (val) {
						field.handleChange(val);
						field.handleBlur();
					}
				}}
				disabled={disabled}>
				<SelectTrigger
					className={triggerClassName}
					aria-invalid={isInvalid}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectGroup>
						{options.map(opt => (
							<SelectItem key={opt.value} value={opt.value}>
								{opt.label}
							</SelectItem>
						))}
					</SelectGroup>
				</SelectContent>
			</Select>
			{description && !isInvalid && (
				<FieldDescription>{description}</FieldDescription>
			)}
			{isInvalid && <FieldError errors={errors} />}
		</Field>
	);
};
