// Horizontal swipe -> previous/next chapter, plus page-turn direction for view transitions.
// Loaded render-blocking in <head> so the `pagereveal` listener exists before first paint.
(function () {
	'use strict';

	var DIRECTION_KEY = 'book.turn-direction';
	var MIN_DISTANCE = 60;
	var IGNORE = 'pre, table, .katex-display, input, textarea, [contenteditable], .mtoc, .fn-popover, .img-zoom';

	function pageLink(rel) {
		return document.querySelector('.pagination-links a[rel="' + rel + '"]');
	}

	function directionFor(url) {
		var next = pageLink('next');
		var prev = pageLink('prev');
		if (next && next.href === url) return 'forward';
		if (prev && prev.href === url) return 'backward';
		return null;
	}

	// Old page: remember which way we are turning (works for taps and swipes).
	window.addEventListener('pageswap', function (event) {
		var entry = event.activation && event.activation.entry;
		var direction = entry ? directionFor(entry.url) : null;
		try {
			if (direction) sessionStorage.setItem(DIRECTION_KEY, direction);
			else sessionStorage.removeItem(DIRECTION_KEY);
		} catch (_) {}
	});

	// New page: tag the transition so CSS can pick the slide direction.
	window.addEventListener('pagereveal', function (event) {
		var direction = null;
		try {
			direction = sessionStorage.getItem(DIRECTION_KEY);
			sessionStorage.removeItem(DIRECTION_KEY);
		} catch (_) {}
		if (!event.viewTransition) return;
		if (direction) event.viewTransition.types.add(direction);
		else event.viewTransition.skipTransition();
	});

	var startX = 0;
	var startY = 0;
	var tracking = false;

	document.addEventListener(
		'touchstart',
		function (event) {
			tracking = event.touches.length === 1 && !event.target.closest(IGNORE);
			if (!tracking) return;
			startX = event.touches[0].clientX;
			startY = event.touches[0].clientY;
		},
		{ passive: true }
	);

	document.addEventListener(
		'touchend',
		function (event) {
			if (!tracking) return;
			tracking = false;
			var selection = window.getSelection();
			if (selection && !selection.isCollapsed) return;
			var dx = event.changedTouches[0].clientX - startX;
			var dy = event.changedTouches[0].clientY - startY;
			if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < 2 * Math.abs(dy)) return;
			var link = pageLink(dx < 0 ? 'next' : 'prev');
			if (link) link.click();
		},
		{ passive: true }
	);
})();
