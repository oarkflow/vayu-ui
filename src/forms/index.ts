// Vayu UI forms: field-level signals, validation, touched/dirty tracking.
import { signal, computed, batch, createContext, useContext, type ReadonlySignal } from "../core/reactive.js";

function getPath(obj: any, path: any) {
  return path.split(".").reduce((o: any, k: any) => (o == null ? o : o[k]), obj);
}
function setPath(obj: any, path: any, value: any) {
  const parts = path.split(".");
  let target = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (target[parts[i]] == null) target[parts[i]] = {};
    target = target[parts[i]];
  }
  target[parts[parts.length - 1]] = value;
}

export function createForm(options: any = {}) {
  const initial = structuredClone(options.initialValues || {});
  const values = signal(structuredClone(initial));
  const errors = signal<any>({});
  const touched = signal<any>({});
  const isSubmitting = signal(false);
  const submitCount = signal(0);
  const fieldCache: any = new Map();

  const validate = async () => {
    if (!options.validate) { errors.set({}); return {}; }
    const result = (await options.validate(values.peek())) || {};
    errors.set(result);
    return result;
  };
  const validateField = async (name: any) => {
    if (!options.validate) return;
    const result = (await options.validate(values.peek())) || {};
    errors.update((e: any) => ({ ...e, [name]: result[name] }));
  };

  function field(name: any) {
    if (fieldCache.has(name)) return fieldCache.get(name);
    const value = computed(() => getPath(values(), name));
    const error = computed(() => errors()[name]);
    const isTouched = computed(() => !!touched()[name]);
    const dirty = computed(() => getPath(values(), name) !== getPath(initial, name));
    const setValue = (v: any) => {
      values.update((vals: any) => {
        const next = structuredClone(vals);
        setPath(next, name, v);
        return next;
      });
      if (options.validateOn === "change") validateField(name);
    };
    const api = {
      name,
      value,
      error,
      touched: isTouched,
      dirty,
      setValue,
      setTouched: (t = true) => touched.update((s: any) => ({ ...s, [name]: t })),
      props: {
        name,
        get value() { return value() ?? ""; },
        onInput: (e: any) => {
          const target = e.target;
          setValue(target.type === "checkbox" ? target.checked : target.value);
        },
        onChange: (e: any) => {
          const target = e.target;
          if (target.type === "checkbox" || target.tagName === "SELECT") {
            setValue(target.type === "checkbox" ? target.checked : target.value);
          }
        },
        onBlur: () => {
          api.setTouched(true);
          if (options.validateOn !== "submit") validateField(name);
        },
      },
    };
    fieldCache.set(name, api);
    return api;
  }

  async function handleSubmit(e: any) {
    if (e?.preventDefault) e.preventDefault();
    submitCount.update((n: any) => n + 1);
    const allTouched: Record<string, boolean> = {};
    for (const key of Object.keys(values.peek())) allTouched[key] = true;
    touched.set(allTouched);
    const errs = await validate();
    if (Object.values(errs).some(Boolean)) {
      options.onInvalid?.(errs);
      return false;
    }
    isSubmitting.set(true);
    try {
      await options.onSubmit?.(structuredClone(values.peek()));
      return true;
    } finally {
      isSubmitting.set(false);
    }
  }

  return {
    values,
    errors,
    touched,
    isSubmitting,
    submitCount,
    isValid: computed(() => !Object.values(errors()).some(Boolean)),
    isDirty: computed(() => JSON.stringify(values()) !== JSON.stringify(initial)),
    field,
    register: field,
    handleSubmit,
    validate,
    setValue: (name: any, v: any) => field(name).setValue(v),
    setError: (name: any, message: any) => errors.update((e: any) => ({ ...e, [name]: message })),
    reset: (next: any) => batch(() => {
      values.set(structuredClone(next || initial));
      errors.set({});
      touched.set({});
      submitCount.set(0);
    }),
  };
}

