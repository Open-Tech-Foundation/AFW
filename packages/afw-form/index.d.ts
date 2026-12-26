// Types for @opentf/afw-form: path-based reactive forms over AFW's signals.

export { signal, computed, batch, effect, untracked, reactive, getCurrentInstance } from "@opentf/afw";

/** When the form validates. */
export type ValidationMode = "onChange" | "onBlur" | "onSubmit";
/** When the form validates again once a field has an error. */
export type ReValidationMode = "onChange" | "onBlur";

type Leaf = Date | Blob | RegExp | ReadonlyMap<any, any> | ReadonlySet<any> | ((...args: any) => any);

/**
 * The dotted paths of `T`: `"user"`, `"user.name"`, `"items.0.qty"`. Any string where the values'
 * type says nothing (`any`, `unknown`), and below six levels.
 */
export type FieldPath<T, Depth extends unknown[] = []> = [T] extends [never]
  ? string
  : unknown extends T
    ? string
    : Depth["length"] extends 6
      ? string
      : T extends Leaf | string | number | boolean | bigint | symbol | null | undefined
        ? never
        : T extends ReadonlyArray<infer Item>
          ? `${number}` | `${number}.${FieldPath<NonNullable<Item>, [...Depth, unknown]>}`
          : {
              [K in keyof T & (string | number)]-?:
                | `${K}`
                | `${K}.${FieldPath<NonNullable<T[K]>, [...Depth, unknown]>}`;
            }[keyof T & (string | number)];

/** The type of the value at a path of `T`. */
export type FieldValue<T, Path extends string> = unknown extends T
  ? any
  : T extends null | undefined
    ? never
    : Path extends `${infer Head}.${infer Rest}`
      ? FieldValue<ValueAt<T, Head>, Rest>
      : ValueAt<T, Path>;
type ValueAt<T, Key extends string> = T extends ReadonlyArray<infer Item>
  ? Item
  : Key extends keyof T
    ? T[Key]
    : Key extends `${infer N extends number}`
      ? N extends keyof T
        ? T[N]
        : any
      : any;

/** What `list(path)` returns. An `index` outside the list changes nothing. */
export interface FormList<Item = any> {
  /** Add a row at the end. */
  append(value: Item): void;
  /** Add a row before the one at `index`. */
  insert(index: number, value: Item): void;
  /** Remove a row. */
  remove(index: number): void;
  /** Move a row to another place. */
  move(from: number, to: number): void;
}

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

/** What a validator function gets next to the values. */
export interface ValidationContext<T = any> {
  /** Aborted once the result is no longer needed: the field was edited, or is checked again. */
  readonly signal: AbortSignal;
  /** The field being checked, `""` for the whole form. Only errors of that field are used. */
  readonly path: FieldPath<T> | "";
}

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
  validate?: (values: T, context: ValidationContext<T>) => FormErrors | undefined | null | Promise<FormErrors | undefined | null>;
  /** Returns `{ errors }`, the shape schema resolvers produce. May be async. */
  validator?: (values: T, context: ValidationContext<T>) => { errors?: FormErrors } | Promise<{ errors?: FormErrors }>;
  /** When to validate: a mode, or a signal holding one. Default `"onBlur"`. */
  mode?: ValidationMode | { value: ValidationMode | undefined };
  /** When to validate again after the first error. Default `"onChange"`. */
  reValidateMode?: ReValidationMode | { value: ReValidationMode | undefined };
  /**
   * Wait until there was no edit for this many milliseconds before checking after one. Leaving a
   * field and submitting check at once. Default `0`.
   */
  debounce?: number;
  /** Move the focus to the first field with an error when a submit is refused. Default `true`. */
  focusError?: boolean;
  /** Identifies the form within its component, in place of its call position. */
  key?: string | number;
}

/** What `register(path)` returns: spread it onto an input, or a field of `@opentf/afw-ui`. */
export interface FieldBinding<Path extends string = string> {
  /** The field path. */
  name: Path;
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
  register<P extends FieldPath<T>>(path: P): FieldBinding<P>;
  /** Add, remove and move the rows of a list; their errors and touched flags go with them. */
  list<P extends FieldPath<T>>(path: P): FormList<NonNullable<FieldValue<T, P>> extends ReadonlyArray<infer Item> ? Item : never>;
  /** A submit handler: validates, then calls `fn` with the values (a schema's output) only when the form is valid. */
  handleSubmit(fn: (values: Output) => unknown): (event?: Event) => Promise<void>;
  /** Reset to the initial values, or to `values`, which become the new baseline. */
  reset(values?: Initial): void;
  /** Set a field's error from outside the validator; an empty message clears it. The path `""` is the form. */
  setError<P extends FieldPath<T>>(path: P | "", message?: string | null): void;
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
