#!/usr/bin/env bash
# Runs scripts/sync-from-marfa.sh against throwaway checkouts of the docs and of the monorepo,
# and pins what it writes and every input it refuses with one line and no traceback. The
# script is copied into each fixture, so the real tree is never touched.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
script="${here}/../../scripts/sync-from-marfa.sh"

pass=0; fail=0
check() { # check <label> <expected> <actual>
  if [ "$2" = "$3" ]; then pass=$((pass+1)); printf '  ok    %s\n' "$1"
  else fail=$((fail+1)); printf '  FAIL  %s: expected %s, got %s\n' "$1" "$2" "$(printf '%s' "$3" | head -c 200)"; fi
}

# slurp <name> <<'EOF' ... EOF: set the variable to the here-document, trailing newlines
# removed. Bash 3.2, which macOS ships, misparses a here-document inside $(...) when its
# text holds a parenthesis, so the fixtures are read this way instead. read -d '' returns 1
# at the end of the input, which set -e must not see.
slurp() {
  local slurp_text
  IFS= read -r -d '' slurp_text || true
  while [[ "${slurp_text}" == *$'\n' ]]; do slurp_text="${slurp_text%$'\n'}"; done
  printf -v "$1" '%s' "${slurp_text}"
}

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
# The script's temporary files go here, so one left behind can be seen at the end.
mkdir "${work}/tmp"

# The command reference every fixture holds: its fences hold heading-shaped lines, and the
# commands must write nothing but the two files and the tree.
slurp commands <<'EOF'
<!-- Generated from the command tree. Do not edit by hand. -->

# Command reference

Marfa from the command line.

## Global options

Every command accepts these.

| Option | Description |
| --- | --- |
| `--json` | Print the answer as JSON. |

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Done. |

With --json a refusal is one JSON object on stderr:

```text
# not a heading
## not a section
{"exit":N}
```

## status

What the instance says about itself.

### marfa status

```text
# not a heading either
marfa status [OPTIONS]
```

## owner

The owner, the one account behind the sign-in surface.

### marfa owner

```text
marfa owner [OPTIONS] <COMMAND>
```

### marfa owner show

Show the owner.

```text
marfa owner show [OPTIONS]
```

### marfa owner recover

Recover the password.

```text
marfa owner recover [OPTIONS]
```

| Option | Description |
| --- | --- |
| `--stdin` | Read the password from standard input. |

## search

Search the instance.

### marfa search items

```text
marfa search items [OPTIONS] <QUERY>
```

### marfa search many

```text
marfa search many [OPTIONS] <QUERIES>...
```

| Option | Description |
| --- | --- |
| `--type <TYPE>...` | Search only these types. |

EOF
slurp cli_global_expected <<'EOF'
Every command accepts these.

| Option | Description |
| --- | --- |
| `--json` | Print the answer as JSON. |
EOF
slurp cli_exit_expected <<'EOF'
| Code | Meaning |
| --- | --- |
| 0 | Done. |

With --json a refusal is one JSON object on stderr:

```text
# not a heading
## not a section
{"exit":N}
```
EOF

slurp errors <<'EOF'
# Errors

| Not | This |
| --- | ---- |

## Codes

<!-- errors-table:start -->

| Code        | Status | Meaning       |
| ----------- | ------ | ------------- |
| `not_found` | 404    | No such path. |

<!-- errors-table:end -->
EOF
slurp errors_expected <<'EOF'
| Code        | Status | Meaning       |
| ----------- | ------ | ------------- |
| `not_found` | 404    | No such path. |
EOF

# Each settings table is the first one under its heading, and rules after it are not the table.
instance_chapter() { # instance_chapter <stored table> <start-only table>
  printf '# The instance\n\n| Not | This |\n| --- | ---- |\n\n## Settings\n\nProse.\n\n## Stored settings\n\nA bound.\n\n%s\n\n### After the table\n\n| Not | Either |\n| --- | ------ |\n| `x` | y |\n\n## Start-only settings\n\nRead once.\n\n%s\n' "$1" "$2"
}
stored_table='| Key     | Default | Allowed values | What it sets |
| ------- | ------- | -------------- | ------------ |
| `quota` | `10`    | Whole number   | The quota.   |'
start_only_table='| Setting | Default | Allowed values | What it sets |
| ------- | ------- | -------------- | ------------ |
| `PORT`  | `8600`  | Whole number   | The port.    |'
instance="$(instance_chapter "${stored_table}" "${start_only_table}")"
instance_expected="${start_only_table}"
stored_expected="${stored_table}"

catalogue_chapter() { # catalogue_chapter <marker> <header> <row>
  printf '# Chapter\n\n<!-- %s-table:start -->\n\n%s\n| --- | --- |\n%s\n\n<!-- %s-table:end -->\n' "$1" "$2" "$3" "$1"
}
catalogue_expected() { # catalogue_expected <header> <row>
  printf '%s\n| --- | --- |\n%s' "$1" "$2"
}
edges_chapter="$(printf '# Edges\n\nNo table here.\n')"
types_chapter="$(catalogue_chapter types '| Type | Family |' '| `core.note` | core |')"
permissions_chapter="$(catalogue_chapter permissions '| Permission | Lets |' '| `keys.mint` | Minting keys. |')"
permissions_expected="$(catalogue_expected '| Permission | Lets |' '| `keys.mint` | Minting keys. |')"
events_chapter="$(catalogue_chapter event-types '| Event | Sent to |' '| `item.created` | Streams |')"
events_expected="$(catalogue_expected '| Event | Sent to |' '| `item.created` | Streams |')"

# The standard only shows how a rule is written, and a heading-shaped line inside a fence is not a rule.
slurp blobs_chapter <<'EOF'
# Blobs

Intro that states no rule.

## Uploading

### `blobs/upload-created`

When a credential that may upload sends `POST /blobs`,
the server   MUST answer `201`.

**Reason:** the bytes are stored.

**Tests:** `correctness/blob.test.ts › one`.

### `blobs/upload-hash`

The server MUST answer the `hash`.

```text
### `blobs/not-a-rule`
```

**Tests:** waiting on #1.

## Reading

Intro to reading.

### `blobs/read-range`

The server MUST answer a range.
EOF
slurp housekeeping_chapter <<'EOF'
# Housekeeping

<!-- housekeeping-table:start -->

| Job | What it does |
| --- | ------------ |
| `trash-purge` | Purges expired trash. |

<!-- housekeeping-table:end -->

### `housekeeping/run-unknown-name`

The server MUST answer `404`.

**Tests:** `compliance/housekeeping.test.ts › one`.
EOF
slurp standard <<'EOF'
# The contract

### `housekeeping/run-unknown-name`

An example in the standard, which is not a rule.
EOF
rule_hash() { printf '%s' "$1" | shasum -a 256 | cut -c1-16; }
slurp index_expected <<EOF
{
  "chapters": {
    "blobs": {
      "blobs/upload-created": "$(rule_hash 'When a credential that may upload sends `POST /blobs`, the server MUST answer `201`. **Reason:** the bytes are stored.')",
      "blobs/upload-hash": "$(rule_hash 'The server MUST answer the `hash`. ```text ### `blobs/not-a-rule` ```')",
      "blobs/read-range": "$(rule_hash 'The server MUST answer a range.')"
    },
    "housekeeping": {
      "housekeeping/run-unknown-name": "$(rule_hash 'The server MUST answer `404`.')"
    }
  }
}
EOF

# The descriptions carry what the script must change or escape: an em dash, a pair of them around an
# aside, a pipe and a bare angle bracket.
slurp catalog_json <<'EOF'
{
  "types": [
    {
      "id": "core.note",
      "label": "Note",
      "description": "Text you wrote — a thought.",
      "version": 0,
      "fields": {
        "body": { "type": "string", "description": "The text <raw>", "required": true },
        "title": { "type": "string", "description": "A title | or not" },
        "language": { "type": "string", "description": "A language", "format": "bcp47" }
      },
      "display_hints": { "title_field": "title", "body_field": "body", "icon": "sticky-note" },
      "merge_policy": { "fields": { "body": "keep_both_copies" }, "default": "last_writer_wins" }
    },
    {
      "id": "core.note.memo",
      "parent": "core.note",
      "label": "Memo",
      "description": "A memo — for a team — with a level.",
      "version": 0,
      "fields": {
        "body": { "type": "string", "description": "The memo text", "required": true },
        "title": { "type": "string", "description": "A title | or not", "required": true },
        "language": { "type": "string", "description": "A language", "format": "bcp47" },
        "level": { "type": "enum", "description": "How urgent", "enum_values": ["low", "high"] },
        "to": { "type": "array", "description": "Who it is for", "items_type": "string" }
      },
      "display_hints": { "icon": "notebook-pen" },
      "merge_policy": { "fields": { "body": "keep_both_copies" }, "default": "last_writer_wins" },
      "roles": ["container"]
    },
    {
      "id": "system.folder",
      "label": "Folder",
      "description": "A folder's settings. Active | revoked.",
      "version": 0,
      "fields": { "title": { "type": "string", "description": "The folder's name", "required": true } }
    }
  ],
  "edge_types": [
    {
      "id": "in-collection",
      "label": "In collection",
      "description": "Member of a container.",
      "cardinality": "many-to-many",
      "from_type_constraints": ["*"],
      "to_type_constraints": ["role:container"],
      "cascade_on_delete": "orphan",
      "written_from": "from",
      "property_schema": { "position": { "type": "number", "description": "Ordering." } },
      "shipped": true
    },
    {
      "id": "parent-of",
      "label": "Children",
      "reverse_label": "Parent",
      "description": "Source is the parent of the target — once.",
      "cardinality": "one-to-many",
      "from_type_constraints": ["*"],
      "to_type_constraints": ["*"],
      "cascade_on_delete": "cascade",
      "reverse_name": "child-of",
      "written_from": "to",
      "property_schema": {},
      "shipped": true
    },
    {
      "id": "in-folder",
      "label": "In folder",
      "reverse_label": "Folder contents",
      "description": "Placement of an item in a folder.",
      "cardinality": "many-to-many",
      "from_type_constraints": ["*"],
      "to_type_constraints": ["system.folder"],
      "cascade_on_delete": "orphan",
      "written_from": "none",
      "property_schema": {},
      "shipped": true
    }
  ],
  "field_types": ["string", "enum"],
  "reserved_type_roots": ["app", "core"],
  "reserved_field_names": ["id", "type"],
  "searched_field_names": ["body", "title"]
}
EOF
slurp note_expected <<'EOF'
## Fields

| Field      | Kind               | Description        |
| ---------- | ------------------ | ------------------ |
| `body`     | `string`, required | The text \<raw>.   |
| `title`    | `string`           | A title \| or not. |
| `language` | `string` (`bcp47`) | A language.        |

## Settings

