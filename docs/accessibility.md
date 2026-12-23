# Accessibility testing

Vayu's components follow the WAI-ARIA Authoring Practices, and the claims are
checked at four levels. Only the last two involve screen-reader behavior, and
only the last one is an actual screen reader.

| Level | What it proves | Command | Runs in CI |
| --- | --- | --- | --- |
| axe-core | WCAG 2.0/2.1 A and AA rules on the rendered playground pages (contrast, names, roles, focusable scrollers) in Chromium, Firefox, WebKit and phone emulation | `pnpm test:browser` | every push |
| Virtual screen reader | What a screen reader would *say* walking the real DOM: roles, accessible names, states, "position 2501, set size 5000", modal dialogs hiding the page behind them; plus focus management (trap, restore). Runs inside real browser engines | `pnpm test:sr` | every push |
| Unit tests | ARIA wiring per component (ids, `aria-describedby`, `aria-invalid`, roving tabindex, live regions) | `pnpm test` | every push |
| Real screen readers | Actual VoiceOver (macOS) and NVDA (Windows) speech, via [Guidepup](https://www.guidepup.dev) | `pnpm test:sr:real` | manual workflow |

The virtual screen reader ([`@guidepup/virtual-screen-reader`](https://github.com/guidepup/virtual-screen-reader))
implements ACCNAME, CORE-AAM and HTML-AAM and is tested against Web Platform
Tests, but it is a simulation. It cannot tell you how VoiceOver, NVDA or JAWS
word things, how they treat `aria-live`, or what a real user finds usable.

## Running a real screen reader

`pnpm test:sr:real` starts VoiceOver/NVDA, drives a visible Chrome window and
prints what was spoken. It takes over audio, focus and keystrokes, so do not use
the machine while it runs.

```sh
npx @guidepup/setup          # macOS, once: enables VoiceOver automation (asks for an admin password)
pnpm test:sr:real            # asserts keyword expectations
SR_REPORT=1 pnpm test:sr:real  # print transcripts only, never fail
```

On GitHub, run the **Real screen readers** workflow from the Actions tab (macOS
VoiceOver and Windows NVDA). It is manual and prints transcripts in report mode
until the expected phrases have been reviewed once on those runners; the
workflow has not been run yet, so expect to adjust the keyword expectations in
`scripts/screen-reader-real.mjs` the first time.

## Manual checklist before a release

Automation does not replace listening. For each pair, walk the scenarios below
with the keyboard only (and the screen reader's own navigation keys):

- VoiceOver + Safari (macOS), VoiceOver + Safari (iOS)
- NVDA + Firefox and NVDA + Chrome (Windows), JAWS + Chrome if available
- TalkBack + Chrome (Android)

1. **Dialog / Drawer**: opening announces the title and "dialog"; focus lands inside; Tab never reaches the page; Escape closes and focus returns to the trigger.
2. **Menu / Select / Combobox**: arrows move the active option and it is announced; typeahead works; the chosen value is spoken when the popup closes.
3. **Tabs / Accordion**: the selected tab or expanded state is announced; arrow keys move between tabs.
4. **DataTable**: header names, "sorted ascending" after activating a header, row/column position.
5. **VirtualList**: position and total ("3 of 20000") are announced while arrowing; content that scrolls into view is reachable.
6. **Forms**: an invalid field is announced as invalid together with its error; errors are announced on submit (`role="alert"`).
7. **Toasts**: polite toasts are announced without stealing focus.
8. **Calendar / DatePicker**: the grid announces the focused date; month changes are announced.

## What testing has already found

- `register()` did not expose validation state: error text was spoken but the field was never "invalid". It now sets `aria-invalid` and `aria-required`.
- In Safari a button click does not focus the button, so closing a Dialog sent focus to `<body>`. Focus now returns to the trigger explicitly.
- Pagination arrow glyphs were spoken inside buttons that already had names.
- Scrollable code blocks were not keyboard reachable; kit text and some playground colors failed AA contrast.
