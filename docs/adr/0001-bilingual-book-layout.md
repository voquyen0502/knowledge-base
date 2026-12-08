# Original and Translation side by side, as equal `en/` and `vi/` folders of each Book

Each Book keeps its Original and its Translation as sibling folders, `books/<slug>/en/` and `books/<slug>/vi/`, next to one shared `books/<slug>/index.md`; the reader switches language per Chapter with a header button, and the site UI stays Vietnamese. We chose equal folders so that a Chapter's URL never changes: with the Translation at the root and the Original in `en/`, an untranslated Book would have to live at the root and move to `en/` the day it is translated. Equal folders also keep the tools simple (import always writes `en/`, translation always reads `en/` and writes `vi/`) and leave relative links between Chapters valid in both languages.

## Considered Options

- **Starlight i18n** (`src/content/docs/en/…` as a second locale): rejected because it switches the whole UI language, not only the Book text, and its fallback only goes from other locales to the default one.
- **Translation at the root, Original in `en/`**: rejected because translating a Book would move its Original and change every Chapter URL.
- **Paragraph-by-paragraph parallel text**: rejected as unreadable on mobile; the reader compares by switching instead.

## Consequences

- Every existing Chapter URL changes once (`/books/<slug>/<chapter>/` to `/books/<slug>/<lang>/<chapter>/`); the old URLs are kept as redirects.
- This supersedes the earlier decision that the site shows Vietnamese only and that the Translation replaces the Original.
