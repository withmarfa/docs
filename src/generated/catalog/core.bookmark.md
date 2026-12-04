## Guidance

**Use for**

- A web address to come back to.

**Not for**

- A copy of the page. Saved HTML is a `core.file.webpage`. The article's own text is a `core.media.article`.
- A passage highlighted in an item you already keep. That is a `core.highlight`, linked to the item with `excerpt-of`. A passage clipped with its web address belongs in this bookmark's `body`.

**Body**

- `url` is the address. `title` is the page title. `body` is text you captured from it, such as a clipped paragraph. `notes` holds your own comments.

**Edges**

- `in-collection` runs from this bookmark to a `core.collection`, such as a reading list.

## Fields

| Field          | Kind               | Description                                                      |
| -------------- | ------------------ | ---------------------------------------------------------------- |
| `url`          | `url`              | The address of the page you saved. Label: URL.                   |
| `body`         | `string`           | The text you captured, such as a highlight, excerpt or clipping. |
| `title`        | `string`           | The title of the saved content.                                  |
| `description`  | `string`           | A short summary of the saved content.                            |
| `source_url`   | `url`              | Where the content was sourced from. Label: Source URL.           |
| `source_title` | `string`           | Title of the source.                                             |
| `author`       | `string`           | Who created the original content.                                |
| `published_at` | `datetime`         | When the original content was published. Label: Published.       |
| `image_url`    | `url`              | Preview image. Label: Image URL.                                 |
| `thumbnail`    | `thumbnail`        | A small preview, supplied by whoever saved it.                   |
| `language`     | `string` (`bcp47`) | BCP 47 language code.                                            |
| `notes`        | `string`           | Your own comments, kept apart from the saved content.            |

## Settings

| Setting                                                 | Value                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `plural`                                                | Bookmarks                                                                           |
| [`title_field`](/catalog/type-definition#display-hints) | `title`                                                                             |
| [`body_field`](/catalog/type-definition#display-hints)  | `body`                                                                              |
| [`icon`](/catalog/type-definition#display-hints)        | `lucide:bookmark`                                                                   |
| [`merge_policy`](/catalog/type-definition#merge-policy) | `keep_both_copies` for `body` and `notes`; `last_writer_wins` for every other field |
