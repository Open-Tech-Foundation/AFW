// Types for @opentf/afw-form: path-based reactive forms over AFW's signals.

export { signal, computed, batch, effect, untracked, reactive, getCurrentInstance } from "@opentf/afw";

/** When the form validates. */
export type ValidationMode = "onChange" | "onBlur" | "onSubmit";
/** When the form validates again once a field has an error. */
export type ReValidationMode = "onChange" | "onBlur";

/**
 * Errors keyed by field path, as nested objects: `{ email: "Required", user: { name: "Too short" } }`.
 * A falsy leaf means no error, a key may be a dotted path (`"user.name"`), and the key `""` is
 * the error of the form as a whole.
 */
export interface FormErrors {
  [path: string]: string | false | null | undefined | FormErrors;
}

/** A schema of any Standard Schema library (zod, valibot, arktype…): https://standardschema.dev */
export interface FormSchema<Input = unknown, Output = Input> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => SchemaResult<Output> | Promise<SchemaResult<Output>>;
    readonly types?: { readonly input: Input; readonly output: Output } | undefined;
  };
}

/** What a schema, or a server function's `issues`, says is wrong. */
export interface FormIssue {
  readonly message: string;
  /** Where; none for the form as a whole. */
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined;
}

type SchemaResult<Output> =
  | { readonly value: Output; readonly issues?: undefined }
  | { readonly issues: ReadonlyArray<FormIssue> };

type SchemaTypes<S extends FormSchema<any, any>> = NonNullable<S["~standard"]["types"]>;
type AsObject<T> = T extends object ? T : Record<string, any>;

/** Starting values for a schema's form: a field may be left out, such as a choice not made yet. */
export type PartialValues<T> = T extends ReadonlyArray<any> | Date | Blob | ((...args: any) => any)
  ? T
  : T extends object
    ? { [K in keyof T]?: PartialValues<T[K]> }
    : T;

export interface SchemaFormOptions<S extends FormSchema<any, any>>
  extends Omit<FormOptions<any>, "initialValues" | "validate" | "validator" | "schema"> {
  /** Checks the values, and gives the submit handler its output. May be async. */
  schema: S;
  /** The starting values, as the schema's input. */
  initialValues?: PartialValues<AsObject<SchemaTypes<S>["input"]>>;
  validate?: undefined;
  validator?: undefined;
}

export interface FormOptions<T extends object> {
  /** The starting values; they also set the shape `register` paths address. */
  initialValues?: T;
  schema?: undefined;
  /** Returns the errors object directly. May be async. */
  validate?: (values: T) => FormErrors | undefined | null | Promise<FormErrors | undefined | null>;
  /** Returns `{ errors }`, the shape schema resolvers produce. May be async. */
  validator?: (values: T) => { errors?: FormErrors } | Promise<{ errors?: FormErrors }>;
  /** When to validate: a mode, or a signal holding one. Default `"onBlur"`. */
  mode?: ValidationMode | { value: ValidationMode | undefined };
  /** When to validate again after the first error. Default `"onChange"`. */
  reValidateMode?: ReValidationMode | { value: ReValidationMode | undefined };
  /** Move the focus to the first field with an error when a submit is refused. Default `true`. */
  focusError?: boolean;
  /** Identifies the form within its component, in place of its call position. */
  key?: string | number;
}

/** What `register(path)` returns: spread it onto an input, or a field of `@opentf/afw-ui`. */
export interface FieldBinding {
  /** The field path. */
  name: string;
  /** The current value (`""` before the field has one). */
  value: any;
  /** The current value, read as a boolean by checkboxes. */
  checked: any;
  /** The field's current error, if any. */
  error: { readonly value: string | undefined };
  /** Whether the field has been blurred. */
  isTouched: { readonly value: boolean };
  /** Writes the input's value (or `checked`) back to the form. */
  oninput: (event: Event) => void;
  /** Writes any value back to the form: for components that report one, such as a number or a list. */
  onValueChange: (value: any) => void;
  /** Marks the field touched and runs `onBlur` validation. */
  onblur: () => void;
}

export interface Form<T extends object, Output = T, Initial = T> {
  /** Bind a field by dotted path: `register("user.name")`, `register("items.0.qty")`. */
  register(path: string): FieldBinding;
  /** A submit handler: validates, then calls `fn` with the values (a schema's output) only when the form is valid. */
  handleSubmit(fn: (values: Output) => unknown): (event?: Event) => Promise<void>;
  /** Reset to the initial values, or to `values`, which become the new baseline. */
  reset(values?: Initial): void;
  /** Set a field's error from outside the validator; an empty message clears it. The path `""` is the form. */
  setError(path: string, message?: string | null): void;
  /** Replace all errors: with a server function's `issues`, or an errors object. */
  setErrors(errors: ReadonlyArray<FormIssue> | FormErrors): void;
  /** The current values, reactive per path. */
  readonly values: T;
  /** The current errors, keyed by path, reactive per path. */
  readonly errors: FormErrors;
  /** The error of the form as a whole: an issue without a path, or `setError("", message)`. */
  readonly formError: string | undefined;
  /** Which fields have been blurred, mirroring the values' shape. */
  readonly touched: Record<string, any>;
  /** Which top-level fields differ from the baseline. */
  readonly changed: Record<string, boolean>;
  /** No errors are set. */
  readonly isValid: boolean;
  /** The values differ from the baseline. */
  readonly isChanged: boolean;
  /** At least one field has been blurred. */
  readonly isTouched: boolean;
  /** A submit handler is running. */
  readonly isSubmitting: boolean;
  /** An async validator is running. */
  readonly isValidating: boolean;
  /** A submit has completed. */
  readonly isSubmitted: boolean;
  /** The number of submit attempts. */
  readonly submitCount: number;
}

/** Create a form checked by a Standard Schema; its submit handler gets the schema's output. */
export function createForm<S extends FormSchema<any, any>>(
  options: SchemaFormOptions<S>,
): Form<AsObject<SchemaTypes<S>["input"]>, SchemaTypes<S>["output"], PartialValues<AsObject<SchemaTypes<S>["input"]>>>;
/** Create a form, stable across re-runs of the component body that calls it. */
export function createForm<T extends object = Record<string, any>>(options?: FormOptions<T>): Form<T>;
