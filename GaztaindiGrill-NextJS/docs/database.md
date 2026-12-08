# Database documentation

This document describes the database schema used by the web's `/api` routes, the engine and the relations between tables. It was checked against the real database (`SHOW CREATE TABLE`), not against the code.

## 1. Database engine

- **System**: **MariaDB 11.4**, the Home Assistant add-on. It speaks the MySQL protocol.
- **Connection library**: **Drizzle ORM** on top of `mysql2`.
- **Connection handling**: a `mysql2` pool in `src/db/index.ts`, kept on `globalThis` so that `next dev`'s reload does not open a new one on every change. Configured with the server's `DB_*` variables.
- **Schema in code**: `src/db/schema.ts`. It is written by hand from the real database, because `drizzle-kit pull` hangs on MariaDB's `json_valid` constraint. If you change a table, change that file too.
- **Schema changes**: still done by hand in SQL. `drizzle.config.ts` already points at `./drizzle`, in case it moves to migrations with `drizzle-kit generate`.

## 2. Schema diagram (ERD)

The following Mermaid diagram shows the main tables and their relations.

```mermaid
erDiagram
    CATEGORIES {
        INT id PK "Primary key"
        VARCHAR(200) name "Category name"
    }

    USERS {
        INT id PK "Primary key"
        VARCHAR(100) name "User name"
        TIMESTAMP creation_date "Creation date"
        BOOLEAN is_active "Soft delete (1=active, 0=inactive)"
    }

    PROGRAMS {
        INT id PK "Primary key"
        VARCHAR(200) name "Program name"
        VARCHAR(1000) description "Detailed description"
        INT category_id FK "Reference to CATEGORIES"
        INT user_id FK "Reference to USERS"
        LONGTEXT steps_json "Program steps as JSON"
        DATE creation_date "Creation date"
        DATE update_date "Last update date"
        INT usage_count "Usage counter"
        BOOLEAN is_active "Soft delete (1=active, 0=inactive)"
        ENUM reference_type "absolute or relative"
    }

    PROGRAMS }|--|| CATEGORIES : "belongs to"
    PROGRAMS }|--|| USERS : "created by"
```

## 3. Tables

### Table: `categories`

Stores the categories that group cooking programs.

| Column | Data type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY`, `AUTO_INCREMENT` | Unique category id. |
| `name` | `VARCHAR(200)` | `NOT NULL`, `UNIQUE` | Category name (e.g. "Haragia", "Arraina"). A repeated name gives 409. |

---

### Table: `users`

Stores the people who create programs. The web client asks to pick one the first time the app is opened and remembers it in `localStorage`.

| Column | Data type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY`, `AUTO_INCREMENT` | Unique user id. |
| `name` | `VARCHAR(100)` | `NOT NULL`, `UNIQUE` | User name (e.g. "Jon"). |
| `creation_date` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP`| Date and time the row was created. |
| `is_active` | `BOOLEAN` / `TINYINT(1)` | `DEFAULT 1` | For soft delete. 1 for active, 0 for inactive. |

The foreign key from `programs` prevents deleting a user who has programs, which is why `is_active` exists: a user who no longer cooks is deactivated, not deleted.

Nothing but the name is stored. Identity is self-declared — the user is picked from a dropdown, with no password — so a role could not be enforced and a PIN would be friction on every save.

---

### Table: `programs`

Holds the cooking programs with all their details and steps.

| Column | Data type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY`, `AUTO_INCREMENT` | Unique program id. |
| `name` | `VARCHAR(200)` | `NOT NULL` | Descriptive program name. |
| `description` | `VARCHAR(1000)` | `NULL` | Longer explanation of the program. |
| `category_id` | `INT` | `FOREIGN KEY(categories.id) ON DELETE SET NULL` | Id of the category it belongs to. |
| `user_id` | `INT` | `NOT NULL`, `FOREIGN KEY(users.id)` | Id of the user who created the program. |
| `steps_json` | `LONGTEXT` | `NOT NULL`, `CHECK (json_valid(steps_json))` | Array of JSON objects defining the cooking steps. Each step does one thing: `action`, `temperature`, `position`, `rotation` or `time`. A step with only `time` is a **wait**. In MariaDB `JSON` is an alias of `LONGTEXT`, and the API returns it as a string. |
| `creation_date` | `DATE` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP`| Day the row was created. |
| `update_date` | `DATE` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Day of the last update. The form sends it; the database does not set it on its own. |
| `usage_count` | `INT` | `NOT NULL`, `DEFAULT 0` | How many times the program has been used. |
| `is_active` | `BOOLEAN` / `TINYINT(1)` | `DEFAULT 1` | For soft delete. 1 for active, 0 for inactive. |
| `reference_type` | `ENUM('absolute','relative')` | `NOT NULL` | How each step's `position` field is read. `"absolute"`: the position is the fixed 0-100 % target. `"relative"`: the position is a delta (it may be negative) added to the grill's position when the program starts, and clamped to 0-100 %.

The creator's name is not stored here: it is read from `users` through the `JOIN` the program endpoints do, so renaming a user changes the creator shown on all their programs.

The `creator_name` column that used to do that job no longer exists. It went through a nullable intermediate state, so the old and new APIs could live side by side during the deploy, and was dropped afterwards along with narrowing `user_id` to `NOT NULL`.