// Built-in validators: compose with validateWith({ email: [required(), email()] })
export const required = (message = "Required") => (v: any) => (v === "" || v == null ? message : undefined);
export const email = (message = "Invalid email") => (v: any) => (!v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? undefined : message);
export const minLength = (n: any, message = `At least ${n} characters`) => (v: any) => (!v || String(v).length >= n ? undefined : message);
export const maxLength = (n: any, message = `At most ${n} characters`) => (v: any) => (!v || String(v).length <= n ? undefined : message);
export const pattern = (re: any, message = "Invalid format") => (v: any) => (!v || re.test(v) ? undefined : message);
export const min = (n: any, message = `Must be at least ${n}`) => (v: any) => (v === "" || v == null || Number(v) >= n ? undefined : message);
export const max = (n: any, message = `Must be at most ${n}`) => (v: any) => (v === "" || v == null || Number(v) <= n ? undefined : message);

export function validateWith(schema: any) {
  return (values: any) => {
    const errors: Record<string, any> = {};
    for (const field of Object.keys(schema)) {
      const rules = Array.isArray(schema[field]) ? schema[field] : [schema[field]];
      for (const rule of rules) {
        const result = rule(getPath(values, field), values);
        if (result) { errors[field] = result; break; }
      }
    }
    return errors;
  };
}

/** All validators in one place: validators.required(), validators.email(), ... */
export const validators = { required, email, minLength, maxLength, pattern, min, max };

// ---------------------------------------------------------------------------
// React Hook Form-like API: useForm + register + handleSubmit + Controller.
//
//   const { register, handleSubmit, formState } = useForm({ defaultValues });
//   <form onSubmit={handleSubmit(onValid)}>
//     <input {...register("email", { required: "Email is required",
//                                     pattern: { value: /@/, message: "Invalid" } })} />
//     <Show when={formState.errors().email}>{formState.errors().email?.message}</Show>
//   </form>
//
// formState fields are signals (errors(), isSubmitting(), isDirty(), ...)
// because components run once; reading them in JSX updates only that node.
// ---------------------------------------------------------------------------
export interface FieldError { type: string; message: string }
export type RegisterOptions = {
  required?: boolean | string;
  min?: number | { value: number; message: string };
  max?: number | { value: number; message: string };
  minLength?: number | { value: number; message: string };
  maxLength?: number | { value: number; message: string };
  pattern?: RegExp | { value: RegExp; message: string };
  validate?: ((value: any, values: any) => boolean | string | Promise<boolean | string>) |
    Record<string, (value: any, values: any) => boolean | string | Promise<boolean | string>>;
  valueAsNumber?: boolean;
  valueAsDate?: boolean;
  setValueAs?: (value: any) => any;
  disabled?: boolean;
  onChange?: (event: any) => void;
  onBlur?: (event: any) => void;
};
export interface UseFormOptions<T extends Record<string, any> = Record<string, any>> {
  defaultValues?: T;
  mode?: "onSubmit" | "onBlur" | "onChange" | "onTouched" | "all";
  reValidateMode?: "onChange" | "onBlur" | "onSubmit";
  resolver?: (values: T) => Promise<{ values: T; errors: Record<string, FieldError> }> |
    { values: T; errors: Record<string, FieldError> };
  shouldFocusError?: boolean;
}

function clone<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}
function setPathImmutable(obj: any, path: string, value: any): any {
  const parts = path.split(".");
  const root = Array.isArray(obj) ? [...obj] : { ...obj };
  let target: any = root;
  let source: any = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    const nextSource = source?.[key];
    target[key] = Array.isArray(nextSource) ? [...nextSource] : { ...nextSource };
    target = target[key];
    source = nextSource;
  }
  target[parts[parts.length - 1]] = value;
  return root;
}
function ruleValue(rule: any): { value: any; message: string } {
  if (rule && typeof rule === "object" && "value" in rule) return rule;
  return { value: rule, message: "" };
}

