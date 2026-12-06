// Drop trailing Pandoc/attr_list heading attributes such as `## Lời cảm ơn {.unnumbered}`.
// MkDocs' attr_list consumed them; Starlight would render them as text. Source files stay untouched.
const TRAILING_ATTRS = /\s*\{[.#][^{}]*\}\s*$/;

export default function remarkStripHeadingAttrs() {
	const walk = (node) => {
		if (node.type === 'heading') {
			const last = node.children.at(-1);
			if (last?.type === 'text') last.value = last.value.replace(TRAILING_ATTRS, '');
			return;
		}
		node.children?.forEach(walk);
	};
	return walk;
}
