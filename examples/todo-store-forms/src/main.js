import { h, mount, For, Show, computed, defineStore, createForm, validateWith, required, minLength } from "../../../dist/index.js";

const useTodos = defineStore("todos", {
  state: () => ({ items: [{ id: 1, text: "Learn Vayu UI", done: false }], nextId: 2 }),
  getters: { remaining: (s) => s.items.filter((t) => !t.done).length },
  actions: {
    add(text) { this.items = [...this.items, { id: this.nextId++, text, done: false }]; },
    toggle(id) { this.items = this.items.map((t) => t.id === id ? { ...t, done: !t.done } : t); },
    remove(id) { this.items = this.items.filter((t) => t.id !== id); },
  },
});

function App() {
  const todos = useTodos();
  const form = createForm({
    initialValues: { text: "" },
    validate: validateWith({ text: [required(), minLength(2)] }),
    onSubmit: ({ text }) => { todos.add(text); form.reset(); },
  });
  const field = form.field("text");
  return h("main", null,
    h("h1", null, "Todos (", () => todos.remaining, " remaining)"),
    h("form", { onSubmit: form.handleSubmit },
      h("input", { ...field.props, placeholder: "New todo" }),
      h("button", { type: "submit" }, "Add"),
      h(Show, { when: () => field.touched() && field.error() },
        () => h("p", { class: "error" }, field.error))),
    h("ul", null,
      h(For, { each: () => todos.items, key: "id", fallback: h("li", null, "Nothing yet") },
        (todo) => h("li", null,
          h("input", { type: "checkbox", checked: todo.done, onChange: () => todos.toggle(todo.id) }),
          h("span", { style: todo.done ? "text-decoration:line-through" : "" }, todo.text),
          h("button", { onClick: () => todos.remove(todo.id) }, "x")))));
}
mount(App, document.getElementById("app"));
