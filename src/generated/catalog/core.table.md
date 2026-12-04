## Guidance

**Use for**

- A table you keep by hand, with the columns you choose. Its rows are written to the item's `table` table, not as items.

**Not for**

- Things you open and link on their own, such as notes or tasks. Each is its own item.

**Row order**

- `order` names one of your columns, of type `string`, `number`, `integer` or `datetime`, and rows read in its order. With no `order`, they read in the order they were made.
- To keep an order a person drags, use a `string` column of fractional sort keys and name it in `order`, so a move rewrites one row. Keys compare by code point.
- A row number you show is a position. Do not store it.

## Fields

| Field         | Kind               | Description                                                                                                                                                                                                                                           |
| ------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`       | `string`, required | The name of the table.                                                                                                                                                                                                                                |
| `description` | `string`           | What the table is for.                                                                                                                                                                                                                                |
| `columns`     | `object`, required | The table's columns, by name. A column has a `type` and may have a `label`, `description`, `required`, `enum_values`, `format`, `max_length`, `minimum`, `maximum`, `type_constraints`, `adds_up` and `searchable`, as a column a type declares does. |

## Settings

| Setting                                                 | Value                              |
| ------------------------------------------------------- | ---------------------------------- |
| `plural`                                                | Tables                             |
| [`title_field`](/catalog/type-definition#display-hints) | `title`                            |
| [`body_field`](/catalog/type-definition#display-hints)  | `description`                      |
| [`icon`](/catalog/type-definition#display-hints)        | `lucide:table`                     |
| [`merge_policy`](/catalog/type-definition#merge-policy) | `last_writer_wins` for every field |
