import { createComponent as __vayu_createComponent, template as __vayu_template, bindClass as __vayu_bindClass, insert as __vayu_insert, insertText as __vayu_insertText, on as __vayu_on } from "../../dist/index.js";
import { signal, For } from "../../dist/index.js";
import { buildData } from "./data.js";
export function mountApp(container) {
    const rows = signal([]);
    const selected = signal(null);
    const app = ((() => {
        const _r = __vayu_template("<div><div><button id=\"run\">Create 1,000</button><button id=\"runlots\">Create 10,000</button><button id=\"update\">Update</button><button id=\"swap\">Swap</button><button id=\"clear\">Clear</button></div><table><tbody><!----></tbody></table></div>");
        const _n0 = _r.childNodes[0].childNodes[0];
        const _n1 = _r.childNodes[0].childNodes[1];
        const _n2 = _r.childNodes[0].childNodes[2];
        const _n3 = _r.childNodes[0].childNodes[3];
        const _n4 = _r.childNodes[0].childNodes[4];
        const _n5 = _r.childNodes[1].childNodes[0];
        const _n6 = _r.childNodes[1].childNodes[0].childNodes[0];
        __vayu_on(_n0, "click", (() => rows.set(buildData(1000))));
        __vayu_on(_n1, "click", (() => rows.set(buildData(10000))));
        __vayu_on(_n2, "click", (() => rows.update((r) => r.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row))));
        __vayu_on(_n3, "click", (() => rows.update((r) => { const c = [...r]; const t = c[1]; c[1] = c[998]; c[998] = t; return c; })));
        __vayu_on(_n4, "click", (() => rows.set([])));
        __vayu_insert(_n5, __vayu_createComponent(For, { get "each"() { return (rows); }, "key": "id", "reuseItems": true, get children() {
                return ((row) => ((() => {
                    const _r = __vayu_template("<tr><td><!----></td><td><a><!----></a></td><td><button>x</button></td></tr>");
                    const _n1 = _r.childNodes[0];
                    const _n2 = _r.childNodes[0].childNodes[0];
                    const _n3 = _r.childNodes[1].childNodes[0];
                    const _n4 = _r.childNodes[1].childNodes[0].childNodes[0];
                    const _n5 = _r.childNodes[2].childNodes[0];
                    __vayu_bindClass(_r, () => (selected() === row.id ? "danger" : ""));
                    __vayu_insertText(_n1, () => (row.id), _n2);
                    __vayu_on(_n3, "click", (() => selected.set(row.id)));
                    __vayu_insertText(_n3, () => (row.label), _n4);
                    __vayu_on(_n5, "click", (() => rows.update((r) => r.filter((x) => x.id !== row.id))));
                    return _r;
                })()));
            } }), _n6);
        return _r;
    })());
    container.appendChild(app);
}
