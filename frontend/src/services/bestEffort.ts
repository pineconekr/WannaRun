export type OptionalData<T> = { state: 'loading' } | { state: 'unavailable' } | { state: 'ready'; value: T };

export const LOADING: OptionalData<never> = { state: 'loading' };
export const UNAVAILABLE: OptionalData<never> = { state: 'unavailable' };

export function optionalValue<T>(data: OptionalData<T>): T | null {
  return data.state === 'ready' ? data.value : null;
}

export function loadOptional<T>(request: Promise<T>, apply: (data: OptionalData<T>) => void): void {
  request.then(value => apply({ state: 'ready', value }), () => apply(UNAVAILABLE));
}

const prefetchFailureIsHarmless = () => undefined;

export function prefetch(request: Promise<unknown>): void {
  request.catch(prefetchFailureIsHarmless);
}
