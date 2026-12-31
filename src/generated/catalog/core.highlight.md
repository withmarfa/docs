## Guidance

**Use for**

- A passage highlighted in something you keep.

**Not for**

- The source itself. Writing of your own is a `core.note`. A web address to come back to is a `core.bookmark`.

**Body**

- `text` is the passage and is required. `note` is what you add about it.
- From any source whose text the app can read (a web page, an EPUB, a PDF's text layer), also set `exact`, `prefix` and `suffix` from that text, so an app can find the passage again after the source changes. Set `start_location` and `end_location`, with `locator_type` `offset`, as a hint to where it was.

**Edges**

- `excerpt-of` runs from this highlight to the item the passage came from. A highlight has one source, and goes to the bin with it.

## Fields

| Field            | Kind                     | Description                                                                                                                                                                                                                                                                                                             |
| ---------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`           | `string`, required       | The highlighted passage, as Markdown.                                                                                                                                                                                                                                                                                   |
| `note`           | `string`                 | Your note on the passage.                                                                                                                                                                                                                                                                                               |
| `color`          | `enum`                   | The color of the highlight. Values: `yellow`, `blue`, `green`, `pink`, `orange`, `purple`.                                                                                                                                                                                                                              |
| `locator_type`   | `enum`                   | How to read `start_location` and `end_location`. With `offset`, both count characters into the source's text; when the highlight carries `exact`, they count UTF-16 code units of the text the quote was taken from, as a browser counts. Values: `offset`, `page`, `time`, `cfi`, `order`, `none`.                     |
| `start_location` | `string`, not searchable | Where the highlight starts, read as `locator_type` says. With `offset`, a whole number in decimal: how many characters of the source's text come before the passage.                                                                                                                                                    |
| `end_location`   | `string`, not searchable | Where the highlight ends, read as `locator_type` says. With `offset`, a whole number in decimal: how many characters of the source's text come before the end of the passage, so the end is exclusive.                                                                                                                  |
| `exact`          | `string`, not searchable | The passage as plain text, no Markdown; for a web page, from `document.body.textContent` with each `<br>` read as a space, and matched tolerantly. With it, a position is a hint: a reader checks the text there against `exact`, finds the passage by its quote otherwise, never by position alone. Label: Exact Text. |
| `prefix`         | `string`, not searchable | The plain text just before the passage, a short run of about 32 characters, so an app can tell the passage from the same words elsewhere. Label: Text Before.                                                                                                                                                           |
| `suffix`         | `string`, not searchable | The plain text just after the passage, a short run of about 32 characters, so an app can tell the passage from the same words elsewhere. Label: Text After.                                                                                                                                                             |

## Settings

| Setting                                                    | Value                                                                   |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| `plural`                                                   | Highlights                                                              |
| [`body_field`](/catalog/type-definition#display-hints)     | `text`                                                                  |
| [`name_from_body`](/catalog/type-definition#display-hints) | `false`                                                                 |
| [`icon`](/catalog/type-definition#display-hints)           | `lucide:highlighter`                                                    |
| [`merge_policy`](/catalog/type-definition#merge-policy)    | `keep_both_copies` for `note`; `last_writer_wins` for every other field |
