# Kitkap

Kanban-style project workspace built with Next.js and backed by RethinkDB.

## Development setup
1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` (or export equivalent env vars) and fill in your RethinkDB credentials.
3. Make sure RethinkDB is running and reachable.
4. Provision the database schema via `npm run db:init`.
5. Start the development server with `npm run dev` and open http://localhost:3000.

## RethinkDB configuration
Environment variables are read from `.env.*` files:

- `RETHINKDB_HOST`, `RETHINKDB_PORT`, `RETHINKDB_DB` select the target cluster and logical database (default `kitkap`).
- `RETHINKDB_USERNAME`, `RETHINKDB_PASSWORD` supply credentials; the driver falls back to the admin user if left empty.
- Set `RETHINKDB_TLS` to `true` (and optionally `RETHINKDB_CERT_PATH`) when connecting to TLS-enabled deployments.

Connection pooling and changefeed helpers live under `lib/rethinkdb/` and are safe to reuse across Next.js server actions and route handlers.

## Authentication
- The app uses [Auth.js](https://authjs.dev/) (NextAuth v4) with a credentials provider backed by the `users` table.
- Populate `NEXTAUTH_SECRET` (and optionally `NEXTAUTH_URL`) in your environment configuration.
- The server refuses to start in production without `NEXTAUTH_SECRET`; development falls back to an insecure placeholder so you can iterate quickly.
- Seed at least one user document with `provider: "credentials"` and a `password_hash` generated via `lib/auth/password.js`.
- The `/api/auth/[...nextauth]` route exposes the Sign In handlers; consume it from the client or custom UI as needed.
- Middleware (`middleware.js`) redirects unauthenticated users to `/login`; the UI ships with `/login` and `/register` screens wired to the credentials flow.

## Schema overview
The provisioning script aligns with the product requirements: project-centric hierarchy, normalized join tables, and indexes optimized for the main interaction paths.

| Table | Purpose | Key attributes | Secondary indexes |
| --- | --- | --- | --- |
| `users` | account directory | `id`, `name`, `email`, `avatar`, `provider`, timestamps | `email` |
| `projects` | workspace/board | `id`, `name`, `key`, `owner_id`, `visibility`, timestamps | `owner_id` |
| `project_members` | membership + role | `id`, `project_id`, `user_id`, `role`, `invited_by`, timestamps | `project_id`, `user_id`, `project_user` |
| `columns` | kanban columns | `id`, `project_id`, `name`, `sort`, `wip_limit`, timestamps | `project_id`, `project_sort` |
| `cards` | tasks | `id`, `project_id`, `column_id`, `title`, `status`, `priority`, scheduling metadata, progress, creator metadata, timestamps | `project_id`, `column_id`, `sort`, `status`, `priority`, `due_at`, `created_by`, `project_column_sort`, `project_due` |
| `card_assignees` | card↔user mapping | `id`, `card_id`, `user_id`, `role_in_card` | `card_id`, `user_id` |
| `card_subtasks` | checklist items | `id`, `card_id`, `title`, `done`, `sort`, timestamps | `card_id`, `card_sort` |
| `card_tags` | tag dictionary | `id`, `project_id`, `name`, `color`, timestamps | `project_id`, `project_name_ci` |
| `card_tag_map` | card↔tag mapping | `id`, `card_id`, `tag_id` | `card_id`, `tag_id` |
| `attachments` | file/link metadata | `id`, `card_id`, `type`, `name`, `url`, `size`, `mime`, previews, ownership, timestamps | `card_id` |
| `comments` | threaded discussion | `id`, `card_id`, `user_id`, `parent_id`, `content`, `mentions`, timestamps | `card_id`, `parent_id` |
| `activities` | audit log | `id`, `project_id`, `actor_id`, `type`, `entity`, `diff`, timestamps | `project_id`, `actor_id` |
| `notifications` | in-app notifications | `id`, `user_id`, `project_id`, optional `card_id`, `type`, `payload`, `read`, timestamps | `user_id`, `project_id`, `read`, `user_project` |

### Changefeeds
Realtime updates should subscribe to the following tables: `columns`, `cards`, `comments`, `card_assignees`, `card_subtasks`, `card_tag_map`, `card_tags`.

### Integrity & lifecycle notes
- Enforce project ownership checks in application logic when creating or moving entities so every row keeps the originating `project_id`.
- Maintain application-level uniqueness for `users.email` and `card_tags(project_id, lower(name))` using the provided indexes.
- Remove binary payloads from document storage; only metadata (URL, MIME type, size, previews) is persisted in RethinkDB.
- Prefer soft deletes for cards and optionally comments to support recovery workflows; schedule cleanup jobs for notifications after 90–180 days.
- Activities should store both the triggering entity and a serialized `diff` to enable audit and undo tooling.

For deeper operational topics (backups, replicas, sharding, RBAC checks), extend the provisioning script or add dedicated maintenance jobs as the infrastructure grows.

## REST API surface
All handlers live under `app/api/*`. Each endpoint enforces RBAC based on the `project_members` table and optional card-scoped roles.

- `/api/me` – return the authenticated profile.
- `/api/projects` (GET, POST) – list and create projects.
- `/api/projects/[projectId]` (GET, PATCH, DELETE) – project detail and lifecycle.
- `/api/projects/[projectId]/members` (GET, POST, PATCH, DELETE) – manage project members and roles.
- `/api/projects/[projectId]/columns` (GET, POST) – list/create columns in a project.
- `/api/columns/[columnId]` (PATCH, DELETE) – update or remove a column.
- `/api/columns/[columnId]/cards` (GET, POST) – fetch or create cards in a column.
- `/api/cards/[cardId]` (GET, PATCH, DELETE) – card detail and edits.
- `/api/cards/[cardId]/move` (PATCH) – move card across columns with positional hints.
- `/api/cards/[cardId]/assignees` (GET, POST, DELETE) – manage card assignees.
- `/api/cards/[cardId]/subtasks` (GET, POST, PATCH, DELETE) – CRUD for card subtasks.
- `/api/cards/[cardId]/tags` (GET, POST, DELETE) – manage tag assignments (auto-creates tags per project).
- `/api/cards/[cardId]/attachments` (GET, POST, DELETE) – store metadata for files/links.
- `/api/cards/[cardId]/comments` (GET, POST) – threaded card discussions.
- `/api/notifications` (GET, PATCH) – fetch or mark notifications as read.
- `/api/search` (GET) – card search with filters (project, status, priority, tags, assignees, due windows).

## Web app
- `/login` and `/register` provide credentials-based access; registration calls `/api/auth/register` and automatically signs the user in.
- Authenticated screens begin at `/projects`, which lists boards based on `project_members` membership.
- `/projects/[projectId]` enforces RBAC on the server before rendering the board shell; mismatched permissions redirect back to the project list.
