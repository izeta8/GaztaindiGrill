# API documentation

This document describes the GaztaindiGrill HTTP API. It lives in the Next.js project itself, as Route Handlers under `src/app/api/`, and replaces the old FastAPI service (`GaztaindiGrill-API`), which was deleted. Responses keep the exact shape FastAPI used to send, so the pages only had to change the URL.

## Base URL

There is none: the API shares the page's origin, so the client calls relative paths (`fetch('/api/programs')`). With no other host or port, no CORS is needed.

## How it is organised

| Layer | Where | What it does |
|---|---|---|
| Routes | `src/app/api/**/route.ts` | HTTP only: validates the body, calls the data layer and responds |
| Validation | `src/server/validation/*.ts` | `zod` schemas, in place of the Pydantic models |
| Data | `src/server/data/*.ts` | The queries, with Drizzle ORM. They already return the contract's snake_case shape |
| Connection | `src/db/index.ts`, `src/db/schema.ts` | The `mysql2` pool and the table schema (see [database.md](database.md)) |

Everything in `src/server/` and `src/db/` imports `server-only`, so if a client component imports it by mistake the build fails instead of sending the credentials to the browser. The connection is configured with `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME`, server variables read at startup (see `.env.example`).

Errors always respond `{ "success": false, "message": "..." }`, which is what the client shows in its notices. A 500 carries the reason MariaDB gave. Success messages are in Basque, like the rest of the UI.

---

## Data models

### Program

A `Program` object is a recipe or cooking program. The API returns the fields in `snake_case`.

```typescript
interface Program {
  id: number;
  name: string;
  description?: string;
  category_id?: number;
  steps_json: string;      // A JSON string holding an array of ProgramStep
  usage_count: number;
  user_id: number;         // Creator. The free-text creator_name column no longer exists
  user_name: string;       // Resolved by the API with a JOIN on users
  creation_date: string;   // Format: YYYY-MM-DD
  update_date: string;     // Format: YYYY-MM-DD
  is_active: number;       // 1 for true, 0 for false
  reference_type: 'absolute' | 'relative';
}
```

### ProgramStep

A `ProgramStep` is a single step inside a `Program`, and it does **one thing only**: move the grill or wait.

`time` alone is a **wait step**; it is not a delay attached to a movement. Steps that move the grill carry no time and advance as soon as they reach their target. The firmware resolves the type in the order the fields appear below, and skips a step that has none of them.

```typescript
interface ProgramStep {
  action?: string;        // only "flip" for now
  temperature?: number;   // in degrees Celsius
  position?: number;      // 0-100; in relative programs, an offset from -100 to 100
  rotation?: number;      // 0-359: the firmware ignores 360 and above; the form stores 356 and above as 0
  time?: number;          // in seconds
}
```

### Category

A category to group programs.

```typescript
interface Category {
  id: number;
  name: string;
}
```

---

## Endpoints

### Programs

#### `GET /api/programs`

Returns all active programs.

*   **Method:** `GET`
*   **Success response (200 OK):**
    ```json
    [
      {
        "id": 1,
        "name": "Txuleta",
        "description": "500 g txuleta on the embers.",
        "category_id": 1,
        "steps_json": "[{\"position\":50},{\"time\":300},{\"action\":\"flip\"}]",
        "usage_count": 42,
        "user_id": 1,
        "user_name": "Asador Gaztaindi",
        "creation_date": "2023-01-15",
        "update_date": "2023-05-20",
        "is_active": 1
      }
    ]
    ```

#### `GET /api/programs/{id}`

Returns one program by its ID. Unlike the list, it does not filter by `is_active`.

*   **Method:** `GET`
*   **Success response (200 OK):**
    ```json
    {
      "id": 1,
      "name": "Txuleta",
      // ... rest of the program's fields
    }
    ```

#### `POST /api/programs`

Creates a program.

*   **Method:** `POST`
*   **Request body:**
    ```json
    {
      "name": "New program",
      "description": "Optional description",
      "userId": 1,
      "stepsJson": "[{\"position\":30},{\"time\":60}]",
      "categoryId": 2,
      "referenceType": "absolute"
    }
    ```
    `referenceType` is optional and defaults to `absolute`. Without `name`, `stepsJson` or `userId` it responds 400.
*   **Success response (201 Created):**
    ```json
    { "success": true, "message": "Programa behar bezala sortu da", "id": 38 }
    ```

#### `PATCH /api/programs/{id}`

Updates an existing program. Only the fields to change need to be sent: a field that is missing or `null` is left as it was, so `categoryId: null` does not remove the category. It also accepts `userId`, `creationDate`, `updateDate`, `usageCount` and `referenceType`. With no field at all it responds 400; with an id that does not exist, 404.

*   **Method:** `PATCH`
*   **Request body:**
    ```json
    {
      "name": "Updated program name",
      "description": "Updated description",
      "stepsJson": "[{\"position\":30},{\"time\":120}]"
    }
    ```
*   **Success response (200 OK):**
    ```json
    { "success": true, "message": "Programa behar bezala eguneratu da" }
    ```

#### `DELETE /api/programs/{id}`

Soft delete: sets `is_active` to 0, so the program disappears from the list but stays in the database. 404 if it does not exist, 400 if it was already inactive.

*   **Method:** `DELETE`
*   **Success response (200 OK):**
    ```json
    { "success": true, "message": "Programa behar bezala desaktibatu da" }
    ```

### Categories

#### `GET /api/categories`

Returns all categories.

*   **Method:** `GET`
*   **Success response (200 OK):**
    ```json
    [
      { "id": 1, "name": "Haragia" },
      { "id": 2, "name": "Arraina" }
    ]
    ```

#### `POST /api/categories`

Creates a category. `name` is unique, so a repeated name returns 409.

*   **Method:** `POST`
*   **Request body:**
    ```json
    {
      "name": "New category"
    }
    ```
*   **Success response (201 Created):**
    ```json
    {
      "success": true,
      "id": 3,
      "message": "Kategoria behar bezala sortu da"
    }
    ```

### Users

#### `GET /api/users`

Returns the active users. `CurrentUserContext` fetches it at startup to validate the user stored in `localStorage`, and `ProgramForm` uses it for the creator dropdown.

*   **Method:** `GET`
*   **Success response (200 OK):**
    ```json
    [
      { "id": 1, "name": "Gaztaindi", "creation_date": "2026-09-10T23:09:29", "is_active": 1 }
    ]
    ```

#### `POST /api/users`

Creates a user. `name` is unique, so a repeated name returns 409 instead of 500.

*   **Method:** `POST`
*   **Request body:**
    ```json
    {
      "name": "Julen"
    }
    ```
*   **Success response (201 Created):**
    ```json
    {
      "success": true,
      "id": 3,
      "message": "Erabiltzailea behar bezala sortu da"
    }
    ```
