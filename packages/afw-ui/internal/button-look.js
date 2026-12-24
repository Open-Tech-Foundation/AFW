// The buttons that open and close things (DialogTrigger, DialogClose, PopoverTrigger…) take
// Button's `variant`, `tone` and `size`. With any of them they carry its class and hooks, so a
// theme styles them once; with none they stay the plain part they were.

const styled = (variant, tone, size) => Boolean(variant || tone || size);

export const buttonClass = (variant, tone, size) => (styled(variant, tone, size) ? "afw-ui-button" : undefined);

/** Button's own default when only a tone or a size is given. */
export const buttonVariant = (variant, tone, size) => variant ?? (styled(variant, tone, size) ? "secondary" : undefined);