export function useForm<T extends Record<string, any> = Record<string, any>>(
  options: UseFormOptions<T> = {},
) {
  const mode = options.mode || "onSubmit";
  const reValidateMode = options.reValidateMode || "onChange";
  let defaultValues: any = clone(options.defaultValues || {});
  const values = signal<any>(clone(defaultValues));
  const errors = signal<Record<string, FieldError>>({});
  const touchedFields = signal<Record<string, boolean>>({});
  const dirtyFields = signal<Record<string, boolean>>({});
  const isSubmitting = signal(false);
  const isSubmitted = signal(false);
  const submitCount = signal(0);
  const rules = new Map<string, RegisterOptions>();
  const refs = new Map<string, any>();
  let submittedOnce = false;

  const isDirty = computed(() => JSON.stringify(values()) !== JSON.stringify(defaultValues));
  const isValid = computed(() => Object.keys(errors()).length === 0);

  function setFieldValue(name: string, value: any, opts: any = {}) {
    values.update((v: any) => setPathImmutable(v, name, value));
    if (opts.shouldDirty !== false) {
      dirtyFields.update((d: any) => ({ ...d, [name]: JSON.stringify(value) !== JSON.stringify(getPath(defaultValues, name)) }));
    }
    if (opts.shouldTouch) touchedFields.update((t: any) => ({ ...t, [name]: true }));
    const el = refs.get(name);
    if (el && el.value !== undefined && document?.activeElement !== el) {
      if (el.type === "checkbox") el.checked = !!value;
      else el.value = value ?? "";
    }
  }

  async function validateField(name: string): Promise<boolean> {
    const rule = rules.get(name) || {};
    const value = getPath(values.peek(), name);
    const all = values.peek();
    let error: FieldError | undefined;
    const empty = value === "" || value == null || (Array.isArray(value) && value.length === 0);
    if (rule.required && empty) {
      error = { type: "required", message: typeof rule.required === "string" ? rule.required : "This field is required" };
    } else if (!empty) {
      if (rule.min !== undefined) {
        const { value: minV, message } = ruleValue(rule.min);
        if (Number(value) < minV) error = { type: "min", message: message || `Must be at least ${minV}` };
      }
      if (!error && rule.max !== undefined) {
        const { value: maxV, message } = ruleValue(rule.max);
        if (Number(value) > maxV) error = { type: "max", message: message || `Must be at most ${maxV}` };
      }
      if (!error && rule.minLength !== undefined) {
        const { value: minL, message } = ruleValue(rule.minLength);
        if (String(value).length < minL) error = { type: "minLength", message: message || `At least ${minL} characters` };
      }
      if (!error && rule.maxLength !== undefined) {
        const { value: maxL, message } = ruleValue(rule.maxLength);
        if (String(value).length > maxL) error = { type: "maxLength", message: message || `At most ${maxL} characters` };
      }
      if (!error && rule.pattern !== undefined) {
        const { value: re, message } = ruleValue(rule.pattern);
        if (!re.test(String(value))) error = { type: "pattern", message: message || "Invalid format" };
      }
      if (!error && rule.validate) {
        const validators = typeof rule.validate === "function"
          ? { validate: rule.validate } : rule.validate;
        for (const [key, fn] of Object.entries(validators)) {
          const result = await fn(value, all);
          if (result === false) { error = { type: key, message: "Invalid value" }; break; }
          if (typeof result === "string") { error = { type: key, message: result }; break; }
        }
      }
    }
    errors.update((e: any) => {
      const next = { ...e };
      if (error) next[name] = error; else delete next[name];
      return next;
    });
    return !error;
  }

  async function validateAll(): Promise<boolean> {
    if (options.resolver) {
      const result = await options.resolver(clone(values.peek()));
      errors.set(result.errors || {});
      return Object.keys(result.errors || {}).length === 0;
    }
    let ok = true;
    for (const name of rules.keys()) {
      if (!(await validateField(name))) ok = false;
    }
    return ok;
  }

  function shouldValidate(eventType: "change" | "blur"): boolean {
    if (submittedOnce) return reValidateMode === "onChange" ? eventType === "change" : eventType === "blur";
    if (mode === "all") return true;
    if (mode === "onChange") return eventType === "change";
    if (mode === "onBlur") return eventType === "blur";
    if (mode === "onTouched") return eventType === "blur" || !!touchedFields.peek()[eventType as any];
    return false;
  }

  function register(name: string, registerOptions: RegisterOptions = {}) {
    rules.set(name, registerOptions);
    if (getPath(values.peek(), name) === undefined && getPath(defaultValues, name) !== undefined) {
      setFieldValue(name, clone(getPath(defaultValues, name)), { shouldDirty: false });
    }
    return {
      name,
      ref: (el: any) => {
        if (el) {
          refs.set(name, el);
          const current = getPath(values.peek(), name);
          if (current !== undefined) {
            if (el.type === "checkbox") el.checked = !!current;
            else if (el.value !== undefined) el.value = current ?? "";
          }
        } else refs.delete(name);
      },
      onChange: (event: any) => {
        const target = event?.target ?? event;
        let value = target?.type === "checkbox" ? target.checked : target?.value;
        if (registerOptions.valueAsNumber) value = value === "" ? NaN : Number(value);
        if (registerOptions.valueAsDate) value = value ? new Date(value) : null;
        if (registerOptions.setValueAs) value = registerOptions.setValueAs(value);
        setFieldValue(name, value);
        registerOptions.onChange?.(event);
        if (shouldValidate("change") || (mode === "onTouched" && touchedFields.peek()[name])) validateField(name);
      },
      onBlur: (event: any) => {
        touchedFields.update((t: any) => ({ ...t, [name]: true }));
        registerOptions.onBlur?.(event);
        if (shouldValidate("blur")) validateField(name);
      },
      disabled: registerOptions.disabled,
      // Expose validation state to assistive technology (spread onto the input).
      "aria-invalid": () => (errors()[name] ? "true" : undefined),
      "aria-required": registerOptions.required ? "true" : undefined,
    };
  }

  function handleSubmit(
    onValid: (values: T, event?: any) => any,
    onInvalid?: (errors: Record<string, FieldError>, event?: any) => any,
  ) {
    return async (event?: any) => {
      event?.preventDefault?.();
      submitCount.update((n: number) => n + 1);
      const allTouched: Record<string, boolean> = {};
      for (const name of rules.keys()) allTouched[name] = true;
      touchedFields.update((t: any) => ({ ...t, ...allTouched }));
      const ok = await validateAll();
      submittedOnce = true;
      isSubmitted.set(true);
      if (!ok) {
        if (options.shouldFocusError !== false) {
          const first = Object.keys(errors.peek())[0];
          refs.get(first)?.focus?.();
        }
        await onInvalid?.(errors.peek(), event);
        return false;
      }
      isSubmitting.set(true);
      try {
        await onValid(clone(values.peek()), event);
        return true;
      } finally {
        isSubmitting.set(false);
      }
    };
  }

  function watch(name?: string): ReadonlySignal<any> {
    if (!name) return values;
    return computed(() => getPath(values(), name));
  }

  const api: any = {
    register,
    handleSubmit,
    watch,
    control: null as any,
    formState: {
      errors, touchedFields, dirtyFields, isSubmitting, isSubmitted,
      submitCount, isDirty, isValid,
      isLoading: signal(false),
    },
    getValues: (name?: string) => name ? clone(getPath(values.peek(), name)) : clone(values.peek()),
    getFieldState: (name: string) => ({
      error: errors.peek()[name],
      isTouched: !!touchedFields.peek()[name],
      isDirty: !!dirtyFields.peek()[name],
      invalid: !!errors.peek()[name],
    }),
    setValue: (name: string, value: any, opts: any = {}) => {
      setFieldValue(name, value, opts);
      if (opts.shouldValidate) validateField(name);
    },
    setError: (name: string, error: FieldError) =>
      errors.update((e: any) => ({ ...e, [name]: error })),
    clearErrors: (name?: string | string[]) => {
      if (!name) { errors.set({}); return; }
      const names = Array.isArray(name) ? name : [name];
      errors.update((e: any) => {
        const next = { ...e };
        for (const n of names) delete next[n];
        return next;
      });
    },
    trigger: async (name?: string | string[]) => {
      if (!name) return validateAll();
      const names = Array.isArray(name) ? name : [name];
      let ok = true;
      for (const n of names) if (!(await validateField(n))) ok = false;
      return ok;
    },
    reset: (nextValues?: any) => {
      if (nextValues !== undefined) defaultValues = clone(nextValues);
      values.set(clone(defaultValues));
      errors.set({});
      touchedFields.set({});
      dirtyFields.set({});
      isSubmitted.set(false);
      submitCount.set(0);
      submittedOnce = false;
      for (const [name, el] of refs) {
        const current = getPath(defaultValues, name);
        if (el.type === "checkbox") el.checked = !!current;
        else if (el.value !== undefined) el.value = current ?? "";
      }
    },
    unregister: (name: string) => { rules.delete(name); refs.delete(name); },
    setFocus: (name: string) => refs.get(name)?.focus?.(),
    // internal hooks for Controller/useFieldArray
    _values: values, _rules: rules, _validateField: validateField,
    _setFieldValue: setFieldValue, _errors: errors, _touched: touchedFields,
  };
  api.control = api;
  return api;
}

