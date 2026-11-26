import React from 'react';
import type {AnyFieldApi} from '@tanstack/react-form';
import {cn} from '#/lib/utils.ts';
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from '#/widgets/ui/field.tsx';
import {Input} from '#/widgets/ui/input.tsx';
import {getFieldErrors} from './utils.ts';

export interface FormTextFieldProps extends Omit<
	React.ComponentPropsWithoutRef<typeof Input>,
	'children'
> {
	field: AnyFieldApi;
	label?: string;
	description?: string;
	icon?: React.ComponentType<{className?: string}>;
}

/** FormTextField binds an Input to a TanStack Form field with Valibot error display. */
export const FormTextField: React.FC<FormTextFieldProps> = ({
	field,
	label,
	description,
	id = field.name,
	icon: Icon,
	disabled,
	className,
	...props
}) => {
	const errors = getFieldErrors(field);
	const isInvalid = errors.length > 0;

	return (
		<Field data-invalid={isInvalid}>
			{label && (
				<FieldLabel
					htmlFor={id}
					className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
					{label}
				</FieldLabel>
			)}
			<div className="relative">
				{Icon && (
					<span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">
						<Icon className="size-4" />
					</span>
				)}
				<Input
					id={id}
					name={field.name}
					value={field.state.value ?? ''}
					onBlur={field.handleBlur}
					onChange={e => field.handleChange(e.target.value)}
					className={cn(Icon && 'pl-9', className)}
					disabled={disabled}
					aria-invalid={isInvalid}
					{...props}
				/>
			</div>
			{description && !isInvalid && (
				<FieldDescription>{description}</FieldDescription>
			)}
			{isInvalid && <FieldError errors={errors} />}
		</Field>
	);
};
