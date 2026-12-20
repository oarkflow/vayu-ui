import { Button, DatePicker, createSignal } from "vayu-ui";

declare global {
  namespace JSX {
    interface IntrinsicElements {
      "vayu-widget": { "data-state"?: "ready" | "busy" };
    }
  }
}

const [count] = createSignal(0);
const valid = <>
  <button type="button" aria-pressed="false" onClick={(event) => { if (event.currentTarget instanceof HTMLButtonElement) event.currentTarget.disabled = true; }}>Click {count}</button>
  <input type="email" required autoComplete="email" />
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 1h22v22H1z" /></svg>
  <vayu-widget data-state="ready" />
  <Button variant="outline" loading={count() > 0} onClick={(event) => event.preventDefault()}>Save</Button>
  <DatePicker numberOfMonths={2} defaultValue={new Date(2026, 0, 1)} onValueChange={(date) => date?.getFullYear()} />
</>;

// @ts-expect-error button type is a constrained HTML value
const invalidButtonType = <button type="danger" />;
// @ts-expect-error misspelled built-in elements are rejected
const invalidElement = <buton />;
// @ts-expect-error Button variants must be strings
const invalidButtonVariant = <Button variant={42} />;
// @ts-expect-error DatePicker month count must be numeric
const invalidDatePicker = <DatePicker numberOfMonths="two" />;

void [valid, invalidButtonType, invalidElement, invalidButtonVariant, invalidDatePicker];
