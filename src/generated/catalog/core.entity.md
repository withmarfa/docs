## Fields

| Field                        | Kind                         | Description                                                                                                                    |
| ---------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `name`                       | `string`, required           | The name to show for the entity.                                                                                               |
| `url`                        | `url`                        | Web address. Label: URL.                                                                                                       |
| `description`                | `string`                     | A short description of the entity.                                                                                             |
| `emails`                     | `array` of `object`          | Email addresses. The first entry is the main one, and an entry's label is free text, such as work or home.                     |
| `emails[].value`             | `email`, required            | The email address. Label: Email.                                                                                               |
| `emails[].label`             | `string`                     | What the entry is for, such as work or home.                                                                                   |
| `phones`                     | `array` of `object`          | Phone numbers. The first entry is the main one, and an entry's label is free text, such as work or home. Label: Phone Numbers. |
| `phones[].value`             | `string` (`phone`), required | The phone number, in E.164 form where known. Label: Number.                                                                    |
| `phones[].label`             | `string`                     | What the entry is for, such as work or home.                                                                                   |
| `addresses`                  | `array` of `object`          | Postal addresses. The first entry is the main one, and an entry's label is free text, such as work or home.                    |
| `addresses[].label`          | `string`                     | What the entry is for, such as work or home.                                                                                   |
| `addresses[].street_address` | `string`                     | Street line.                                                                                                                   |
| `addresses[].locality`       | `string`                     | City or town.                                                                                                                  |
| `addresses[].region`         | `string`                     | State, province, or county.                                                                                                    |
| `addresses[].postal_code`    | `string`                     | Postcode or ZIP code.                                                                                                          |
| `addresses[].country`        | `string`                     | Country name or code.                                                                                                          |
| `image_url`                  | `url`                        | Logo or brand image. Label: Image URL.                                                                                         |
| `thumbnail`                  | `thumbnail`                  | A small preview, supplied by whoever saved it.                                                                                 |
| `legal_name`                 | `string`                     | Official registered name.                                                                                                      |
| `founded`                    | `date`                       | Founding date (ISO 8601).                                                                                                      |
| `notes`                      | `string`                     | Your own comments, kept apart from the entity's details.                                                                       |

## Settings

| Setting                                                 | Value                              |
| ------------------------------------------------------- | ---------------------------------- |
| `plural`                                                | Entities                           |
| [`title_field`](/catalog/type-definition#display-hints) | `name`                             |
| [`icon`](/catalog/type-definition#display-hints)        | `lucide:shapes`                    |
| [`merge_policy`](/catalog/type-definition#merge-policy) | `last_writer_wins` for every field |

## Subtypes

### core.entity.person [#core-entity-person]

A person, with their name, contact details and job.

| Setting                                          | Value         |
| ------------------------------------------------ | ------------- |
| `plural`                                         | People        |
| [`icon`](/catalog/type-definition#display-hints) | `lucide:user` |

| Field          | Kind     | Description                         |
| -------------- | -------- | ----------------------------------- |
| `given_name`   | `string` | Given (first) name.                 |
| `family_name`  | `string` | Family (last) name.                 |
| `middle_name`  | `string` | Middle or additional name.          |
| `prefix`       | `string` | Honorific prefix (Dr, Mr, Prof).    |
| `suffix`       | `string` | Honorific suffix (PhD, Jr, OBE).    |
| `nickname`     | `string` | Familiar name or alias.             |
| `organization` | `string` | Associated organization.            |
| `job_title`    | `string` | Position or job title.              |
| `department`   | `string` | Department within the organization. |
| `birthday`     | `date`   | Date of birth (ISO 8601).           |
| `pronouns`     | `string` | Pronouns.                           |

### core.entity.place [#core-entity-place]

A place, such as a cafe, an office or a city, with its address and coordinates.

| Setting                                          | Value            |
| ------------------------------------------------ | ---------------- |
| `plural`                                         | Places           |
| [`icon`](/catalog/type-definition#display-hints) | `lucide:map-pin` |

| Field            | Kind                 | Description                         |
| ---------------- | -------------------- | ----------------------------------- |
| `street_address` | `string`             | Street line.                        |
| `locality`       | `string`             | City or town.                       |
| `region`         | `string`             | State, province, or county.         |
| `postal_code`    | `string`             | Postcode or ZIP code.               |
| `country`        | `string` (`iso3166`) | ISO 3166-1 alpha-2 country code.    |
| `timezone`       | `string`             | IANA timezone. Label: Time Zone.    |
| `latitude`       | `number`             | Latitude of the place.              |
| `longitude`      | `number`             | Longitude of the place.             |
| `altitude`       | `number`             | Altitude in meters above sea level. |
