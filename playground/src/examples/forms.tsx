import { useState, Show, For, Controller, useForm, useFieldArray } from "vayu";
import { Button } from "@/components";

export function FormsExample() {
  const form = useForm({
    defaultValues: { name: "", email: "", plan: "pro", newsletter: true, members: [{ email: "" }] },
    mode: "onTouched",
  });
  const { register, handleSubmit, formState } = form;
  const members = useFieldArray({ control: form.control, name: "members" });
  const [result, setResult] = useState("");
  const inputClass =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800";
  const errorClass = "mt-1 block text-xs text-red-600";
  const emailPattern = { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Invalid email" };
  return (
    <form
      class="space-y-4"
      onSubmit={handleSubmit(
        (values: any) => setResult(JSON.stringify(values, null, 2)),
        () => setResult(""),
      )}
    >
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium">Name</span>
          <input
            {...register("name", { required: "Name is required", minLength: { value: 2, message: "At least 2 characters" } })}
            class={inputClass}
            placeholder="Ada"
            aria-describedby={() => (formState.errors().name ? "name-error" : undefined)}
          />
          <Show when={() => formState.errors().name}>
            <span id="name-error" role="alert" class={errorClass}>{() => formState.errors().name?.message}</span>
          </Show>
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium">Email</span>
          <input
            {...register("email", { required: "Email is required", pattern: emailPattern })}
            class={inputClass}
            placeholder="ada@example.com"
            aria-describedby={() => (formState.errors().email ? "email-error" : undefined)}
          />
          <Show when={() => formState.errors().email}>
            <span id="email-error" role="alert" class={errorClass}>{() => formState.errors().email?.message}</span>
          </Show>
        </label>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <Controller
          name="plan"
          control={form.control}
          render={({ field }: any) => (
            <label class="block">
              <span class="mb-1 block text-sm font-medium">Plan (Controller)</span>
              <select value={field.value} onChange={field.onChange} onBlur={field.onBlur} class={inputClass}>
                <option value="free">Free</option>
                <option value="pro">Pro</option>
                <option value="team">Team</option>
              </select>
            </label>
          )}
        />
        <label class="flex items-center gap-2 pt-7 text-sm">
          <input type="checkbox" {...register("newsletter")} class="h-4 w-4 accent-blue-600" />
          Subscribe to newsletter
        </label>
      </div>
      <fieldset class="space-y-2">
        <legend class="text-sm font-medium">Team members (useFieldArray)</legend>
        <For each={() => members.fields()} key="id">
          {(_member: any, index: any) => (
            <div class="flex gap-2">
              <input
                {...register(`members.${index()}.email`, { pattern: emailPattern })}
                class={inputClass}
                placeholder="member@example.com"
              />
              <Button variant="ghost" onClick={() => members.remove(index())}>Remove</Button>
            </div>
          )}
        </For>
        <Button variant="ghost" onClick={() => members.append({ email: "" })}>+ Add member</Button>
      </fieldset>
      <div class="flex items-center gap-3">
        <Button>{() => (formState.isSubmitting() ? "Submitting…" : "Submit")}</Button>
        <Button variant="ghost" onClick={() => { form.reset(); setResult(""); }}>Reset</Button>
        <span class="text-xs text-slate-500">
          {() => `dirty: ${formState.isDirty()} · submits: ${formState.submitCount()}`}
        </span>
      </div>
      <Show when={() => result()}>
        <pre tabindex="0" class="overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-green-300">{result}</pre>
      </Show>
    </form>
  );
}