export type UseFormReturn<T extends Record<string, any> = Record<string, any>> =
  ReturnType<typeof useForm<T>>;

const FormContext = createContext<any>(null);
export function FormProvider(props: { form?: any; children?: any } & Record<string, any>) {
  const form = props.form || props;
  return FormContext.Provider({ value: form, children: props.children });
}
export function useFormContext(): any {
  return useContext(FormContext);
}

/** Controlled component bridge, like React Hook Form's Controller. */
export function Controller(props: {
  name: string;
  control: any;
  rules?: RegisterOptions;
  defaultValue?: any;
  render: (args: { field: any; fieldState: any; formState: any }) => any;
}) {
  const form = props.control;
  if (props.defaultValue !== undefined &&
      getPath(form._values.peek(), props.name) === undefined) {
    form._setFieldValue(props.name, clone(props.defaultValue), { shouldDirty: false });
  }
  const registered = form.register(props.name, props.rules || {});
  const field = {
    name: props.name,
    get value() { return getPath(form._values(), props.name); },
    onChange: registered.onChange,
    onBlur: registered.onBlur,
    ref: registered.ref,
  };
  const fieldState = {
    get error() { return form.formState.errors()[props.name]; },
    get isTouched() { return !!form.formState.touchedFields()[props.name]; },
    get isDirty() { return !!form.formState.dirtyFields()[props.name]; },
    get invalid() { return !!form.formState.errors()[props.name]; },
  };
  return props.render({ field, fieldState, formState: form.formState });
}

