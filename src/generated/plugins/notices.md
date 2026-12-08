- **Family:** Notices (`notices`)
- **Version:** 0.0.27
- **Added in:** plugins release 0.0.26
- **Mark:** `lucide:bell`
- **Maker:** WithMarfa
- **Oldest Marfa:** 0.0.92
- **Description:** Receive what tools and agents tell you as notices: alerts, requests and updates, each open until handled.

## Types

| Type                    | Label   | Kind or group | Parent                       | Mark                                  | Description                                                                                                |
| ----------------------- | ------- | ------------- | ---------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `common.notice`         | Notice  | group         | [`core.task`](/catalog/task) | `lucide:bell`                         | Groups the notice kinds: what a tool or an agent tells a person or their agents, open until it is handled. |
| `common.notice.alert`   | Alert   | kind          | `common.notice`              | `lucide:triangle-exclamation-point`   | Something went wrong, such as a failed job or an error, and someone may need to act.                       |
| `common.notice.request` | Request | kind          | `common.notice`              | `lucide:message-circle-question-mark` | A decision or an answer is needed before work can go on.                                                   |
| `common.notice.update`  | Update  | kind          | `common.notice`              | `lucide:info`                         | Something to read, such as news or a result, that asks nothing of the reader.                              |

## Fields

| Type                    | Field     | Kind     | Description                                                              |
| ----------------------- | --------- | -------- | ------------------------------------------------------------------------ |
| `common.notice`         | `origin`  | `string` | The tool or agent the notice came from, such as GitHub or update-agents. |
| `common.notice.request` | `options` | `array`  | The choices offered, when there are fixed ones.                          |
| `common.notice.request` | `answer`  | `string` | The answer given.                                                        |

## Display hints

| Type                    | Hint          | Value   |
| ----------------------- | ------------- | ------- |
| `common.notice`         | `title_field` | `title` |
| `common.notice`         | `body_field`  | `body`  |
| `common.notice.alert`   | `title_field` | `title` |
| `common.notice.alert`   | `body_field`  | `body`  |
| `common.notice.request` | `title_field` | `title` |
| `common.notice.request` | `body_field`  | `body`  |
| `common.notice.update`  | `title_field` | `title` |
| `common.notice.update`  | `body_field`  | `body`  |

## Guidance

### `common.notice`

**Use for:** asking for every notice at once. A notice is what reaches a person or their agents from a tool or an agent. Write each one as a kind, never as a plain notice: `common.notice.alert`, `.request` or `.update`. Write notices at tier `feed`; they expire 30 days after they are made.

**Not for:** a log, which stays where it is made; work someone wants done, which is a ticket or a `core.task`.

**Body:** `title` says what happened. `body` holds the detail. `origin` names the tool or agent. `url` is where it happened, `priority` how soon it matters, and `assignees` the person it needs. Give a notice a `source_id` naming what it is about, such as a job and its failing check, so a repeat updates the open one.

**Open:** a status other than `completed` or `canceled`, or none. A writer sets `not_started`. A reader sets `completed` once handled, or `canceled` when it no longer applies.

### `common.notice.alert`

**Use for:** something that went wrong: a failed job, a refused request or an error. An error is an alert; it has no kind of its own.

**Not for:** a question for the reader, which is a request; a result that needs nothing done, which is an update; a log line, which stays where it is made.

**Body:** `title` names what failed. `body` says what happened and what was tried. `url` links the failing run or page. Set `priority` by how soon someone must act. Repeats of one failure share a `source_id`, so they update this alert.

### `common.notice.request`

**Use for:** a decision or an answer that someone must give before work can go on.

**Not for:** a failure, which is an alert; news that needs no reply, which is an update; work to be done, which is a ticket.

**Body:** `title` is the question, asked so that it can be answered. `body` gives what the reader needs to choose. `options` lists the choices when they are fixed; leave it out for a free answer. Whoever answers writes `answer` and sets `status` to `completed`. `assignees` names who must answer.

### `common.notice.update`

**Use for:** something to read that needs no action, such as news, a finished job or a summary.

**Not for:** a failure, which is an alert; a question, which is a request; a log, which stays where it is made.

**Body:** `title` says what the update is. `body` holds the detail. Mark it `completed` once read, or `canceled` when it no longer applies. Repeats of the same update share a `source_id`.
