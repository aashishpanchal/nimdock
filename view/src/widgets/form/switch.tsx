import React from 'react';
import type {AnyFieldApi} from '@tanstack/react-form';
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from '#/widgets/ui/field.tsx';
import {Switch} from '#/widgets/ui/switch.tsx';
import {getFieldErrors} from './utils.ts';

export interface FormSwitchFieldProps {
	field: AnyFieldApi;
	label: string;
	id?: string;
	description?: string;
	disabled?: boolean;
}

/** FormSwitchField binds a Switch toggle to a boolean TanStack Form field. */
export const FormSwitchField: React.FC<FormSwitchFieldProps> = ({
	field,
	label,
	id = field.name,
	description,
	disabled,
}) => {
	const errors = getFieldErrors(field);
	const isInvalid = errors.length > 0;

	return (
		<Field orientation="horizontal" data-invalid={isInvalid}>
			<div className="flex flex-col gap-1">
				<FieldLabel
					htmlFor={id}
					className="cursor-pointer text-xs font-medium">
					{label}
				</FieldLabel>
				{description && (
					<FieldDescription className="text-xs">
						{description}
					</FieldDescription>
				)}
			</div>
			<Switch
				id={id}
				checked={Boolean(field.state.value)}
				onCheckedChange={checked => field.handleChange(checked)}
				disabled={disabled}
			/>
			{isInvalid && <FieldError errors={errors} />}
		</Field>
	);
};
