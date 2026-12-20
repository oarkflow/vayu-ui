import 'svelte/internal/init-operations';
import 'svelte/internal/disclose-version';
import * as $ from 'svelte/internal/client';

var root = $.from_html(`<button> </button>`);

export default function Svelte_app($$anchor) {
	let count = $.state(0);
	let double = $.derived(() => $.get(count) * 2);
	var button = root();
	var text = $.only_child(button);

	$.template_effect(() => $.set_text(text, `Count: ${$.get(count) ?? ''} / ${$.get(double) ?? ''}`));
	$.delegated('click', button, () => $.update(count));
	$.append($$anchor, button);
}

$.delegate(['click']);