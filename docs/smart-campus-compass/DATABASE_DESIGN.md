# SMART CAMPUS COMPASS — Database Design

PostgreSQL 16 + PostGIS. Normalized, tenant-isolated: every campus-owned row carries
`campus_id`. All tables: `id` PK, `created_at`, `updated_at` (existing convention).

## Hierarchy (Spec §6–7)

```
University 1──N Campus 1──N Building 1──N Floor 1──N Room
                                   │           │         │
                                   │           │         └─ classification (PUBLIC/STUDENT_STAFF/STAFF_ONLY/RESTRICTED)
                                   │           ├─ FloorPlan 1──N (markers/nodes are normalized 0–1 coords)
                                   │           └─ QRCheckpoint N──1 NavigationNode
                                   └─ NavigationNode N──N NavigationNode via NavigationEdge (graph)
User 1──N CampusMembership N──1 Campus        (the ONLY university/campus link for a user)
User 1──N RefreshToken / EmailVerificationToken / PasswordResetToken / Favorite / SearchHistory / NavigationHistory / AuditLog
```

## Entities (Spec §16) — target schema

| Entity | Key fields | Notes / constraints |
|---|---|---|
| `users` | full_name, email (unique), password_hash, is_active, is_super_admin, profile_picture | Email is identity across universities; role is **not** global — see memberships. (Legacy `role` enum migrated in Phase 3.) |
| `universities` | name, short_name, country, region, website, status (`ACTIVE/INACTIVE`) | Super-admin managed |
| `campuses` | university_id FK, name, description, address, geom Point (PostGIS) + lat/lng fallback during migration | Unique (university_id, name) |
| `campus_memberships` | user_id FK, campus_id FK, role (`CAMPUS_ADMIN/STUDENT/STAFF/VISITOR`), status (`PENDING/APPROVED/REJECTED/SUSPENDED`), verified_at | Unique (user_id, campus_id). **Authorizes tenant access; replaces "pick a role at registration".** Super admins bypass via `is_super_admin`. |
| `buildings` | campus_id FK, name, code, description, geom Point | Unique (campus_id, code) |
| `floors` | building_id FK (cascade), floor_number, floor_name | Unique (building_id, floor_number) where number present |
| `rooms` | floor_id FK (cascade), room_number, room_name, description, room_type, capacity, access_classification, plan_x/plan_y (normalized, nullable) | `access_classification` defaults to `PUBLIC` only when admin explicitly sets it — no silent public exposure of restricted rooms |
| `floor_plans` | floor_id FK, file_path, file_type (`PNG/JPG/PDF→rendered PNG`), width_px/height_px, version | PDF → rendered image + page retained as source |
| `navigation_nodes` | floor_id FK, node_type (`ROOM/CORRIDOR/ENTRANCE/STAIRS/ELEVATOR/QR`), room_id nullable, x/y normalized | Graph vertices |
| `navigation_edges` | from_node_id, to_node_id FKs, distance_m, is_accessible, is_bidirectional, requires_stairs | Unique unordered pair; directed edges allowed |
| `qr_checkpoints` | node_id FK (unique), token_hash (unique), status (`ACTIVE/REVOKED`), last_scanned_at | QR payload = opaque token only; store hash, never raw token |
| `location_permissions` | room_id FK, classification snapshot + rule detail | **Phase 4 decision: not created.** The classification on the room + approved-membership role covers the MVP; add per-group rules only if a real requirement appears. |
| `email_verification_tokens` | user_id FK, token_hash, expires_at, consumed_at | Single-use, expiring |
| `password_reset_tokens` | user_id FK, token_hash, expires_at, consumed_at | Single-use, expiring; reset consumes all refresh tokens |
| `refresh_tokens` | user_id FK, token_hash, family_id, expires_at, revoked_at, replaced_by_id | Rotation: each use issues successor, reuse of revoked token fouls the family |
| `favorites` | user_id FK, room_id FK | Unique (user, room) — backend version of today's localStorage list |
| `search_history` | user_id FK, campus_id FK, query, created_at | Prune/retain policy in Phase 8 |
| `navigation_history` | user_id FK, campus_id FK, start/end refs, mode (`OUTDOOR/INDOOR`), distance_m, duration_s | |
| `audit_logs` | user_id FK, campus_id nullable, action, resource, ip_address | Existing `audits` table evolves; extend with campus_id |
| `students` (legacy) | user_id FK unique, student_number, year_of_study, department, program | Legacy Phase-3 decision: fold into membership profile or keep as optional 1:1 profile; do not duplicate user data |

Indexes: FK indexes; GiST on geometry columns; GIN trigram + full-text on room/
building search fields (Phase 8); unique constraints above.

## Existing schema → target (migration path)

| Legacy (today) | Target | Phase |
|---|---|---|
| `users.role` enum (ADMIN/STAFF/STUDENT/VISITOR) | `is_super_admin` + `campus_memberships.role` | 3 |
| `buildings` (no campus) | + `university`/`campus` rows; MUST seeded as first tenant | 3 |
| `locations` (Float lat/lng, 1:1 room) | Room becomes the location; coords → PostGIS `geom` on building/room; outdoor graph nodes become `navigation_nodes` (outdoor type) | 3–4 |
| `routes` (start/end location edges) | Superseded by `navigation_edges` (superset: accessibility, direction, floor transitions) | 5–6 |
| `audits` | `audit_logs` (+campus_id) | 3 |

## Phase 1 (this change)

- docker-compose `db`: `postgis/postgis:16-3.4` (same PG16 major → existing `pgdata`
  volume reusable), credentials parametrized by env (`POSTGRES_DB/USER/PASSWORD`).
- Alembic migration `e5f6a7b8c9d0` enables the `postgis` extension on PostgreSQL
  and is a no-op on SQLite (test suite), so `Base.metadata.create_all` tests are unaffected.
- No table changes yet — geometry columns land with the Phase 3/4 rebuild.

## Phase 4 (done)

- `buildings.campus_id` (FK, indexed; legacy rows backfilled to first campus),
  `buildings.latitude/longitude` (indexed floats; PostGIS `geom` column deferred
  to Phase 7 with the routing provider decision — extension already enabled).
- `rooms.description`, `rooms.access_classification` (enum, indexed, DB default
  `PUBLIC` for legacy rows; v1 create requires an explicit classification),
  `rooms.plan_x/plan_y` (normalized 0–1, populated via Phase 5 floor plans).
- Legacy public reads (`/Map/*`, `/Room` GETs, AI tool location queries via
  `_location_query`) filter to `PUBLIC` rooms only.

## Phase 5 (done)

- `floor_plans` (floor FK cascade, type PNG/JPG/PDF, display `file_path` +
  retained PDF `source_path`, px dimensions, `page_count`, `version` increment).
- `navigation_nodes` (floor FK cascade, `node_type` incl. QR placeholder type —
  tokens Phase 6, optional `room_id` FK, normalized x/y 0–1).
- `navigation_edges` (ordered-pair unique; service also blocks reverse duplicates;
  `distance_m` admin-configured — no assumed plan scale; `is_accessible`,
  `is_bidirectional`, `requires_stairs`).
