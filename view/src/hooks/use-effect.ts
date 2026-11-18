import {useEffect, type EffectCallback} from 'react';

/**
 * Runs an effect only once when the component mounts and cleans it up on unmount.
 *
 * @example
 * ```ts
 * useMountEffect(() => {
 *   console.log('Mounted');
 *   return () => console.log('Unmounted');
 * });
 * ```
 */
export function useMountEffect(effect: EffectCallback) {
	// eslint-disable-next-line react-hooks/exhaustive-deps
	return useEffect(effect, []);
}
