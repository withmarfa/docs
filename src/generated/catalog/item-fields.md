### Identity

| Field  | Kind     | Description                                                                                              |
| ------ | -------- | -------------------------------------------------------------------------------------------------------- |
| `id`   | `string` | Unique identifier for the item.                                                                          |
| `type` | `string` | The item's type identifier, such as `core.note`.                                                         |
| `tier` | `enum`   | The item's tier. It doesn't apply to `system.*` items, which carry `library`. Values: `library`, `feed`. |

### Links

| Field     | Kind     | Description                                                                                                                                                               |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web_url` | `string` | The item's page at this instance's sign-in address, then `/i/` and the item's ID. Marfa builds it when it answers the item, so it changes when the sign-in address moves. |
| `app_url` | `string` | The item's address for apps on one device: `marfa://`, the instance's ID, then the item's ID. It stays the same when the sign-in address moves.                           |

### Content

| Field        | Kind     | Description                                                                                                                                                                                                                                                |
| ------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `properties` | `object` | The item's properties, by name.                                                                                                                                                                                                                            |
| `display`    | `object` | The item's name and preview, worked out when Marfa answers. Present only where `include` names `display`.                                                                                                                                                  |
| `edges`      | `object` | The item's outbound edges you can read, by edge type, each the first page that `GET /items/{id}/edges` continues. Empty if `source_filter` leaves the item out. Absent where an operation doesn't return edges, such as a listing without `include=edges`. |
| `extensions` | `object` | The item's extension namespaces that you can read, each mapped to its data. Present only where `include` names `extensions`.                                                                                                                               |

### Origin

| Field               | Kind     | Description                                                                                                                            |
| ------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `source`            | `string` | The source the item was written under: the writer's own, one its key claims, or an import source of the item's type. It never changes. |
| `source_id`         | `string` | The item's identifier at its source. With `source`, it is the item's natural key. Absent if the writer set none.                       |
| `capture_latitude`  | `number` | The latitude where the item was captured. Absent if the writer set none.                                                               |
| `capture_longitude` | `number` | The longitude where the item was captured. Absent if the writer set none.                                                              |

### State

| Field                | Kind               | Description                                                                                                                                                                                                                                               |
| -------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state`              | `enum`             | The item's lifecycle state. Values: `active`, `archived`, `trashed`, `revoked`.                                                                                                                                                                           |
| `state_writer`       | `object` or `null` | The sign-in that last changed the item's lifecycle state, named as it was then. `null` if the item has never moved, a server job moved it, or its last move predates this field. Present only where `include` names `writer`.                             |
| `read_only`          | `boolean`          | `true` if every connector with a live write key for the item's type that owns or claims its `source` lists the type in `read_only_types`, or if the item has a `read_only_reason` and one such connector exists. Marfa doesn't refuse an edit.            |
| `read_only_reason`   | `string` or `null` | Why the item is read only, as set by a key that owns or claims its `source`, to show beside `read_only`. `null` if none is set. It makes `read_only` `true` only while such a connector's key may write the item's type.                                  |
| `trashed_at`         | `string` or `null` | When the item went to the trash, in UTC, or when a `system.*` item was revoked. A later write to the item leaves it as it is, and a restore clears it. `null` for an item outside the trash, and for one an archive restored to the trash without a time. |
| `trashed_by_cascade` | `boolean`          | Always `true` where present: the item went to the trash with another item, through a cascading edge such as `parent-of`. Present while it stays in the trash. Absent on an item trashed on its own.                                                       |
| `trashed_with`       | `string`           | The ID of the item whose trash took this one into the trash, beside `trashed_by_cascade`, whatever became of that item since. Present only if you can read that item's type.                                                                              |
| `trashed_by_server`  | `boolean`          | `true` if Marfa has no record of who trashed the item, as when feed expiry did. `false` if it records a sign-in, a key or an app. Absent on an item outside the trash. If it's missing on an item in the trash, who trashed it isn't known.               |
| `restored_at`        | `string` or `null` | When the item was last brought back from the trash, in UTC, or `null` if it never was. Once set, feed expiry leaves the item alone, whatever its `tier`.                                                                                                  |

### Version

| Field            | Kind               | Description                                                                                                                                                                                                      |
| ---------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`        | `integer`          | The item's version. It starts at 1 and goes up by one on each update to the item's properties, `tier`, `occurred_at`, `source_id` or type. A change to its state, tags, extensions or edges leaves it as it is.  |
| `fingerprint`    | `string` or `null` | A digest of the item's content at this version: `1:` and 64 lowercase hexadecimal digits. Equal fingerprints mean equal content. `null` where Marfa withholds it from you or hasn't computed it yet.             |
| `schema_version` | `integer`          | The `version` the item's type had when the item was created. Marfa never changes it, even when the item moves to another type, and doesn't act on it.                                                            |
| `writer`         | `object` or `null` | The sign-in that wrote the item's current version, named as it was then, even after it ends. `null` if no sign-in wrote it, such as when Marfa reads a file's text. Present only where `include` names `writer`. |

### Time

| Field              | Kind     | Description                                                                                                                                                                                             |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `occurred_at`      | `string` | When the item happened, in UTC. Defaults to when it was created.                                                                                                                                        |
| `created_at`       | `string` | When the item was created, in UTC.                                                                                                                                                                      |
| `updated_at`       | `string` | When the item was last written, in UTC. A tag or extension write moves it too.                                                                                                                          |
| `last_activity_at` | `string` | When the item or one of its rows last changed, in UTC. A row change moves it and leaves `updated_at` and `version` alone. An extension write, or a change to `read_only_reason` alone, doesn't move it. |