| Setting                                                 | Value                                                                   |
| ------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`title_field`](/catalog/type-definition#display-hints) | `title`                                                                 |
| [`body_field`](/catalog/type-definition#display-hints)  | `body`                                                                  |
| [`icon`](/catalog/type-definition#display-hints)        | `sticky-note`                                                           |
| [`merge_policy`](/catalog/type-definition#merge-policy) | `keep_both_copies` for `body`; `last_writer_wins` for every other field |

## Subtypes

### core.note.memo [#core-note-memo]

A memo (for a team) with a level.

| Setting                                          | Value          |
| ------------------------------------------------ | -------------- |
| [`icon`](/catalog/type-definition#display-hints) | `notebook-pen` |
| [`roles`](/catalog/type-definition#roles)        | `container`    |

| Field   | Kind                | Description                        |
| ------- | ------------------- | ---------------------------------- |
| `body`  | `string`, required  | The memo text.                     |
| `title` | `string`, required  | A title \| or not.                 |
| `level` | `enum`              | How urgent. Values: `low`, `high`. |
| `to`    | `array` of `string` | Who it is for.                     |
EOF
slurp folder_expected <<'EOF'
## Fields

| Field   | Kind               | Description        |
| ------- | ------------------ | ------------------ |
| `title` | `string`, required | The folder's name. |
EOF
slurp edge_table_expected <<'EOF'
| Edge type       | Label         | Reverse label   | Reverse name | Cardinality    | `cascade_on_delete` | `written_from` | To types                           |
| --------------- | ------------- | --------------- | ------------ | -------------- | ------------------- | -------------- | ---------------------------------- |
| `in-collection` | In collection | In collection   | None         | `many-to-many` | `orphan`            | `from`         | Any type with the role `container` |
| `parent-of`     | Children      | Parent          | `child-of`   | `one-to-many`  | `cascade`           | `to`           | Any type                           |
| `in-folder`     | In folder     | Folder contents | None         | `many-to-many` | `orphan`            | `none`         | `system.folder`                    |
EOF
slurp catalog_edges_expected <<'EOF'
## in-collection

Member of a container.

| Setting             | Value                              |
| ------------------- | ---------------------------------- |
| `label`             | In collection                      |
| `reverse_label`     | In collection                      |
| `cardinality`       | `many-to-many`                     |
| `cascade_on_delete` | `orphan`                           |
| `written_from`      | `from`                             |
| From types          | Any type                           |
| To types            | Any type with the role `container` |
| `flat`              | `false`                            |
| `acyclic`           | `false`                            |

| Property   | Kind     | Description |
| ---------- | -------- | ----------- |
| `position` | `number` | Ordering.   |

## parent-of

Source is the parent of the target: once.

| Setting             | Value         |
| ------------------- | ------------- |
| `label`             | Children      |
| `reverse_label`     | Parent        |
| `reverse_name`      | `child-of`    |
| `cardinality`       | `one-to-many` |
| `cascade_on_delete` | `cascade`     |
| `written_from`      | `to`          |
| From types          | Any type      |
| To types            | Any type      |
| `flat`              | `false`       |
| `acyclic`           | `false`       |

## in-folder

Placement of an item in a folder.

| Setting             | Value           |
| ------------------- | --------------- |
| `label`             | In folder       |
| `reverse_label`     | Folder contents |
| `cardinality`       | `many-to-many`  |
| `cascade_on_delete` | `orphan`        |
| `written_from`      | `none`          |
| From types          | Any type        |
| To types            | `system.folder` |
| `flat`              | `false`         |
| `acyclic`           | `false`         |
EOF

slurp types_index_expected <<'EOF'
## Core types

| Type                         | Description                |
| ---------------------------- | -------------------------- |
| [`core.note`](/catalog/note) | Text you wrote: a thought. |

## System types

| Type                               | Description                             |
| ---------------------------------- | --------------------------------------- |
| [`system.folder`](/catalog/folder) | A folder's settings. Active \| revoked. |
EOF

slurp item_fields_expected <<'EOF'
### Identity

| Field | Kind     | Description    |
| ----- | -------- | -------------- |
| `id`  | `string` | The item's ID. |

### Content

| Field   | Kind     | Description       |
| ------- | -------- | ----------------- |
| `edges` | `object` | Edges \| by type. |

### State

| Field   | Kind   | Description                                     |
| ------- | ------ | ----------------------------------------------- |
| `state` | `enum` | The item's state. Values: `active`, `archived`. |
EOF
slurp edge_fields_expected <<'EOF'
| Field     | Kind     | Description         |
| --------- | -------- | ------------------- |
| `id`      | `string` | The edge's ID.      |
| `version` | `number` | The edge's version. |
EOF
slurp event_fields_expected <<'EOF'
## Item event fields

| Field        | Kind                                           | Description                |
| ------------ | ---------------------------------------------- | -------------------------- |
| `event_type` | `string`                                       | The event.                 |
| `item`       | [`Item`](/catalog/items#fields-every-item-has) | The item after the change. |
| `metadata`   | `object` or `null`                             | Tags and extensions.       |

## Rows event fields

| Field        | Kind     | Description             |
| ------------ | -------- | ----------------------- |
| `event_type` | `string` | The event.              |
| `table`      | `string` | The table that changed. |

## Edge event fields

| Field        | Kind                                           | Description                |
| ------------ | ---------------------------------------------- | -------------------------- |
| `event_type` | `string`                                       | The event.                 |
| `edge`       | [`Edge`](/catalog/edges#fields-every-edge-has) | The edge after the change. |

## Attention event fields

| Field        | Kind     | Description    |
| ------------ | -------- | -------------- |
| `event_type` | `string` | The event.     |
| `attention`  | `string` | The new entry. |

## Webhook delivery fields

| Field         | Kind     | Description        |
| ------------- | -------- | ------------------ |
| `event_id`    | `string` | The event's ID.    |
| `delivery_id` | `string` | The delivery's ID. |

## Stream frame fields

| Frame               | Field       | Kind               | Description       |
| ------------------- | ----------- | ------------------ | ----------------- |
| `stream_cursor`     | `cursor`    | `string`           | The latest event. |
| `stream_live`       | `cursor`    | `string` or `null` | Where to resume.  |
| `stream_incomplete` | `reason`    | `string`           | Why.              |
| `catchup_too_old`   | `requested` | `string`           | The ID you sent.  |
| `cursor_ahead`      | `head`      | `string`           | The latest ID.    |
| `reach_changed`     | None        |                    |                   |
EOF

slurp glossary <<'EOF'
# Glossary

Intro.

## Banned

| Word | Use instead |
| ---- | ----------- |
| record | item |
EOF

# What the good fixture's Rust prints: the addresses a person is told to open, in documentation
# comments and in strings, and what is not one. `/not/` marks an address no released program prints.
slurp shipped_rust <<'EOF'
//! Help ends with https://docs.marfa.so/build/files for the file rules.
#[cfg(test)]
mod scripted;
/// Read https://docs.marfa.so/reference/cli#global-options.
const HINT: &str = "Read https://docs.marfa.so/llms.txt";
const AGAIN: &str = "https://docs.marfa.so/llms.txt, or https://docs.marfa.so/run/settings/";
const QUERY: &str = "https://docs.marfa.so/api/docs/search?q=files";
const ROOT: &str = "https://docs.marfa.so";
const ROOT_SLASH: &str = "https://docs.marfa.so/";
const TEMPLATE: &str = "https://docs.marfa.so/{page}";
const FORMATTED: &str = "https://docs.marfa.so/not/{}";
const PLACEHOLDERS: &str = "https://docs.marfa.so/%s, https://docs.marfa.so/not/<page>, https://docs.marfa.so/not/*";
const OTHER_HOST: &str = "https://docs.marfa.so.example.com/not/ours";
const MARKUP: &str = "**https://docs.marfa.so/string/bold** <p>https://docs.marfa.so/string/html</p>";

// A plain comment, https://docs.marfa.so/not/line, with a quote " and an open /* in it.
//// Four slashes are plain too: https://docs.marfa.so/not/four/slashes
const AFTER_CODE: u8 = 1; // https://docs.marfa.so/not/after/code
/* A block, https://docs.marfa.so/not/block, /* one inside it, */ https://docs.marfa.so/not/nested */
/*** https://docs.marfa.so/not/three/stars */
/** https://docs.marfa.so/doc/block, /* and one inside it, */ https://docs.marfa.so/doc/nested */
const AFTER_BLOCKS: &str = "https://docs.marfa.so/after/blocks";

const LINES: &str = "The first line, then
// https://docs.marfa.so/string/line
/* https://docs.marfa.so/string/block */ and a joined https://docs.marfa.so/string/\
    joined.";
const ESCAPED: &str = "a quote \" and https://docs.marfa.so/string/escaped \\"; // " https://docs.marfa.so/not/escaped
const RAW: &str = r#"a \ and a " and // https://docs.marfa.so/string/raw"#; // "# https://docs.marfa.so/not/raw
const BYTES: &[u8] = b"\" https://docs.marfa.so/string/bytes";
const RAW_BYTES: &[u8] = br"\"; // " https://docs.marfa.so/not/raw/bytes
const QUOTES: [char; 4] = ['"', '\'', '\\', '\u{22}'];
const AFTER_QUOTES: &str = "https://docs.marfa.so/after/quotes";
fn lifetimes<'a, 'b>(first: &'a str, _: &'b str) -> &'a str { first } // https://docs.marfa.so/not/lifetimes
fn r#type() -> &'static str { "https://docs.marfa.so/after/lifetimes" }

#[cfg(test)]
use std::{fmt, io};
const AFTER_USE: &str = "https://docs.marfa.so/after/use";
/// https://docs.marfa.so/not/documentation/of/a/test/item
#[allow(dead_code)]
#[cfg(test)]
const TEST_CONST: [&str; 1] = ["https://docs.marfa.so/not/const"];
#[cfg(all(test, unix))]
fn helper<A, B>(_: [u8; 4], _: A, _: B) -> &'static str { if true { "}" } else { "https://docs.marfa.so/not/fn" } }
#[test]
fn alone() { assert_eq!('}', "https://docs.marfa.so/not/test/fn".chars().next().unwrap()); }
#[tokio::test(flavor = "multi_thread")]
async fn waits() { drop("https://docs.marfa.so/not/async/test/fn"); }
/// https://docs.marfa.so/after/functions
enum Shown {
    #[cfg(test)]
    Hook(&'static str),
    /// https://docs.marfa.so/after/a/variant
    Page { address: &'static str },
    #[cfg(test)]
    Last
}
/// https://docs.marfa.so/after/the/last/variant
fn answer(shown: Shown) -> &'static str {
    #[cfg(test)]
    let chosen = if true { "https://docs.marfa.so/not/if" } else { "https://docs.marfa.so/not/else" };
    #[cfg(test)]
    let made = Page { hidden: 1 }.told("https://docs.marfa.so/not/method");
    match shown {
        #[cfg(test)]
        Shown::Hook(_) => "https://docs.marfa.so/not/arm",
        #[cfg(test)]
        Shown::Page { address: "" } => "https://docs.marfa.so/not/braced/arm",
        Shown::Page { .. } => "https://docs.marfa.so/after/an/arm",
    }
}
#[cfg(not(test))]
const NOT_TEST: &str = "https://docs.marfa.so/shipped/not/test";
#[cfg(any(test, unix))]
const ANY_TEST: &str = "https://docs.marfa.so/shipped/any";
#[cfg(all(not(test), unix))]
const ALL_NOT_TEST: &str = "https://docs.marfa.so/shipped/all/not/test";
#[cfg(feature = "test")]
const FEATURE: &str = "https://docs.marfa.so/shipped/feature";
#[cfg_attr(test, derive(PartialEq))]
struct Derived(#[doc = "https://docs.marfa.so/shipped/cfg/attr"] u8);

#[cfg(test)]
#[allow(dead_code)]
mod tests {
    mod held;
    const TEST_ONLY: &str = "https://docs.marfa.so/not/module";
}

const AFTER_THE_TESTS: &str = "https://docs.marfa.so/after/the/tests";
EOF

# Beside it, a crate's root that names test-only files before its own help, as marfa's does.
slurp root_rust <<'EOF'
mod docs;
#[cfg(test)]
mod door;
#[cfg(test)]
pub(crate) mod fake;
#[cfg(test)]
#[path = "elsewhere/model.rs"]
mod models;
mod examples;
mod test_run;
#[derive(Parser)]
#[command(after_help = "Read https://docs.marfa.so/after/named/files")]
struct Cli;
EOF

slurp printed_first <<'EOF'
[
  "/after/a/variant",
  "/after/an/arm",
  "/after/blocks",
  "/after/functions",
  "/after/lifetimes",
  "/after/named/files",
  "/after/quotes",
  "/after/the/last/variant",
  "/after/the/tests",
  "/after/use",
  "/api/docs/search",
  "/build/files",
  "/doc/block",
  "/doc/nested",
  "/llms.txt",
  "/old/printed",
  "/reference/cli#global-options",
  "/run/settings",
  "/run/upgrade",
  "/shipped/all/not/test",
  "/shipped/any",
  "/shipped/cfg/attr",
  "/shipped/feature",
  "/shipped/not/test",
  "/shipped/src/examples",
  "/shipped/test/run",
  "/string/block",
  "/string/bold",
  "/string/bytes",
  "/string/escaped",
  "/string/html",
  "/string/joined",
  "/string/line",
  "/string/raw"
]
EOF

# The Rust each fixture's monorepo holds, made once. The files that print nothing each cite their own path.
rust="${work}/rust/core/marfa-cli"
mkdir -p "${rust}/src/bin" "${rust}/src/examples"
printf '%s\n' "${root_rust}" > "${rust}/src/main.rs"
printf '%s\n' "${shipped_rust}" > "${rust}/src/docs.rs"
printf '%s\n' '#[cfg(test)] mod probe;' > "${rust}/src/bin/extra.rs"
printf '%s\n' '//! See https://docs.marfa.so/shipped/src/examples' > "${rust}/src/examples/mod.rs"
printf '%s\n' '//! See https://docs.marfa.so/shipped/test/run' > "${rust}/src/test_run.rs"
for file in src/notes.txt src/bin/probe.rs src/door.rs src/fake/mod.rs src/fake/inner.rs src/elsewhere/model.rs src/docs/scripted.rs \
    src/docs/scripted/part.rs src/docs/tests/held.rs tests/docs.rs benches/docs.rs examples/docs.rs ../../tools/helper.rs; do
  mkdir -p "$(dirname "${rust}/${file}")"
  printf '//! See https://docs.marfa.so/not/%s\n' "${file}" > "${rust}/${file}"
done

# fixture <name> <spec file>: <name>/docs holds the script and stale copies of everything it writes
# (a refusal must leave them as they were); <name>/marfa is a monorepo checkout at release v1.2.3.
fixture() {
  local dir="${work}/$1"
  mkdir -p "${dir}/docs/scripts" "${dir}/docs/src/generated" "${dir}/marfa"
  cp "${script}" "${dir}/docs/scripts/sync-from-marfa.sh"
  printf '{"stale":"spec"}\n' > "${dir}/docs/openapi.json"
  printf 'stale glossary\n' > "${dir}/docs/src/generated/GLOSSARY.md"
  printf 'stale overview\n' > "${dir}/docs/src/generated/api-overview.md"
  mkdir -p "${dir}/docs/src/generated/cli"
  printf 'stale status\n' > "${dir}/docs/src/generated/cli/status.md"
  printf 'stale old command\n' > "${dir}/docs/src/generated/cli/old-command.md"
  printf 'stale tree\n' > "${dir}/docs/src/generated/cli-commands.json"
  printf 'stale codes\n' > "${dir}/docs/src/generated/error-codes.md"
  printf 'stale housekeeping\n' > "${dir}/docs/src/generated/housekeeping.md"
  printf 'stale settings\n' > "${dir}/docs/src/generated/settings.md"
  printf 'stale stored settings\n' > "${dir}/docs/src/generated/stored-settings.md"
  printf 'stale permissions\n' > "${dir}/docs/src/generated/permissions.md"
  printf 'stale events\n' > "${dir}/docs/src/generated/event-types.md"
  printf 'stale index\n' > "${dir}/docs/src/generated/contract-index.json"
  printf '{"version":"v0.0.0"}\n' > "${dir}/docs/src/generated/marfa-release.json"
  mkdir -p "${dir}/docs/src/generated/catalog"
  printf 'stale core.note\n' > "${dir}/docs/src/generated/catalog/core.note.md"
  printf 'stale old type\n' > "${dir}/docs/src/generated/catalog/core.old.md"
  mkdir -p "${dir}/docs/src/lib"
  printf '[\n  "/run/upgrade",\n  "/old/printed",\n  "/run/settings"\n]\n' > "${dir}/docs/src/lib/cited-addresses.json"

  cp "$2" "${dir}/marfa/openapi.json"
  printf '%s\n' "${glossary}" > "${dir}/marfa/GLOSSARY.md"
  mkdir -p "${dir}/marfa/core/marfa-cli" "${dir}/marfa/core/marfa-rules/src"
  printf '%s\n' "${catalog_json}" > "${dir}/marfa/core/marfa-rules/src/builtin_catalog.json"
  printf '%s\n' "${commands}" > "${dir}/marfa/core/marfa-cli/COMMANDS.md"
  mkdir -p "${dir}/marfa/conformance/spec"
  printf '%s\n' "${errors}" > "${dir}/marfa/conformance/spec/errors.md"
  printf '%s\n' "${instance}" > "${dir}/marfa/conformance/spec/instance.md"
  printf '%s\n' "${types_chapter}" > "${dir}/marfa/conformance/spec/types.md"
  printf '%s\n' "${edges_chapter}" > "${dir}/marfa/conformance/spec/edges.md"
  printf '%s\n' "${permissions_chapter}" > "${dir}/marfa/conformance/spec/keys-and-oauth.md"
  printf '%s\n' "${events_chapter}" > "${dir}/marfa/conformance/spec/events.md"
  printf '%s\n' "${blobs_chapter}" > "${dir}/marfa/conformance/spec/blobs.md"
  printf '%s\n' "${housekeeping_chapter}" > "${dir}/marfa/conformance/spec/housekeeping.md"
  printf '%s\n' "${standard}" > "${dir}/marfa/conformance/spec/README.md"
  : > "${dir}/marfa/pnpm-workspace.yaml"
  cp -R "${work}/rust/." "${dir}/marfa"
  git -C "${dir}/marfa" init -q
  git -C "${dir}/marfa" add -A
  git -C "${dir}/marfa" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m fixture
  git -C "${dir}/marfa" tag v1.2.3
}

everything() {
  (cd "${work}/$1/docs" && find . -type f -not -path './scripts/*' | sort | while read -r file; do
    printf '== %s\n' "${file}"
    cat "${file}"
  done)
}

sync() {
  status=0
  out="$(TMPDIR="${work}/tmp" MARFA_ROOT="${work}/$1/marfa" bash "${work}/$1/docs/scripts/sync-from-marfa.sh" 2>&1)" || status=$?
}

# ------------------------------------------------------------- a good description

# A sixth-level heading has nowhere to go and stays, as do an indented line, a `#` with no space
# after it, and everything inside a fence.
slurp description <<'EOF'

Intro paragraph.

# Top
## Second
### Third
#### Fourth
##### Fifth
###### Sixth stays
    # indented stays
   ## three spaces stays
#not a heading
```http
# in a fence
## also in a fence
```
~~~
### in a tilde fence
~~~
````md
```
# inside the long fence
```
````
## After the fences

EOF
slurp expected <<'EOF'
Intro paragraph.

## Top
### Second
#### Third
##### Fourth
###### Fifth
###### Sixth stays
    # indented stays
   ## three spaces stays
#not a heading
```http
# in a fence
## also in a fence
```
~~~
### in a tilde fence
~~~
````md
```
# inside the long fence
```
````
### After the fences
EOF

# spec_with_schemas <description>: a spec whose schemas hold what the Catalog reads.
spec_with_schemas() {
python3 - "$1" <<'PY'
import json, sys

ref = lambda name: {"$ref": f"#/components/schemas/{name}"}
frame = lambda name, extra: {"type": "object", "properties": {"event_type": {"type": "string", "const": name, "description": "The frame's name."}, **extra}}
delivery = {"type": "object", "properties": {"event_id": {"type": "string", "description": "The event's ID."}, "delivery_id": {"type": "string", "description": "The delivery's ID."}}}
schemas = {
    "ItemState": {"type": "string", "enum": ["active", "archived"], "description": "A state."},
    "Item": {"type": "object", "properties": {
        "id": {"type": "string", "description": "The item's ID."},
        "state": {"allOf": [ref("ItemState"), {"description": "The item's state."}]},
        "edges": {"type": "object", "additionalProperties": {}, "description": "Edges | by type."},
    }},
    "Edge": {"type": "object", "properties": {"id": {"type": "string", "description": "The edge's ID."}, "version": {"type": "number", "description": "The edge's version."}}},
    "Metadata": {"type": "object", "properties": {"tags": {"type": "array", "items": {"type": "string"}, "description": "Tags."}}},
    "ItemEventFrame": {"type": "object", "properties": {
        "event_type": {"type": "string", "enum": ["item.created"], "description": "The event."},
        "item": {"allOf": [ref("Item"), {"description": "The item after the change."}]},
        "metadata": {"oneOf": [ref("Metadata"), {"type": "null"}], "description": "Tags and extensions."},
    }},
    "EdgeEventFrame": {"type": "object", "properties": {
        "event_type": {"type": "string", "enum": ["edge.created"], "description": "The event."},
        "edge": {"allOf": [ref("Edge"), {"description": "The edge after the change."}]},
    }},
    "RowsChangedFrame": {"type": "object", "properties": {
        "event_type": {"type": "string", "enum": ["rows.changed"], "description": "The event."},
        "table": {"type": "string", "description": "The table that changed."},
    }},
    "AttentionEventFrame": {"type": "object", "properties": {
        "event_type": {"type": "string", "enum": ["attention.new"], "description": "The event."},
        "attention": {"type": "string", "description": "The new entry."},
    }},
    "WebhookDeliveryAttempt": {**delivery, "description": "What a delivery adds."},
    "WebhookItemEvent": {"allOf": [ref("ItemEventFrame"), delivery]},
    "WebhookRowsEvent": {"allOf": [ref("RowsChangedFrame"), ref("WebhookDeliveryAttempt")]},
    "WebhookEdgeEvent": {"allOf": [ref("EdgeEventFrame"), ref("WebhookDeliveryAttempt")]},
    "WebhookAttentionEvent": {"allOf": [ref("AttentionEventFrame"), ref("WebhookDeliveryAttempt")]},
    "StreamCursorFrame": frame("stream_cursor", {"cursor": {"type": "string", "description": "The latest event."}}),
    "StreamLiveFrame": frame("stream_live", {"cursor": {"type": ["string", "null"], "description": "Where to resume."}}),
    "StreamIncompleteFrame": frame("stream_incomplete", {"reason": {"type": "string", "enum": ["reader_behind"], "description": "Why."}}),
    "CatchupTooOldFrame": frame("catchup_too_old", {"requested": {"type": "string", "description": "The ID you sent."}}),
    "CursorAheadFrame": frame("cursor_ahead", {"head": {"type": "string", "description": "The latest ID."}}),
    "ReachChangedFrame": frame("reach_changed", {}),
}
print(json.dumps({"openapi": "3.1.0", "info": {"title": "Marfa", "version": "0", "description": sys.argv[1]}, "paths": {}, "components": {"schemas": schemas}}))
PY
}
spec_with_schemas "${description}" > "${work}/good.json"
fixture good "${work}/good.json"
sync good
echo "a good description"
check "the script succeeds" 0 "${status}"
check "it names what it synced and the release" \
  "openapi.json, the API overview, GLOSSARY.md, the CLI's global options and exit codes in src/generated/cli, its command tree, the error codes, the housekeeping jobs, the start-only and stored settings, the permission and event type catalogues, the Catalog in src/generated/catalog, the contract index, the docs addresses its programs print, the release (v1.2.3), its CLI download and its server image commands synced from ${work}/good/marfa" "${out}"
check "the overview is the description with each heading one level lower" \
  "${expected}" "$(cat "${work}/good/docs/src/generated/api-overview.md")"
check "the overview ends with one newline" "" "$(tail -c 1 "${work}/good/docs/src/generated/api-overview.md" | tr -d '\n')"
check "the spec is copied byte for byte" \
  "$(cat "${work}/good.json")" "$(cat "${work}/good/docs/openapi.json")"
check "the glossary is copied" "${glossary}" "$(cat "${work}/good/docs/src/generated/GLOSSARY.md")"
cli="${work}/good/docs/src/generated/cli"
check "the global options are their section without its heading" \
  "${cli_global_expected}" "$(cat "${cli}/global-options.md")"
check "the exit codes are their section without its heading, and a fenced line is no heading" \
  "${cli_exit_expected}" "$(cat "${cli}/exit-codes.md")"
for file in "${cli}"/*.md; do
  check "$(basename "${file}") starts with text and ends with exactly one newline" True \
    "$(python3 -c 'import sys; t = open(sys.argv[1]).read(); print(t.endswith("\n") and not t.endswith("\n\n") and not t[0].isspace())' "${file}")"
done
check "only the two sections are written, and the stale command files are gone" \
  "exit-codes.md global-options.md" "$(ls "${cli}" | LC_ALL=C sort | tr '\n' ' ' | sed 's/ $//')"
check "the folder can be read by anyone who can read the checkout" \
  755 "$(python3 -c 'import os, sys; print(oct(os.stat(sys.argv[1]).st_mode & 0o777)[2:])' "${cli}")"
check "the command tree holds each command with its options, and the global options apart" \
  '{"commands": {"": {"options": [], "subcommands": true}, "owner": {"options": [], "subcommands": true}, "owner recover": {"options": [{"flag": "--stdin"}]}, "owner show": {"options": []}, "search items": {"options": [], "positional": true}, "search many": {"options": [{"flag": "--type", "value": true}], "positional": true}, "status": {"options": []}}, "global": [{"flag": "--json"}]}' \
  "$(python3 -c 'import json, sys; print(json.dumps(json.load(open(sys.argv[1])), sort_keys=True))' "${work}/good/docs/src/generated/cli-commands.json")"
check "the command tree ends with exactly one newline" True \
  "$(python3 -c 'import sys; t = open(sys.argv[1]).read(); print(t.endswith("}\n") and not t.endswith("\n\n"))' "${work}/good/docs/src/generated/cli-commands.json")"
check "the error codes are the rows between the markers, and nothing else" \
  "${errors_expected}" "$(cat "${work}/good/docs/src/generated/error-codes.md")"
check "the start-only settings are the first table under their heading, and nothing else" \
  "${instance_expected}" "$(cat "${work}/good/docs/src/generated/settings.md")"
check "the stored settings are the first table under their heading, and not the rule table after it" \
  "${stored_expected}" "$(cat "${work}/good/docs/src/generated/stored-settings.md")"
check "the permissions are the rows between the markers, and nothing else" \
  "${permissions_expected}" "$(cat "${work}/good/docs/src/generated/permissions.md")"
check "the event types are the rows between the markers, and nothing else" \
  "${events_expected}" "$(cat "${work}/good/docs/src/generated/event-types.md")"
check "the contract index groups each rule's hash under its chapter, in file order" \
  "${index_expected}" "$(cat "${work}/good/docs/src/generated/contract-index.json")"
check "the release is the latest version tag" '{"version":"v1.2.3"}' "$(cat "${work}/good/docs/src/generated/marfa-release.json")"
check "the CLI download names that release and its archive" \
  'curl -fsSL https://github.com/withmarfa/marfa/releases/download/v1.2.3/marfa-1.2.3-darwin-arm64.tar.gz | tar -xz' \
  "$(sed -n 2p "${work}/good/docs/src/generated/cli-download.md")"
check "the CLI download moves marfa-server beside marfa" \
  'sudo mv marfa marfa-server /usr/local/bin/' \
  "$(sed -n 4p "${work}/good/docs/src/generated/cli-download.md")"
check "the CLI download is one bash block" '```bash|```' "$(head -1 "${work}/good/docs/src/generated/cli-download.md")|$(tail -1 "${work}/good/docs/src/generated/cli-download.md")"
check "the server image commands name that release's image, on loopback" \
  'docker pull ghcr.io/withmarfa/marfa-server:1.2.3|docker run --name marfa -d --restart unless-stopped -p 127.0.0.1:8600:8600 \|  -v marfa-data:/data --env-file marfa.env ghcr.io/withmarfa/marfa-server:1.2.3' \
  "$(sed -n 2p "${work}/good/docs/src/generated/server-image.md")|$(sed -n 3p "${work}/good/docs/src/generated/server-image.md")|$(sed -n 4p "${work}/good/docs/src/generated/server-image.md")"
check "the server image commands are one bash block" '```bash|```' "$(head -1 "${work}/good/docs/src/generated/server-image.md")|$(tail -1 "${work}/good/docs/src/generated/server-image.md")"
check "nothing else is left in the generated folder" \
  "GLOSSARY.md api-overview.md catalog cli cli-commands.json cli-download.md contract-index.json error-codes.md event-types.md housekeeping.md marfa-release.json permissions.md server-image.md settings.md stored-settings.md" "$(ls "${work}/good/docs/src/generated" | LC_ALL=C sort | tr '\n' ' ' | sed 's/ $//')"


catalog_dir="${work}/good/docs/src/generated/catalog"
check "the catalog directory holds what the script writes, and the stale files are gone" \
  "builtin-catalog.json core.note.md edge-fields.md edge-types.md edges.md event-fields.md item-fields.md reserved-field-names.md reserved-type-roots.md searched-field-names.md system.folder.md types.md" \
  "$(ls "${catalog_dir}" | LC_ALL=C sort | tr '\n' ' ' | sed 's/ $//')"
check "the folder can be read by anyone who can read the checkout" \
  755 "$(python3 -c 'import os, sys; print(oct(os.stat(sys.argv[1]).st_mode & 0o777)[2:])' "${catalog_dir}")"
check "the type catalog is copied byte for byte" \
  "$(cat "${work}/good/marfa/core/marfa-rules/src/builtin_catalog.json")" "$(cat "${catalog_dir}/builtin-catalog.json")"
check "a core type's file has its fields and settings, a subtype's section only what it adds or changes, an enum's values follow its description, and an em dash is a colon or a pair of parentheses" \
  "${note_expected}" "$(cat "${catalog_dir}/core.note.md")"
check "a system type's file has its fields, as a core type's does" \
  "${folder_expected}" "$(cat "${catalog_dir}/system.folder.md")"
check "the edge types are a table, with a From types column only when an edge type constrains its source, a label, a reverse label that is the label where none is named, a reverse name or None, and the contract's wording for a target" \
  "${edge_table_expected}" "$(cat "${catalog_dir}/edge-types.md")"
check "each edge type is a section with a table of its settings, a reverse name only where it has one, and its properties" \
  "${catalog_edges_expected}" "$(cat "${catalog_dir}/edges.md")"
check "the index lists each family's top-level types, linked to their pages, in two columns, with a pipe escaped" \
  "${types_index_expected}" "$(cat "${catalog_dir}/types.md")"
check "the reserved roots are one paragraph" '`app`, `core`' "$(cat "${catalog_dir}/reserved-type-roots.md")"
check "the reserved field names are one paragraph" '`id`, `type`' "$(cat "${catalog_dir}/reserved-field-names.md")"
check "the searched field names are one paragraph" '`body`, `title`' "$(cat "${catalog_dir}/searched-field-names.md")"
check "the item's fields come from its schema in their groups, with a state's values after its description and a pipe escaped" \
  "${item_fields_expected}" "$(cat "${catalog_dir}/item-fields.md")"
check "the edge's fields come from its schema" \
  "${edge_fields_expected}" "$(cat "${catalog_dir}/edge-fields.md")"
check "the event fields are one table for each shape, the webhook fields once, and a frame with no field a row of None" \
  "${event_fields_expected}" "$(cat "${catalog_dir}/event-fields.md")"
for file in "${catalog_dir}"/*.md; do
  check "$(basename "${file}") ends with exactly one newline and starts with text" True \
    "$(python3 -c 'import sys; t = open(sys.argv[1]).read(); print(t.endswith("\n") and not t.endswith("\n\n") and not t[0].isspace())' "${file}")"
done

# refused <fixture> <label> <message>: the caller has spoiled the fixture. @marfa@ and @docs@ stand
# for its two checkouts.
refused() {
  local before; before="$(everything "$1")"
  sync "$1"
  local message="${3//@marfa@/${work}/${1}/marfa}"
  message="${message//@docs@/${work}/${1}/docs}"
  check "${2}: exits 1" 1 "${status}"
  check "${2}: says so in one line" "${message}" "${out}"
  check "${2}: shows no traceback" 0 "$(printf '%s' "${out}" | grep -c 'Traceback\|File "' || true)"
  check "${2}: changes nothing" "${before}" "$(everything "$1")"
}

echo "the docs addresses that shipped Rust prints"
printed="${work}/good/docs/src/lib/cited-addresses.json"
check "each address is added once, in order, and what the list held stays, shipped or not" "${printed_first}" "$(cat "${printed}")"
check "the list ends with one newline" "" "$(tail -c 1 "${printed}" | tr -d '\n')"
cp "${printed}" "${work}/printed-first.json"
sync good
check "a second sync adds nothing" "$(cat "${work}/printed-first.json")" "$(cat "${printed}")"

fixture later "${work}/good.json"
ahead="${work}/later/marfa"
printed="${work}/later/docs/src/lib/cited-addresses.json"
printf '%s\n' '//! Help ends with https://docs.marfa.so/run/install#steps.' > "${ahead}/core/marfa-cli/src/more.rs"
git -C "${ahead}" add -A
git -C "${ahead}" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m more
printf '%s\n' '//! Help ends with https://docs.marfa.so/not/committed.' >> "${ahead}/core/marfa-cli/src/more.rs"
printf '%s\n' '//! Help ends with https://docs.marfa.so/not/tracked.' > "${ahead}/core/marfa-cli/src/untracked.rs"
sync later
check "a checkout ahead of its release: the script succeeds" 0 "${status}"
check "a checkout ahead of its release: only what the release prints is added" "${printed_first}" "$(cat "${printed}")"
git -C "${ahead}" tag v1.2.4
sync later
check "the next release: the script succeeds" 0 "${status}"
check "the next release: only what it prints is added" \
  '>   "/run/install#steps",' "$(diff <(printf '%s\n' "${printed_first}") "${printed}" | grep '^[<>]' || true)"

echo "a list or a checkout the script refuses for the addresses"
list_message='@docs@/src/lib/cited-addresses.json is missing or is not a JSON list of paths. Nothing has changed.'
l=0
refuse_list() { # refuse_list <label> <list text, or "absent">
  l=$((l+1))
  local name="list-${l}"
  fixture "${name}" "${work}/good.json"
  if [ "$2" = absent ]; then rm "${work}/${name}/docs/src/lib/cited-addresses.json"
  else printf '%s' "$2" > "${work}/${name}/docs/src/lib/cited-addresses.json"; fi
  refused "${name}" "$1" "${list_message}"
}
refuse_list "no list" absent
refuse_list "an empty list file" ''
refuse_list "a list that is not JSON" '["/run/settings",'
refuse_list "an object for the list" '{"/run/settings": true}'
refuse_list "a string for the list" '"/run/settings"'
refuse_list "an entry that is not text" '["/run/settings", 1]'
refuse_list "an entry that is not a path" '["run/settings"]'

without_rust() { # without_rust <name> <folder>...: a release whose command line has none of the folders
  local name="$1"; shift
  fixture "${name}" "${work}/good.json"
  local folder
  for folder in "$@"; do rm -r "${work}/${name}/marfa/core/marfa-cli/${folder}"; done
  git -C "${work}/${name}/marfa" add -A
  git -C "${work}/${name}/marfa" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q --amend -m fixture
  git -C "${work}/${name}/marfa" tag -f v1.2.3 > /dev/null
}
no_rust_message='@marfa@ has no Rust source under core/ at v1.2.3. Nothing has changed.'
without_rust no-rust src tests benches examples
refused no-rust "no Rust source" "${no_rust_message}"
without_rust only-tests src
refused only-tests "Rust source that is all tests" "${no_rust_message}"

# The split must not depend on the folder existing or on the reference's line endings.
echo "a command reference in other conditions"
fixture first "${work}/good.json"
rm -r "${work}/first/docs/src/generated/cli"
sync first
check "no cli folder yet: the script succeeds" 0 "${status}"
check "no cli folder yet: the folder is written" \
  "exit-codes.md global-options.md" "$(ls "${work}/first/docs/src/generated/cli" | LC_ALL=C sort | tr '\n' ' ' | sed 's/ $//')"

fixture crlf "${work}/good.json"
awk '{ printf "%s\r\n", $0 }' "${work}/crlf/marfa/core/marfa-cli/COMMANDS.md" > "${work}/crlf.md"
cp "${work}/crlf.md" "${work}/crlf/marfa/core/marfa-cli/COMMANDS.md"
sync crlf
check "Windows line endings: the script succeeds" 0 "${status}"
check "Windows line endings: the command tree is the same" \
  "$(cat "${work}/good/docs/src/generated/cli-commands.json")" "$(cat "${work}/crlf/docs/src/generated/cli-commands.json")"
check "Windows line endings: the files are the same" \
  "$(cat "${cli}/global-options.md" "${cli}/exit-codes.md")" \
  "$(cat "${work}/crlf/docs/src/generated/cli/global-options.md" "${work}/crlf/docs/src/generated/cli/exit-codes.md")"

# ----------------------------------------------------------------- every refusal

# refuse <label> <expected message> <spec text>: exit 1 with the one line, no traceback, every
# written file as found. @marfa@ and @docs@ stand for the fixture's two checkouts.
n=0
refuse() {
  n=$((n+1))
  local name="refusal-${n}"
  printf '%s\n' "$3" > "${work}/${name}.json"
  fixture "${name}" "${work}/${name}.json"
  local before; before="$(everything "${name}")"
  sync "${name}"
  check "${1}: exits 1" 1 "${status}"
  local message="${2//@marfa@/${work}/${name}/marfa}"
  message="${message//@docs@/${work}/${name}/docs}"
  check "${1}: says so in one line" "${message}" "${out}"
  check "${1}: shows no traceback" 0 "$(printf '%s' "${out}" | grep -c 'Traceback\|File "' || true)"
  check "${1}: changes nothing" "${before}" "$(everything "${name}")"
}

echo "a spec the script refuses"
nodesc="@marfa@/openapi.json has no info.description. Nothing has changed."
refuse "no description" "${nodesc}" '{"info": {"title": "Marfa", "version": "0"}}'
refuse "an empty description" "${nodesc}" '{"info": {"description": ""}}'
refuse "a blank description" "${nodesc}" '{"info": {"description": "  \n\t "}}'
refuse "a null description" "${nodesc}" '{"info": {"description": null}}'
refuse "a number for a description" "${nodesc}" '{"info": {"description": 12}}'
refuse "a list for a description" "${nodesc}" '{"info": {"description": ["Intro."]}}'
refuse "an object for a description" "${nodesc}" '{"info": {"description": {"text": "Intro."}}}'
refuse "no info" "${nodesc}" '{"openapi": "3.1.0", "paths": {}}'
refuse "a string for info" "${nodesc}" '{"info": "Marfa"}'
refuse "a list for info" "${nodesc}" '{"info": [{"description": "Intro."}]}'
refuse "a null for info" "${nodesc}" '{"info": null}'
refuse "a list at the top" "${nodesc}" '[{"info": {"description": "Intro."}}]'
refuse "a string at the top" "${nodesc}" '"Intro."'
refuse "null at the top" "${nodesc}" 'null'
refuse "invalid JSON" "@marfa@/openapi.json is not valid JSON. @docs@/openapi.json is unchanged." '{"info": {"description": "Intro."'

echo "a checkout the script refuses"
spec_with_schemas "Intro." > "${work}/untagged.json"
fixture untagged "${work}/untagged.json"
git -C "${work}/untagged/marfa" tag -d v1.2.3 > /dev/null
before="$(everything untagged)"
sync untagged
check "no release tag: exits 1" 1 "${status}"
check "no release tag: says so" \
  "No release tag found in ${work}/untagged/marfa (run 'git fetch --tags' there). Nothing has changed." "${out}"
check "no release tag: changes nothing" "${before}" "$(everything untagged)"

# refuse_commands <label> <expected message> <reference text, or "absent">: the spec and tag are good.
m=0
refuse_commands() {
  m=$((m+1))
  local name="commands-${m}"
  fixture "${name}" "${work}/untagged.json"
  local file="${work}/${name}/marfa/core/marfa-cli/COMMANDS.md"
  if [ "$3" = absent ]; then rm "${file}"; else printf '%b' "$3" > "${file}"; fi
  local before; before="$(everything "${name}")"
  sync "${name}"
  check "${1}: exits 1" 1 "${status}"
  check "${1}: says so in one line" "${2//@marfa@/${work}/${name}/marfa}" "${out}"
  check "${1}: shows no traceback" 0 "$(printf '%s' "${out}" | grep -c 'Traceback\|File "' || true)"
  check "${1}: changes nothing" "${before}" "$(everything "${name}")"
}
cli_head='<!-- Generated. -->\n\n# Command reference\n\nIntro.\n\n'
cli_global='## Global options\n\nEvery command accepts these.\n\n'
cli_exit='## Exit codes\n\n| Code | Meaning |\n| --- | --- |\n| 0 | Done. |\n\n'
cli_status='## status\n\nAbout.\n\n### marfa status\n\n```text\nmarfa status\n```\n\n'
cli_file="@marfa@/core/marfa-cli/COMMANDS.md"
refuse_commands "no command reference" "No core/marfa-cli/COMMANDS.md in @marfa@. Nothing has changed." absent
refuse_commands "an empty command reference" "No core/marfa-cli/COMMANDS.md in @marfa@. Nothing has changed." ''
refuse_commands "a command reference with only its comment and title" \
  "${cli_file} has no '## Global options' section. Nothing has changed." '<!-- Generated. -->\n\n# Command reference\n\n'
refuse_commands "a comment that never closes" \
  "${cli_file} opens a comment that never closes. Nothing has changed." "<!-- Generated.\n# Command reference\n${cli_global}${cli_exit}${cli_status}"
refuse_commands "a command reference that is not UTF-8" \
  "${cli_file} is not UTF-8. Nothing has changed." "${cli_head}${cli_global}${cli_exit}${cli_status}\xff\xfe\n"
refuse_commands "no global options" \
  "${cli_file} has no '## Global options' section. Nothing has changed." "${cli_head}${cli_exit}${cli_status}"
refuse_commands "global options only inside a fence" \
  "${cli_file} has no '## Global options' section. Nothing has changed." "${cli_head}"'```text\n## Global options\n```\n\n'"${cli_exit}${cli_status}"
refuse_commands "global options of another level" \
  "${cli_file} has no '## Global options' section. Nothing has changed." "${cli_head}### Global options\n\nEvery command accepts these.\n\n${cli_exit}${cli_status}"
refuse_commands "no exit codes" \
  "${cli_file} has no '## Exit codes' section. Nothing has changed." "${cli_head}${cli_global}${cli_status}"
refuse_commands "exit codes only inside a fence" \
  "${cli_file} has no '## Exit codes' section. Nothing has changed." "${cli_head}${cli_global}"'```text\n## Exit codes\n```\n\n'"${cli_status}"
refuse_commands "global options that repeat" \
  "${cli_file} repeats the section '## Global options'. Nothing has changed." "${cli_head}${cli_global}${cli_exit}${cli_global}${cli_status}"
refuse_commands "exit codes that repeat" \
  "${cli_file} repeats the section '## Exit codes'. Nothing has changed." "${cli_head}${cli_global}${cli_exit}${cli_status}${cli_exit}"
refuse_commands "global options with nothing under them" \
  "${cli_file} has nothing under '## Global options'. Nothing has changed." "${cli_head}## Global options\n\n${cli_exit}${cli_status}"
refuse_commands "exit codes with only blank lines under them" \
  "${cli_file} has nothing under '## Exit codes'. Nothing has changed." "${cli_head}${cli_global}## Exit codes\n\n\n\n${cli_status}"

refuse_commands "no command sections" \
  "${cli_file} has no '### marfa' command sections. Nothing has changed." "${cli_head}${cli_global}${cli_exit}"
refuse_commands "a command that repeats" \
  "${cli_file} repeats the command '### marfa status'. Nothing has changed." "${cli_head}${cli_global}${cli_exit}${cli_status}${cli_status}"
refuse_commands "a command with no usage" \
  "${cli_file} gives no usage under '### marfa status'. Nothing has changed." "${cli_head}${cli_global}${cli_exit}## status\n\nAbout.\n\n### marfa status\n\nAbout.\n\n"
refuse_commands "an option that is not a flag" \
  "${cli_file} has an option this sync cannot read: --Bad. Nothing has changed." \
  "${cli_head}${cli_global}${cli_exit}${cli_status}| Option | Description |\n| --- | --- |\n| \`--Bad\` | No. |\n\n"
refuse_commands "an option row that is not code" \
  "${cli_file} has an option row this sync cannot read: | plain | No. |. Nothing has changed." \
  "${cli_head}${cli_global}${cli_exit}${cli_status}| Option | Description |\n| --- | --- |\n| plain | No. |\n\n"

echo "a command reference with odd sections"
fixture odd "${work}/untagged.json"
printf '%b' "${cli_head}${cli_global}${cli_exit}## Status\n\n## sign_ins\n\nAbout.\n\n## 2fa\n\n## sign ins\n\n## exit-codes\n\nAbout.\n\n${cli_status}" \
  > "${work}/odd/marfa/core/marfa-cli/COMMANDS.md"
for name in odd; do
  sync "${name}"
  check "${name} command sections: the script succeeds" 0 "${status}"
  check "${name} command sections: the global options are written" \
    "Every command accepts these." "$(cat "${work}/${name}/docs/src/generated/cli/global-options.md")"
  check "${name} command sections: the exit codes are written" \
    "$(printf '%b' '| Code | Meaning |\n| --- | --- |\n| 0 | Done. |')" "$(cat "${work}/${name}/docs/src/generated/cli/exit-codes.md")"
  check "${name} command sections: no other file is written" \
    "exit-codes.md global-options.md" "$(ls "${work}/${name}/docs/src/generated/cli" | LC_ALL=C sort | tr '\n' ' ' | sed 's/ $//')"
  check "${name} command sections: the tree is the one command" \
    '{"": {"options": [], "subcommands": true}, "status": {"options": []}}' \
    "$(python3 -c 'import json, sys; print(json.dumps(json.load(open(sys.argv[1]))["commands"], sort_keys=True))' "${work}/${name}/docs/src/generated/cli-commands.json")"
done

# refuse_table <heading> <chapter file> <marker> <noun> <label> <chapter text, or "absent">: all else is good.
t=0
refuse_table() {
  t=$((t+1))
  local name="table-${t}"
  fixture "${name}" "${work}/untagged.json"
  local file="${work}/${name}/marfa/conformance/spec/$2"
  if [ "$6" = absent ]; then rm "${file}"; else printf '%b' "$6" > "${file}"; fi
  local before; before="$(everything "${name}")"
  sync "${name}"
  local message
  if [ "$6" = absent ] || [ -z "$6" ]; then
    message="No conformance/spec/$2 in ${work}/${name}/marfa. Nothing has changed."
  else
    message="${file} is not UTF-8 or has no $4 table between its $3-table markers. Nothing has changed."
  fi
  check "$2, ${5}: exits 1" 1 "${status}"
  check "$2, ${5}: says so in one line" "${message}" "${out}"
  check "$2, ${5}: shows no traceback" 0 "$(printf '%s' "${out}" | grep -c 'Traceback\|File "' || true)"
  check "$2, ${5}: changes nothing" "${before}" "$(everything "${name}")"
}

# refuse_table_cases <chapter file> <marker> <noun> <header cell>: the nine chapters for every table.
refuse_table_cases() {
  local f="$1" m="$2" n="$3" h="$4"
  local start="<!-- ${m}-table:start -->" end="<!-- ${m}-table:end -->"
  local head="| ${h} | Other |\\n| --- | --- |"
  echo "$f, a chapter the script refuses"
  refuse_table "$f" "$f" "$m" "$n" "no chapter" absent
  refuse_table "$f" "$f" "$m" "$n" "an empty chapter" ''
  refuse_table "$f" "$f" "$m" "$n" "no markers" "# Chapter\\n\\n${head}\\n| \`x\` | y |\\n"
  refuse_table "$f" "$f" "$m" "$n" "no end marker" "${start}\\n${head}\\n| \`x\` | y |\\n"
  refuse_table "$f" "$f" "$m" "$n" "the markers in the wrong order" "${end}\\n${head}\\n| \`x\` | y |\\n${start}\\n"
  refuse_table "$f" "$f" "$m" "$n" "nothing between the markers" "${start}\\n\\n${end}\\n"
  refuse_table "$f" "$f" "$m" "$n" "a header with no rows" "${start}\\n${head}\\n${end}\\n"
  refuse_table "$f" "$f" "$m" "$n" "prose between the markers" "${start}\\nNot a table.\\n${head}\\n| \`x\` | y |\\n${end}\\n"
  refuse_table "$f" "$f" "$m" "$n" "a chapter that is not UTF-8" "${start}\\n| \\xff | y |\\n| --- | --- |\\n| \`x\` | y |\\n${end}\\n"
}
# refuse_section <chapter file> <heading> <noun> <label> <chapter text, or "absent">: refuse_table for a table with no markers.
sec=0
refuse_section() {
  sec=$((sec+1))
  local name="section-${sec}"
  fixture "${name}" "${work}/untagged.json"
  local file="${work}/${name}/marfa/conformance/spec/$1"
  if [ "$5" = absent ]; then rm "${file}"; else printf '%b' "$5" > "${file}"; fi
  local before; before="$(everything "${name}")"
  sync "${name}"
  local message
  if [ "$5" = absent ] || [ -z "$5" ]; then
    message="No conformance/spec/$1 in ${work}/${name}/marfa. Nothing has changed."
  else
    message="${file} is not UTF-8 or has no $3 table under its \"$2\" heading. Nothing has changed."
  fi
  check "$1 $2, ${4}: exits 1" 1 "${status}"
  check "$1 $2, ${4}: says so in one line" "${message}" "${out}"
  check "$1 $2, ${4}: shows no traceback" 0 "$(printf '%s' "${out}" | grep -c 'Traceback\|File "' || true)"
  check "$1 $2, ${4}: changes nothing" "${before}" "$(everything "${name}")"
}

# refuse_section_cases <chapter file> <heading> <noun>: the nine chapters every sectioned table is refused for.
refuse_section_cases() {
  local f="$1" h="$2" n="$3"
  local head="| Key | Other |\\n| --- | --- |"
  # The script reads both settings tables, so the other one is good in every chapter.
  local other="Start-only settings"
  if [ "$h" = "Start-only settings" ]; then other="Stored settings"; fi
  local good="\\n## ${other}\\n\\n${head}\\n| \`x\` | y |\\n"
  echo "$f ${h}, a chapter the script refuses"
  refuse_section "$f" "$h" "$n" "no chapter" absent
  refuse_section "$f" "$h" "$n" "an empty chapter" ''
  refuse_section "$f" "$h" "$n" "no heading" "# Chapter\\n\\n${head}\\n| \`x\` | y |\\n${good}"
  refuse_section "$f" "$h" "$n" "the heading twice" "## ${h}\\n\\n${head}\\n| \`x\` | y |\\n\\n## ${h}\\n\\n${head}\\n| \`x\` | y |\\n${good}"
  refuse_section "$f" "$h" "$n" "the heading only in a code fence" "\`\`\`text\\n## ${h}\\n\\n${head}\\n| \`x\` | y |\\n\`\`\`\\n${good}"
  refuse_section "$f" "$h" "$n" "no table" "## ${h}\\n\\nNot a table.\\n${good}"
  refuse_section "$f" "$h" "$n" "a table after the next heading" "## ${h}\\n\\nNot a table.\\n\\n## Other\\n\\n${head}\\n| \`x\` | y |\\n${good}"
  refuse_section "$f" "$h" "$n" "a header with no rows" "## ${h}\\n\\n${head}\\n${good}"
  refuse_section "$f" "$h" "$n" "a table with no separator row" "## ${h}\\n\\n| Key | Other |\\n| \`x\` | y |\\n| \`z\` | w |\\n${good}"
  # A chapter that is not UTF-8 is refused by the first table read, which is the start-only one.
  if [ "$h" = "Start-only settings" ]; then
    refuse_section "$f" "$h" "$n" "a chapter that is not UTF-8" "## ${h}\\n\\n| \\xff | y |\\n| --- | --- |\\n| \`x\` | y |\\n${good}"
  fi
}
refuse_table_cases errors.md errors code Code
refuse_section_cases instance.md "Stored settings" "stored settings"
refuse_section_cases instance.md "Start-only settings" "start-only settings"
refuse_table_cases housekeeping.md housekeeping "housekeeping jobs" Job
refuse_table housekeeping housekeeping.md housekeeping "housekeeping jobs" "duplicate start marker" "${housekeeping_chapter}\n<!-- housekeeping-table:start -->"
refuse_table housekeeping housekeeping.md housekeeping "housekeeping jobs" "duplicate end marker" "${housekeeping_chapter}\n<!-- housekeeping-table:end -->"
refuse_table_cases keys-and-oauth.md permissions permissions Permission
refuse_table_cases events.md event-types "event types" Event

# A new Tests line, a reflow and an edited intro leave every hash alone; an edited rule changes only its own.
echo "what the contract index hashes"
fixture hashed "${work}/untagged.json"
spec_dir="${work}/hashed/marfa/conformance/spec"
python3 - "${spec_dir}/blobs.md" <<'PY'
import sys
p = sys.argv[1]
t = open(p).read()
t = t.replace("**Tests:** waiting on #1.", "**Tests:** `correctness/renamed.test.ts › renamed`,\n`› and another`.")
t = t.replace("Intro to reading.", "A different intro to reading.")
t = t.replace("When a credential that may upload sends `POST /blobs`,\nthe server   MUST", "When a credential that may upload\nsends `POST /blobs`, the server MUST")
t = t.replace("The server MUST answer a range.", "The server MUST answer a byte range.")
open(p, "w").write(t)
PY
git -C "${work}/hashed/marfa" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -am edit
sync hashed
check "an edit to a Tests line, an intro or the wrapping: the script succeeds" 0 "${status}"
check "an edit to a rule changes its hash only" \
  "$(printf '%s\n' "${index_expected}" | sed "s/$(rule_hash 'The server MUST answer a range.')/$(rule_hash 'The server MUST answer a byte range.')/")" \
  "$(cat "${work}/hashed/docs/src/generated/contract-index.json")"

c=0
refuse_contract() {
  c=$((c+1))
  local name="contract-${c}"
  fixture "${name}" "${work}/untagged.json"
  local dir="${work}/${name}/marfa/conformance/spec"
  printf '%b' "$2" > "${dir}/blobs.md"
  if [ "${3:-}" = alone ]; then sed '/^### /,$d' "${dir}/housekeeping.md" > "${dir}/housekeeping-only.md"; mv "${dir}/housekeeping-only.md" "${dir}/housekeeping.md"; fi
  local before; before="$(everything "${name}")"
  sync "${name}"
  check "${1}: exits 1" 1 "${status}"
  check "${1}: says so in one line" \
    "The contract in ${work}/${name}/marfa/conformance/spec has no rules, a rule ID that repeats or names another chapter, or a chapter that is not UTF-8. Nothing has changed." "${out}"
  check "${1}: shows no traceback" 0 "$(printf '%s' "${out}" | grep -c 'Traceback\|File "' || true)"
  check "${1}: changes nothing" "${before}" "$(everything "${name}")"
}
echo "a contract the script refuses"
refuse_contract "no rules in any chapter" '# Blobs\n\nNo rules here.\n' alone
refuse_contract "a rule ID that repeats" '### `blobs/a`\n\nThe server MUST.\n\n### `blobs/a`\n\nThe server MUST again.\n'
refuse_contract "a rule ID that names another chapter" '### `items/a`\n\nThe server MUST.\n'
refuse_contract "a chapter that is not UTF-8" '### `blobs/a`\n\nThe server MUST \xff.\n'


# refuse_catalog <label> <message after the path> <catalog text, or "absent">: all else is good.
k=0
refuse_catalog() {
  k=$((k+1))
  local name="catalog-${k}"
  fixture "${name}" "${work}/untagged.json"
  local file="${work}/${name}/marfa/core/marfa-rules/src/builtin_catalog.json"
  if [ "$3" = absent ]; then rm "${file}"; else printf '%b' "$3" > "${file}"; fi
  local before; before="$(everything "${name}")"
  sync "${name}"
  local message="${2//@marfa@/${work}/${name}/marfa}"
  check "${1}: exits 1" 1 "${status}"
  check "${1}: says so in one line" "${message}" "${out}"
  check "${1}: shows no traceback" 0 "$(printf '%s' "${out}" | grep -c 'Traceback\|File "' || true)"
  check "${1}: changes nothing" "${before}" "$(everything "${name}")"
}
# catalog_with <python statements on the catalog c>: the fixture's catalog, changed.
catalog_with() {
  printf '%s' "${catalog_json}" | python3 -c 'import json, sys; c = json.load(sys.stdin); exec(sys.argv[1]); print(json.dumps(c))' "$1"
}
cat_file="@marfa@/core/marfa-rules/src/builtin_catalog.json"
echo "a type catalog the script refuses"
refuse_catalog "no type catalog" "No core/marfa-rules/src/builtin_catalog.json in @marfa@. Nothing has changed." absent
refuse_catalog "an empty type catalog" "No core/marfa-rules/src/builtin_catalog.json in @marfa@. Nothing has changed." ''
refuse_catalog "a type catalog that is not JSON" "${cat_file} is not valid JSON. Nothing has changed." '{"types": ['
refuse_catalog "a type catalog that is not UTF-8" "${cat_file} is not UTF-8. Nothing has changed." '{"types": "\xff\xfe"}'
refuse_catalog "a list at the top" "${cat_file} is not an object. Nothing has changed." '[]'
refuse_catalog "no types" "${cat_file} has no types or no edge_types. Nothing has changed." "$(catalog_with 'c["types"] = []')"
refuse_catalog "no edge types" "${cat_file} has no types or no edge_types. Nothing has changed." "$(catalog_with 'del c["edge_types"]')"
refuse_catalog "no searched field names" "${cat_file} has no searched_field_names list. Nothing has changed." "$(catalog_with 'del c["searched_field_names"]')"
refuse_catalog "a name list of numbers" "${cat_file} has no reserved_field_names list. Nothing has changed." "$(catalog_with 'c["reserved_field_names"] = [1]')"
refuse_catalog "a type that is not an object" "${cat_file} has a type with no id, or one that repeats. Nothing has changed." "$(catalog_with 'c["types"].append("core.x")')"
refuse_catalog "a type that repeats" "${cat_file} has a type with no id, or one that repeats. Nothing has changed." "$(catalog_with 'c["types"].append(c["types"][0])')"
refuse_catalog "a type with a key the sync does not write" "${cat_file} has a key 'link_field' on core.note that the sync does not write. Nothing has changed." "$(catalog_with 'c["types"][0]["link_field"] = "title"')"
refuse_catalog "a type with no description" "${cat_file} has no description for core.note. Nothing has changed." "$(catalog_with 'del c["types"][0]["description"]')"
refuse_catalog "a type with no fields" "${cat_file} has no fields for core.note. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"] = []')"
refuse_catalog "a field with a key the sync does not write" "${cat_file} has a key 'maxLength' on core.note.body that the sync does not write. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["maxLength"] = 9')"
refuse_catalog "a field with no description" "${cat_file} has a field core.note.body without a type and a description. Nothing has changed." "$(catalog_with 'del c["types"][0]["fields"]["body"]["description"]')"
refuse_catalog "an enum with no values" "${cat_file} has an enum core.note.memo.level without values. Nothing has changed." "$(catalog_with 'del c["types"][1]["fields"]["level"]["enum_values"]')"
refuse_catalog "an array with no items_type" "${cat_file} has an array core.note.memo.to without an items_type. Nothing has changed." "$(catalog_with 'del c["types"][1]["fields"]["to"]["items_type"]')"
refuse_catalog "a parent that is not a type" "${cat_file} names the parent core.thing of core.note.memo, which is not a type in it. Nothing has changed." "$(catalog_with 'c["types"][1]["parent"] = "core.thing"')"
refuse_catalog "a parent in another family" "${cat_file} has core.note.memo under a parent in another family. Nothing has changed." "$(catalog_with 'c["types"][1]["parent"] = "system.folder"')"
refuse_catalog "a role other than container" "${cat_file} has a role on core.note.memo other than container. Nothing has changed." "$(catalog_with 'c["types"][1]["roles"] = ["archive"]')"
refuse_catalog "a top-level type outside the core and system families" "${cat_file} has a top-level type outside the core and system families. Nothing has changed." "$(catalog_with 'c["types"].append({"id": "user.recipe", "label": "Recipe", "description": "A recipe.", "fields": {"title": {"type": "string", "description": "A title"}}})')"
refuse_catalog "no top-level system type" "${cat_file} has no top-level system type. Nothing has changed." "$(catalog_with 'c["types"] = [t for t in c["types"] if not t["id"].startswith("system.")]')"
refuse_catalog "a top-level type with more than a family and a name" "${cat_file} has the top-level type core.note.memo, whose identifier is not a family and a name. Nothing has changed." "$(catalog_with 'del c["types"][1]["parent"]')"
refuse_catalog "types that are each other's parent" "${cat_file} has core.note under a chain of parents that never reaches a top-level type. Nothing has changed." "$(catalog_with 'c["types"][0]["parent"] = "core.note.memo"')"
refuse_catalog "a merge strategy the sync does not know" "${cat_file} has a merge policy for core.note with a strategy the sync does not know. Nothing has changed." "$(catalog_with 'c["types"][0]["merge_policy"]["default"] = "newest"')"
refuse_catalog "display hints the sync does not write" "${cat_file} has display hints for core.note that the sync does not write. Nothing has changed." "$(catalog_with 'c["types"][0]["display_hints"]["icon_field"] = "title"')"
refuse_catalog "an edge type with no description" "${cat_file} has an edge type with no id or description. Nothing has changed." "$(catalog_with 'del c["edge_types"][0]["description"]')"
refuse_catalog "an edge type with a key the sync does not write" "${cat_file} has a key 'weight' on the edge type in-collection that the sync does not write. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["weight"] = 1')"
refuse_catalog "an edge type with no label" "${cat_file} has the edge type in-collection with no label. Nothing has changed." "$(catalog_with 'del c["edge_types"][0]["label"]')"
refuse_catalog "an edge type with an empty reverse label" "${cat_file} has the edge type in-collection with a reverse_label that is not a label. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["reverse_label"] = ""')"
refuse_catalog "an edge type written nowhere the sync knows" "${cat_file} has the edge type in-collection with a written_from the sync does not know. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["written_from"] = "both"')"
refuse_catalog "an edge type written at its target with no reverse name" "${cat_file} has the edge type parent-of written from its to end with no reverse_name. Nothing has changed." "$(catalog_with 'del c["edge_types"][1]["reverse_name"]')"
refuse_catalog "an edge type with a cardinality the sync does not know" "${cat_file} has the edge type in-collection with a cardinality the sync does not know. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["cardinality"] = "some-to-some"')"
refuse_catalog "an edge type with a cascade the sync does not know" "${cat_file} has the edge type in-collection with a cascade_on_delete the sync does not know. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["cascade_on_delete"] = "restrict"')"
refuse_catalog "an edge type with no target constraints" "${cat_file} has the edge type in-collection with no to_type_constraints list. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["to_type_constraints"] = []')"
refuse_catalog "an edge type that mixes any type with another" "${cat_file} has the edge type in-collection with a from_type_constraints that mixes * with other entries. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["from_type_constraints"] = ["*", "core.note"]')"
refuse_catalog "an edge type that names a type the catalog lacks" "${cat_file} has the edge type in-collection with a to_type_constraints entry 'core.recipe' that the sync does not write. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["to_type_constraints"] = ["core.recipe"]')"
refuse_catalog "an edge type that names a role the sync does not know" "${cat_file} has the edge type in-collection with a to_type_constraints entry 'role:archive' that the sync does not write. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["to_type_constraints"] = ["role:archive"]')"
refuse_catalog "an edge type with a reverse name that is not a name" "${cat_file} has the edge type parent-of with a reverse_name that is not a name. Nothing has changed." "$(catalog_with 'c["edge_types"][1]["reverse_name"] = 7')"
refuse_catalog "a field whose searchable is not true or false" "${cat_file} has a field core.note.body whose searchable is not true or false. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["searchable"] = "no"')"
refuse_catalog "a field whose required is not true or false" "${cat_file} has a field core.note.body whose required is not true or false. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["required"] = "yes"')"

echo "a type catalog in other shapes"
fixture shapes "${work}/untagged.json"
catalog_with 'c["types"][0]["merge_policy"] = {"default": "keep_both_copies", "fields": {"title": "last_writer_wins", "language": "last_writer_wins"}}; c["types"].append({"id": "core.note.bare", "parent": "core.note", "label": "Bare", "description": "A note.", "version": 0, "fields": c["types"][0]["fields"]}); c["edge_types"][2]["from_type_constraints"] = ["core.note", "core.note.memo"]' \
  > "${work}/shapes/marfa/core/marfa-rules/src/builtin_catalog.json"
sync shapes
check "a default of both copies and a subtype with no field to add: the script succeeds" 0 "${status}"
check "a default of both copies names the fields that do not keep both, as values" 1 \
  "$(grep -cF '| [`merge_policy`](/catalog/type-definition#merge-policy) | `last_writer_wins` for `title` and `language`; `keep_both_copies` for every other field |' "${work}/shapes/docs/src/generated/catalog/core.note.md")"
check "an edge type that constrains its source adds a From types column, and several types are joined with or" \
  "$(printf '%s\n%s\n%s\n%s\n%s' '| Edge type       | Label         | Reverse label   | Reverse name | Cardinality    | `cascade_on_delete` | `written_from` | From types                      | To types                           |' '| --------------- | ------------- | --------------- | ------------ | -------------- | ------------------- | -------------- | ------------------------------- | ---------------------------------- |' '| `in-collection` | In collection | In collection   | None         | `many-to-many` | `orphan`            | `from`         | Any type                        | Any type with the role `container` |' '| `parent-of`     | Children      | Parent          | `child-of`   | `one-to-many`  | `cascade`           | `to`           | Any type                        | Any type                           |' '| `in-folder`     | In folder     | Folder contents | None         | `many-to-many` | `orphan`            | `none`         | `core.note` or `core.note.memo` | `system.folder`                    |')" \
  "$(cat "${work}/shapes/docs/src/generated/catalog/edge-types.md")"
check "a subtype with nothing to add is a heading and its description" \
  "$(printf '### core.note.bare [#core-note-bare]\n\nA note.')" "$(sed -n '/^### core.note.bare \[#core-note-bare\]$/,$p' "${work}/shapes/docs/src/generated/catalog/core.note.md")"

echo "a subtype that repeats or changes what its parent says"
fixture drift "${work}/untagged.json"
catalog_with 'base = c["types"][0]; c["types"].append({"id": "core.note.same", "parent": "core.note", "label": "Same", "description": "Says what the parent says.", "version": 0, "fields": base["fields"], "display_hints": dict(base["display_hints"]), "merge_policy": json.loads(json.dumps(base["merge_policy"]))}); c["types"].append({"id": "core.note.drift", "parent": "core.note", "label": "Drift", "description": "Says something else.", "version": 0, "fields": base["fields"], "display_hints": {"title_field": "language", "body_field": "body"}, "merge_policy": {"default": "keep_both_copies"}})' \
  > "${work}/drift/marfa/core/marfa-rules/src/builtin_catalog.json"
sync drift
drift_file="${work}/drift/docs/src/generated/catalog/core.note.md"
check "a subtype that differs from its parent: the script succeeds" 0 "${status}"
check "a subtype equal to its parent says nothing of hints or merge policy" \
  "$(printf '### core.note.same [#core-note-same]\n\nSays what the parent says.')" \
  "$(sed -n '/^### core.note.same/,/^### core.note.drift/p' "${drift_file}" | sed '$d')"
check "a subtype that differs says its hints and merge policy as values" \
  "$(printf '%s\n%s' '| [`title_field`](/catalog/type-definition#display-hints) | `language`                         |' '| [`merge_policy`](/catalog/type-definition#merge-policy) | `keep_both_copies` for every field |')" \
  "$(sed -n '/^### core.note.drift/,$p' "${drift_file}" | grep '^| \[`')"
check "the parent says its own hints once, and a subtype equal to it adds none" 1 \
  "$(grep -cE '^\| \[`title_field`\].*\| `title` +\|$' "${drift_file}")"

echo "a type catalog with guidance"
fixture guidance "${work}/untagged.json"
catalog_with 'base = c["types"][0]; base["guidance"] = "**Use for**\n\n- A thought. A `core.note`, not {this} or <that>.\n"; c["types"].append({"id": "core.note.guided", "parent": "core.note", "label": "Guided", "description": "A guided note.", "guidance": "Use for guided notes.", "version": 0, "fields": base["fields"]})' \
  > "${work}/guidance/marfa/core/marfa-rules/src/builtin_catalog.json"
sync guidance
guidance_file="${work}/guidance/docs/src/generated/catalog/core.note.md"
check "a type with guidance: the script succeeds" 0 "${status}"
check "a top-level type's guidance comes first, under its heading and before the fields" \
  "$(printf '## Guidance\n\n**Use for**\n\n- A thought. A `core.note`, not \\{this} or \\<that>.\n\n## Fields')" "$(sed -n '1,/^## Fields$/p' "${guidance_file}")"
check "a subtype's guidance follows its description under an anchored heading" \
  "$(printf '### core.note.guided [#core-note-guided]\n\nA guided note.\n\n#### Guidance [#core-note-guided-guidance]\n\nUse for guided notes.')" \
  "$(sed -n '/^### core.note.guided /,$p' "${guidance_file}")"
refuse_catalog "guidance that is not text" "${cat_file} has guidance for core.note that is not text. Nothing has changed." "$(catalog_with 'c["types"][0]["guidance"] = ["a"]')"
refuse_catalog "empty guidance" "${cat_file} has guidance for core.note that is not text. Nothing has changed." "$(catalog_with 'c["types"][0]["guidance"] = "  "')"
# refuse_catalog reads its catalog with printf %b, so a JSON \n escape is doubled to survive it.
refuse_catalog "guidance with a heading" "${cat_file} has guidance for core.note with a heading or a code fence, which the sync does not write. Nothing has changed." "$(catalog_with 'c["types"][0]["guidance"] = "Intro" + chr(10) + "## Use for"' | sed 's/\\/\\\\/g')"
refuse_catalog "guidance with a code fence" "${cat_file} has guidance for core.note with a heading or a code fence, which the sync does not write. Nothing has changed." "$(catalog_with 'c["types"][0]["guidance"] = chr(10).join(["```", "x", "```"])' | sed 's/\\/\\\\/g')"

echo "a type catalog with plurals, labels, members, ranges and statuses"
fixture labels "${work}/untagged.json"
catalog_with 'n = c["types"][0]; n["plural"] = "Notes"; n["fields"]["title"]["label"] = "Heading"; n["fields"]["rating"] = {"type": "integer", "description": "A rating", "minimum": 1, "maximum": 5}; n["fields"]["progress"] = {"type": "status", "description": "Progress", "status_values": [{"value": "planned", "group": "not_started"}, {"value": "done", "group": "completed"}]}; n["fields"]["stage"] = {"type": "status", "description": "Stage", "status_values": [{"value": "not_started", "group": "not_started"}, {"value": "completed", "group": "completed"}]}; n["fields"]["links"] = {"type": "array", "description": "Links", "items_type": "object", "items_fields": {"value": {"type": "url", "label": "Link", "description": "The link", "required": True}}}; n["fields"]["anchor"] = {"type": "string", "description": "An anchor", "searchable": False}; c["edge_types"][1]["acyclic"] = True' \
  > "${work}/labels/marfa/core/marfa-rules/src/builtin_catalog.json"
sync labels
labels_file="${work}/labels/docs/src/generated/catalog/core.note.md"
check "plurals, labels, members, ranges and statuses: the script succeeds" 0 "${status}"
check "the plural is a setting" 1 "$(grep -cF '| `plural`' "${labels_file}")"
check "a field's label follows its description" 1 "$(grep -cE '^\| `title` +\| `string` +\| A title \\\| or not\. Label: Heading\. +\|$' "${labels_file}")"
check "a range is in the kind" 1 "$(grep -cF '`integer` (1 to 5)' "${labels_file}")"
check "a status field's words are listed with their groups" 1 "$(grep -cF 'Progress. Values: `planned` (group `not_started`), `done` (group `completed`).' "${labels_file}")"
check "words named as their own groups say the groups once" 1 "$(grep -cF 'Stage. Values: `not_started`, `completed`, each in the group of the same name.' "${labels_file}")"
check "a member of a list of entries follows its field, with its label" 1 "$(grep -cE '^\| `links\[\]\.value` +\| `url`, required +\| The link\. Label: Link\. +\|$' "${labels_file}")"
check "a field left out of search says so in its kind" 1 "$(grep -cE '^\| `anchor` +\| `string`, not searchable +\| An anchor\. +\|$' "${labels_file}")"
check "an acyclic edge type says so" 1 "$(grep -cE '^\| `acyclic` +\| `true` +\|$' "${work}/labels/docs/src/generated/catalog/edges.md")"
refuse_catalog "a field with an empty label" "${cat_file} has a field core.note.body whose label is not a label. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["label"] = ""')"
refuse_catalog "a status with no words" "${cat_file} has a status core.note.body whose status_values are not a list of values and groups. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["type"] = "status"; c["types"][0]["fields"]["body"]["status_values"] = []')"
refuse_catalog "status words on a field that is not a status" "${cat_file} has status_values on core.note.body, which is not a status. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["status_values"] = []')"
refuse_catalog "a range that is not a number" "${cat_file} has a minimum on core.note.body that is not a number. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["minimum"] = "1"')"
refuse_catalog "members on a field that is not a list of objects" "${cat_file} has items_fields on core.note.body, which is not an array of objects. Nothing has changed." "$(catalog_with 'c["types"][0]["fields"]["body"]["items_fields"] = {"a": {"type": "string", "description": "A"}}')"
refuse_catalog "an acyclic flag that is not true or false" "${cat_file} has the edge type in-collection with an acyclic that is not true or false. Nothing has changed." "$(catalog_with 'c["edge_types"][0]["acyclic"] = "yes"')"

echo "a type catalog with tables"
fixture tables "${work}/untagged.json"
table_setup='n = c["types"][0]; n["tables"] = {"entries": {"label": "Log", "description": "What was logged", "order": "at", "columns": {"at": {"type": "datetime", "description": "When", "required": True}, "text": {"type": "string", "description": "What", "searchable": True, "max_length": 80}, "kind": {"type": "enum", "description": "Which", "enum_values": ["a", "b"], "label": "Kind"}, "file": {"type": "item", "description": "A file", "type_constraints": ["core.note"]}, "cost": {"type": "number", "description": "Cost", "minimum": 0, "adds_up": "sum"}}}}'
catalog_with "${table_setup}" > "${work}/tables/marfa/core/marfa-rules/src/builtin_catalog.json"
sync tables
tables_file="${work}/tables/docs/src/generated/catalog/core.note.md"
check "a type with a table: the script succeeds" 0 "${status}"
check "the table is a section after the settings, headed by its name and an anchor" 1 "$(grep -cF '### entries [#core-note-table-entries]' "${tables_file}")"
check "the table's description and order follow its heading, and its label is a value" \
  "What was logged|**label:** Log|**order:** \`at\`" "$(grep -F -e 'What was logged' -e '**order:**' -e '**label:**' "${tables_file}" | paste -sd'|' -)"
check "a required column says so in its kind, and a searchable one" 2 "$(grep -cE '^\| `(at)` +\| `datetime`, required +\||^\| `text` +\| `string`, searchable +\|' "${tables_file}")"
check "a column's limits, values, types, sum and label follow its description" 4 \
  "$(grep -cF -e 'Maximum length: 80.' -e 'Values: `a`, `b`. Label: Kind.' -e 'Types: `core.note`.' -e 'Adds up: `sum`.' "${tables_file}")"
check "a range is in a column's kind" 1 "$(grep -cF '`number` (at least 0)' "${tables_file}")"
refuse_catalog "a table with no columns" "${cat_file} has a table core.note.entries without columns. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["columns"] = {}')"
refuse_catalog "a table with a key the sync does not write" "${cat_file} has a key 'weight' on the table core.note.entries that the sync does not write. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["weight"] = 1')"
refuse_catalog "a column with a key the sync does not write" "${cat_file} has a key 'weight' on the column core.note.entries.at that the sync does not write. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["columns"]["at"]["weight"] = 1')"
refuse_catalog "a column of a type the sync does not know" "${cat_file} has a column core.note.entries.at without a type the sync knows. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["columns"]["at"]["type"] = "money"')"
refuse_catalog "an enum column with no values" "${cat_file} has an enum column core.note.entries.kind without values. Nothing has changed." "$(catalog_with "${table_setup}"'; del n["tables"]["entries"]["columns"]["kind"]["enum_values"]')"
refuse_catalog "a column that adds up in a way the sync does not know" "${cat_file} has an adds_up on core.note.entries.cost that the sync does not know. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["columns"]["cost"]["adds_up"] = "median"')"
refuse_catalog "a column whose required is not true or false" "${cat_file} has a column core.note.entries.at whose required is not true or false. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["columns"]["at"]["required"] = "yes"')"
refuse_catalog "type constraints that are not a list" "${cat_file} has type_constraints on core.note.entries.file that are not a list of types. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["columns"]["file"]["type_constraints"] = "core.note"')"
refuse_catalog "an order that names no column" "${cat_file} has a table core.note.entries whose order is not one of its own columns. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["order"] = "nothing"')"
refuse_catalog "an order that names a column that cannot order" "${cat_file} has a table core.note.entries whose order is not one of its own columns. Nothing has changed." "$(catalog_with "${table_setup}"'; n["tables"]["entries"]["order"] = "file"')"
refuse_catalog "a type with an empty tables object" "${cat_file} has no tables for core.note. Nothing has changed." "$(catalog_with 'c["types"][0]["tables"] = {}')"

# spec_with <python statements on the spec s>: the fixture's spec, changed.
spec_with() {
  python3 -c 'import json, sys; s = json.load(open(sys.argv[1])); exec(sys.argv[2]); print(json.dumps(s))' "${work}/untagged.json" "$1"
}
sch_file="@marfa@/openapi.json"
echo "a spec without the schemas the Catalog reads"
refuse "no components" "${sch_file} does not describe the item, edge and event schemas the sync reads (KeyError: 'components'). Nothing has changed." "$(spec_with 'del s["components"]')"
refuse "no item schema" "${sch_file} has no schema Item. Nothing has changed." "$(spec_with 'del s["components"]["schemas"]["Item"]')"
refuse "no stream frame schema" "${sch_file} has no schema StreamLiveFrame. Nothing has changed." "$(spec_with 'del s["components"]["schemas"]["StreamLiveFrame"]')"
refuse "an edge schema with no properties" "${sch_file} has no properties on the schema Edge. Nothing has changed." "$(spec_with 's["components"]["schemas"]["Edge"]["properties"] = {}')"
refuse "a frame with no name constant" "${sch_file} has no event_type constant on the schema CursorAheadFrame. Nothing has changed." "$(spec_with 'del s["components"]["schemas"]["CursorAheadFrame"]["properties"]["event_type"]["const"]')"
refuse "a webhook body that adds nothing to its frame" "${sch_file} has a webhook schema WebhookEdgeEvent that is not a frame plus its delivery fields. Nothing has changed." "$(spec_with 's["components"]["schemas"]["WebhookEdgeEvent"]["allOf"] = [s["components"]["schemas"]["WebhookEdgeEvent"]["allOf"][0]]')"
refuse "a webhook body that is not a frame plus its fields" "${sch_file} has a webhook schema WebhookItemEvent that is not a frame plus its delivery fields. Nothing has changed." "$(spec_with 's["components"]["schemas"]["WebhookItemEvent"] = {"type": "object"}')"
refuse "an array property with no items" "${sch_file} has an array property with no items. Nothing has changed." "$(spec_with 's["components"]["schemas"]["Edge"]["properties"]["tags"] = {"type": "array", "description": "Tags."}')"
refuse "an item enum the sync cannot reach the values of" "${sch_file} has the property state, an enum whose values the sync cannot reach. Nothing has changed." "$(spec_with 's["components"]["schemas"]["Item"]["properties"]["state"] = {"type": "array", "items": {"type": "string", "enum": ["a", "b"]}, "description": "States."}')"
refuse "an item field in no group" "${sch_file} has the item field colour, which the sync puts in no group. Nothing has changed." "$(spec_with 's["components"]["schemas"]["Item"]["properties"]["colour"] = {"type": "string", "description": "A colour."}')"
refuse "a property with no type" "${sch_file} has a property with no type. Nothing has changed." "$(spec_with 'del s["components"]["schemas"]["Edge"]["properties"]["id"]["type"]')"

echo "a spec whose webhook bodies add different fields"
spec_with 's["components"]["schemas"]["WebhookDeliveryAttempt"]["properties"]["attempt"] = {"type": "integer", "description": "Which attempt."}' > "${work}/two-deliveries.json"
fixture two-deliveries "${work}/two-deliveries.json"
sync two-deliveries
check "two shapes of webhook body: the script succeeds" 0 "${status}"
check "each kind of webhook body gets its own table when their fields differ" \
  "## Item webhook delivery fields|## Rows webhook delivery fields|## Edge webhook delivery fields|## Attention webhook delivery fields|4" \
  "$(grep '^## .*webhook delivery fields$' "${work}/two-deliveries/docs/src/generated/catalog/event-fields.md" | paste -sd'|' -)|$(grep -c '^## .*webhook delivery fields$' "${work}/two-deliveries/docs/src/generated/catalog/event-fields.md")"
check "the field the shared schema adds is in the edge table" 1 \
  "$(sed -n '/^## Edge webhook delivery fields$/,/^## Attention webhook/p' "${work}/two-deliveries/docs/src/generated/catalog/event-fields.md" | grep -c '`attempt`')"

check "the housekeeping rows are copied without their markers" \
  '| Job | What it does |
| --- | ------------ |
| `trash-purge` | Purges expired trash. |' "$(cat "${work}/good/docs/src/generated/housekeeping.md")"

# The headers and indexes link types to Catalog pages, so the sync rewrites them from the held lists, and writes nothing for the connectors when the docs hold none.
echo "the connectors' headers after a catalog change"
check "with no copy of the connectors' list, the sync writes nothing for the connectors" "no" \
  "$([ -e "${work}/good/docs/src/generated/connectors" ] && echo yes || echo no)"
fixture connectors "${work}/untagged.json"
mkdir -p "${work}/connectors/docs/src/generated/connectors"
cp "${here}/../../scripts/sync-from-plugins.sh" "${work}/connectors/docs/scripts/sync-from-plugins.sh"
printf '%s\n' '{"schema":2,"connectors":[{"directory":"connectors/readwise","name":"readwise","title":"Readwise","description":"Sources.","source":"readwise","sourceName":"Readwise","types":["core.note"],"carriesBack":true,"carriedTypes":["core.note"],"addedIn":null}]}' \
  > "${work}/connectors/docs/src/generated/connectors/connectors.json"
printf 'stale header\n' > "${work}/connectors/docs/src/generated/connectors/readwise.md"
mkdir -p "${work}/connectors/docs/src/generated/plugins"
printf '%s\n' '{"schema":1,"families":[]}' > "${work}/connectors/docs/src/generated/plugins/families.json"
sync connectors
check "a sync with the connectors' list held succeeds" 0 "${status}"
check "and its header links the type the new catalog has a page for" \
'- **Source:** `readwise`, shown as Readwise
- **Types:** [`core.note`](/catalog/note)
- **Can carry changes back:** Yes, for [`core.note`](/catalog/note)
- **Added in:** no plugins release yet' "$(cat "${work}/connectors/docs/src/generated/connectors/readwise.md")"
check "and the list itself is as it was" \
"$(printf '%s' '{"schema":2,"connectors":[{"directory":"connectors/readwise","name":"readwise","title":"Readwise","description":"Sources.","source":"readwise","sourceName":"Readwise","types":["core.note"],"carriesBack":true,"carriedTypes":["core.note"],"addedIn":null}]}')" \
"$(cat "${work}/connectors/docs/src/generated/connectors/connectors.json")"

echo "temporary files"
check "no temporary file or folder is left behind, by a success or a refusal" "" "$(ls -A "${work}/tmp")"

echo "the workflow"
check "CI runs this test" 1 "$(grep -cF 'run: bash .github/scripts/sync-from-marfa.test.sh' "${here}/../workflows/ci.yml")"

printf '\nsync-from-marfa: %d passed, %d failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
