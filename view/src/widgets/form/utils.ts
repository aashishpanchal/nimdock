import type {AnyFieldApi} from '@tanstack/react-form';

/**
 * getFieldErrors extracts validation errors from a form field.
 * Errors display after blur or submit to avoid noisy mid-typing messages.
 */
export function getFieldErrors(field: AnyFieldApi) {
	const isBlurred = field.state.meta.isBlurred;
	const isSubmitted = (field.form?.state?.submissionAttempts ?? 0) > 0;
	if ((!isBlurred && !isSubmitted) || !field.state.meta.errors?.length) {
		return [];
	}
	return field.state.meta.errors.map(err =>
		typeof err === 'string' ? {message: err} : (err as {message?: string}),
	);
}

/**
 * handleSubmit wraps form submission by preventing default browser submit,
 * stopping propagation, and invoking form.handleSubmit().
 */
export function handleSubmit(
	target:
		| {handleSubmit: () => void | Promise<unknown>}
		| ((e: React.SyntheticEvent) => void | Promise<unknown>),
) {
	return (e: React.SyntheticEvent) => {
		e.preventDefault();
		e.stopPropagation();
		if (typeof target === 'function') {
			void target(e);
		} else {
			void target.handleSubmit();
		}
	};
}
