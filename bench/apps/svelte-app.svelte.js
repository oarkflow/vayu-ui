import 'svelte/internal/init-operations';
import 'svelte/internal/disclose-version';
import * as $ from 'svelte/internal/client';
import { buildData } from "./data.js";

var root = $.from_html(`<tr><td> </td><td><a> </a></td><td><button>x</button></td></tr>`);
var root_1 = $.from_html(`<div><div><button id="run">Create 1,000</button> <button id="runlots">Create 10,000</button> <button id="update">Update</button> <button id="swap">Swap</button> <button id="clear">Clear</button></div> <table><tbody></tbody></table></div>`);

export default function Svelte_app($$anchor, $$props) {
	$.push($$props, true);

	let rows = $.state($.proxy([]));
	let selected = $.state(null);
	var div = root_1();
	var div_1 = $.child(div);
	var button = $.child(div_1);
	var button_1 = $.sibling(button, 2);
	var button_2 = $.sibling(button_1, 2);
	var button_3 = $.sibling(button_2, 2);
	var button_4 = $.sibling(button_3, 2);

	$.reset(div_1);

	var table = $.sibling(div_1, 2);
	var tbody = $.child(table);

	$.each(tbody, 21, () => $.get(rows), (row) => row.id, ($$anchor, row) => {
		var tr = root();
		var td = $.child(tr);
		var text = $.only_child(td, true);
		var td_1 = $.sibling(td);
		var a = $.child(td_1);
		var text_1 = $.only_child(a, true);

		$.reset(td_1);

		var td_2 = $.sibling(td_1);
		var button_5 = $.only_child(td_2);

		$.reset(tr);

		$.template_effect(() => {
			$.set_class(tr, 1, $.clsx($.get(selected) === $.get(row).id ? "danger" : ""));
			$.set_text(text, $.get(row).id);
			$.set_text(text_1, $.get(row).label);
		});

		$.delegated('click', a, () => $.set(selected, $.get(row).id, true));
		$.delegated('click', button_5, () => $.set(rows, $.get(rows).filter((x) => x.id !== $.get(row).id), true));
		$.append($$anchor, tr);
	});

	$.reset(tbody);
	$.reset(table);
	$.reset(div);
	$.delegated('click', button, () => $.set(rows, buildData(1000), true));
	$.delegated('click', button_1, () => $.set(rows, buildData(10000), true));
	$.delegated('click', button_2, () => $.set(rows, $.get(rows).map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row), true));

	$.delegated('click', button_3, () => {
		const c = [...$.get(rows)];
		const t = c[1];

		c[1] = c[998];
		c[998] = t;
		$.set(rows, c, true);
	});

	$.delegated('click', button_4, () => $.set(rows, [], true));
	$.append($$anchor, div);
	$.pop();
}

$.delegate(['click']);