export function useController(props: {
  name: string; control: any; rules?: RegisterOptions; defaultValue?: any;
}) {
  let result: any;
  Controller({ ...props, render: (args: any) => { result = args; return null; } });
  return result;
}

/** Dynamic field arrays, like React Hook Form's useFieldArray. */
export function useFieldArray(props: { control: any; name: string }) {
  const form = props.control;
  let counter = 0;
  const withIds = (items: any[]) => items.map((item: any) =>
    item && typeof item === "object" && item.id ? item : { ...(item || {}), id: `field-${++counter}` });
  if (!Array.isArray(getPath(form._values.peek(), props.name))) {
    form._setFieldValue(props.name, [], { shouldDirty: false });
  } else {
    form._setFieldValue(props.name, withIds(getPath(form._values.peek(), props.name)), { shouldDirty: false });
  }
  const fields = computed(() => getPath(form._values(), props.name) || []);
  const update = (next: any[]) => form._setFieldValue(props.name, withIds(next));
  return {
    fields,
    append: (item: any) => update([...fields.peek(), item]),
    prepend: (item: any) => update([item, ...fields.peek()]),
    insert: (index: number, item: any) => {
      const next = [...fields.peek()]; next.splice(index, 0, item); update(next);
    },
    remove: (index?: number | number[]) => {
      if (index === undefined) { update([]); return; }
      const indexes = new Set(Array.isArray(index) ? index : [index]);
      update(fields.peek().filter((_item: any, i: number) => !indexes.has(i)));
    },
    swap: (a: number, b: number) => {
      const next = [...fields.peek()];
      [next[a], next[b]] = [next[b], next[a]];
      update(next);
    },
    move: (from: number, to: number) => {
      const next = [...fields.peek()];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      update(next);
    },
    update: (index: number, item: any) => {
      const next = [...fields.peek()]; next[index] = item; update(next);
    },
    replace: (items: any[]) => update(items),
  };
}
