import { template as __vayu_template, insertText as __vayu_insertText, on as __vayu_on } from "../../dist/index.js";
import { signal, computed, mount } from "../../dist/index.js";
function App() {
    const count = signal(0);
    const double = computed(() => count() * 2);
    return (() => {
        const _r = __vayu_template("<button>Count: <!----> / <!----></button>");
        const _n1 = _r.childNodes[1];
        const _n2 = _r.childNodes[3];
        __vayu_on(_r, "click", (() => count.update((n) => n + 1)));
        __vayu_insertText(_r, () => (count), _n1);
        __vayu_insertText(_r, () => (double), _n2);
        return _r;
    })();
}
mount(App, document.getElementById("app"));
