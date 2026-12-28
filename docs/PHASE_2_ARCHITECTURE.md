# Phase 2 architecture proposal

## Status and scope

PRODUCT_SPEC.md V5.3 records the approved direction. Phases 2A–2G are implemented locally under the accelerated milestone. Migrations 003 and 004 are hosted and reconciled. See [closure evidence](PHASE_2_CLOSURE.md) for outstanding acceptance tests. Preserve the existing logo, roles and Phase 1 behavior. Automatic token refresh near expiry remains pending independent verification.

The Preparation Calendar is the central date-based planning and history interface. My Preparation is the overview and entry point. Timetables, tasks, topics and personal roadmaps are tools within the calendar, not competing destinations. Phases 2A–2C are engineering stages of one experience. Later sessions, diary and analytics will join the same dates and records; Phase 2E will project that history only with explicit consent. The separate Study Workspace and circular floating timer remain required.

## Home discovery and future delivery boundaries

Phase 2 must preserve Home as educational discovery. Daily Briefings, Live Study Rooms, Hourly Learning, CROW Academies, study resources, roadmaps and community discussions remain discovery sections. Retain labelled previews where infrastructure is unavailable. Personal planning belongs in My Preparation. Preserve the original logo, charcoal, midnight navy, purple and lavender palette, desktop-first layout and responsive mobile behavior.

Phase 3 delivers the single Daily Briefings system with videos up to two minutes in 9:16 portrait format. Home uses horizontally scrollable portrait cards. Desktop opens a dedicated portrait player with vertical navigation, and mobile uses full-screen vertical swiping. Concepts, shortcuts, PYQs, current affairs and preparation experiences share creator accounts and content infrastructure. Support following, saving to subject-wise revision collections, sharing and profile discovery. Rank by exam, subject and educational relevance. Scrolling does not count as study time. Do not add separate Shorts or Reels modules.

Phase 4 delivers free one-way Live Study Rooms in landscape 16:9 format. Home uses horizontally scrollable landscape cards showing creator, topic, exam and live status. Open a dedicated landscape live-stream player for silent study and educational explanations with host-controlled chat. Keep interactive paid classrooms separate from free rooms. Neither video system is part of Phase 2 implementation.

## Existing foundation

- React 19, Vite, React Router, TanStack Query and Supabase are in use. PDF.js is installed for the private Study Workspace and loaded on the reader route.
- §19–21 and §24 of PRODUCT_SPEC.md describe the calendar, timer, PDF workspace and tracking. §18 retains roadmap and timetable requirements. §9 and §35 retain Phase 3 Daily Briefings.
- §31 is a logical inventory, not a mandate to create every named table. The implemented schema is in `supabase/migrations/001_phase1_foundation.sql` and `002_phase1b_security.sql`. CLI history 001/002 was reconciled after manual application; the exact original combined permanent script is unavailable. Do not replay it.
- `public.exams`, `subjects`, `exam_subjects` and `languages` provide catalog identities and exam/subject membership. No topics or syllabus revisions exist. Profile target slugs are preferences, not measured progress.
- `preparation_tasks` already holds owner, exam/subject slugs, title, private notes, planned and recorded minutes, status, date and explicit `is_public`. Status is pending/in_progress/completed. `preparation_targets` holds owner, exam, optional subject, target date/type and status. Neither table is a time ledger. Historical recorded minutes do not prove start or stop times.
- `src/lib/dataAdapter.js` implements live Supabase and fictional localStorage paths, with normalization and error handling in `src/lib/database.js`. Existing prep reads fetch all dates. Task status and manual minutes are editable; target creation exists. No interval events, date diary, progress tree or file records exist.
- `src/pages/preparation/MyPreparationPage.jsx` owns task and target forms, today/all-date lists and manual minute logging. `src/pages/creator/CreatorPages.jsx` reuses the same records and provides a mode switch. `src/lib/studyDate.js` uses Asia/Kolkata calendar dates. `src/App.jsx` protects routes and gates creator access; `src/config/navigation.js` marks /library and /roadmaps as future destinations.
- `src/context/AuthContext.jsx` synchronizes sessions and account status. Migration 002 restricts direct access to owned records, limits writable columns and uses `crow_private.actor()`. Existing `crow_shared_tasks` exposes a restricted subset of explicitly public creator tasks to authenticated viewers. It does not support anonymous visitors or full history.
- Existing regression coverage in `src/test/navigationAndHome.test.jsx`, `rbacAndPrivacy.test.jsx`, `phase1b.test.js` and `sessionSync.test.jsx` protects preparation history, roles, privacy and session behavior. `supabase/tests/phase1b.sql` covers rollback-only database authorization. The occupied hosted project must not receive those fixtures.

## User journeys

1. A student selects an exam and subject, browses its syllabus, chooses a topic, schedules a task on a local date and links a target. A timetable provides planned blocks; a task is the dated work item. Editing the plan never creates actual study time.
2. From Study Workspace or the floating timer, the student selects a subject and optional topic, task and document, starts, pauses, resumes and saves. The timer survives route changes and reloads. A saved session contributes actual time once. Task completion remains explicit.
3. The student opens a date in My Preparation, reviews planned, completed, partial and pending tasks, additional study and private notes. Historical dates remain accessible. Analytics explain the included sources and timezone.
4. An activated creator sees the same preparation records in Creator Space. The owner selects individual items and fields for sharing, previews the public projection and can switch to Private Mode. A visitor explores only the permitted dates, topics and aggregates. Revocation affects the next server read.
5. In Study Workspace the student opens a private PDF, resumes the last page, annotates or bookmarks it, and optionally starts a timer linked to it. Reading or scrolling alone does not record study time.

## Routes and components

Proposed paths and filenames are planning names. Reuse existing shell, primitives, themes and route guards.

| Route | Responsibility |
|---|---|
| /preparation | Overview, existing quick entry and calendar link; preserve existing access |
| /preparation/calendar | Central date grid, selected-day tasks, recurrence, syllabus and personal roadmap controls |
| /preparation/calendar/:date | Possible deep link to a private daily diary in 2C |
| /preparation/analytics | Owner-only duration, progress and streak summaries |
| /study | Separate authenticated Study Workspace, session controls and current study context |
| /library | Personal document list and folders |
| /study/documents/:id | Authorized PDF reader, progress, annotations and bookmarks |
| /creator | Existing creator workspace, same preparation queries and opt-in sharing controls |
| /creators/:handle | Existing creator profile extended with restricted preparation exploration |

Add a shell-level TimerProvider and circular TimerWidget outside the route outlet. It owns UI state and observes the server-backed session, not a second study ledger. Compact shows elapsed time and controls, expanded edits context, minimized is a small restore control. Support pointer dragging/resizing, keyboard controls, viewport clamping, reduced motion and accessible labels. Persist non-sensitive geometry and mode locally per account. Clear owner state on logout and account switch. Lazy-load reader and analytics routes. Update navigation availability only as each stage ships. Keep Home discovery unchanged.

## Shared preparation engine

Propose a preparation service layer split out of `dataAdapter.js` with a common interface for Supabase and the development adapter. Keep existing methods as compatibility wrappers. Use owner-scoped query keys including user ID, timezone and date range, invalidate affected dates and summaries after writes, clear caches on sign-out. Pass errors through the existing query boundary. Pagination and bounded date ranges replace unbounded history fetches. Creator Space consumes the same selectors and mutations as My Preparation.

Separate planned work, actual time, syllabus progress and diary notes. A task can reference a topic and target; a session can reference a task without completing it. A timetable slot materializes a dated task with a unique occurrence key. Existing task dates remain canonical for dated work. Phase 2A supports private personal roadmaps, syllabus organization, targets, deadlines and milestones. Public publishing, following and copying remain deferred. Do not reschedule automatically without an explicit rule and user action.

## Logical data model and relationships

| Existing | Proposed extension or use |
|---|---|
| exams, subjects, exam_subjects | Keep catalog IDs and existing slugs. Add canonical topics and exam-specific syllabus mappings with required depth. |
| preparation_tasks | Keep IDs, owner, dates, status, notes and legacy minutes. Add nullable topic and target references and optional timetable occurrence link. Validate exam/subject compatibility server-side. |
| preparation_targets | Keep existing rows and types. Add optional topic scope and task links where needed; target progress derives from linked work or explicit milestone state. |
| creator_profiles | Keep same-account role and preparation_mode. Extend only if a separate student public-profile decision requires it. |
| study_sessions | Owner, source (timer/manual/legacy), subject, optional topic/task/document, state, UTC timestamps, timezone snapshot, version and idempotency key. One active or paused timer per owner. |
| study_session_intervals | Session FK, start/end instants, ordered sequence. Open interval only while running; no overlaps. Pauses are gaps. |
| preparation_days | Owner + local date unique, private note and optional diary fields. Derive task/time counts instead of storing duplicate totals. |
| personal_roadmaps / roadmap_items | Private roadmap with deadline and ordered syllabus or user-topic items. Reuse preparation targets for milestones. |
| timetable_rules / timetable_rule_revisions | Owner-scoped planned blocks and effective-dated recurrence rules. A task occurrence is unique per rule and nominal local date. |
| topic_progress / syllabus_item_progress | Separate owner + canonical topic foundation from owner + exam syllabus item depth. Use the five explicit states; no weighted mastery or automatic task completion. |
| preparation_share_settings / preparation_share_items | Owner-level enabled flag plus explicit per-item permissions and field allowlist; retain consent timestamps and revoke transactionally. Existing task flags need reviewed consent migration. |
| user_documents / document_folders | Owner, opaque private object key, verified metadata, size, checksum, upload state and optional folder. Do not store public URLs. |
| document_reading_progress / document_annotations / document_bookmarks | Owner + document; last page and position, page-scoped text ranges or normalized rectangles, annotation type/text and bookmarks. Separate from original PDF bytes. |

Proposed names are not executable schema. Prefer additive columns and reuse existing identities. Canonical topics have stable identities and optional parents. Exam syllabus items map those topics to the existing exam/subject pair, with their own hierarchy, required depth, order and evidence. Reuse foundational progress across mappings without treating it as proof of exam-specific depth. The five states are Not Started, In Progress, Studied, Practiced and Revised. Track exam-specific progress separately where depth differs. Task completion and timer duration never change either progress state automatically. Coverage is calculated separately for study, practice and revision, without weights.

Use UUID keys, owner FKs to profiles, nonnegative duration checks, date/page constraints, unique owner/date and owner/topic keys. Enforce same-owner references for tasks, sessions and documents through composite keys or trusted transactional checks. Index owner/date, owner/subject/date, session/interval order, topic parent/order, share lookup and document/page. Add partial unique active-timer index and interval overlap protection. Preserve Phase 1 account deletion and retention boundaries. Define deletion and archival policy before adding cascading deletion.

## Timer state and persistence

States are idle, running, paused and saved. Start creates a running session and opens an interval. Pause closes the current interval; resume opens a new one; stop closes any open interval and saves. Reset requires confirmation and discards only an unsaved session under an approved policy. Saved sessions require explicit correction, with audit provenance. Invalid transitions fail server-side.

Use server timestamps for authoritative transitions, a version for compare-and-swap, and request IDs for idempotent retries. A transaction locks the owner/session and enforces a single timer across tabs and devices. On conflict refetch and show the current state. Local monotonic time animates the display between server anchors. Rehydrate from the server after refresh or reconnect. Do not count render ticks, pauses, background throttling or video playback. Define a stale-running policy for crashes and offline gaps before accepting time; do not silently credit unlimited time. Queueing offline writes requires a separately approved reconciliation rule. Browser storage is a convenience for UI state, not authority.

## Calendar, analytics and dates

Store instants in UTC and a timezone identifier on the session. Start with Asia/Kolkata, consistent with `studyDate.js`. Convert each active interval into local-day slices using timezone-aware boundaries, including midnight and future daylight-saving transitions. Never derive a local date by slicing a UTC ISO timestamp. Use half-open ranges [start,end) so midnight is not counted twice. Retain the chosen timezone for historical attribution unless the owner explicitly requests recalculation.

Calendar date D combines tasks scheduled on D, their explicit statuses, session slices attributed to D, untasked study and the owner’s private diary entry. Mark in_progress as partial; pending and completed remain distinct. Additional study means actual time without a linked task, not duplicate minutes. Future dates show plans without fabricated actuals. Date details link to source records. A private note is never implicitly a public diary entry.

Duration sums saved active intervals and separately recorded manual entries, grouped by subject and local day. Exclude open sessions from finalized totals or label live estimates distinctly. Migrate legacy task recorded_minutes into explicitly labelled legacy manual entries once per task, attributed to task_date as an approximation. Retain original values and IDs. At cutover prevent legacy counters and ledger entries from both contributing. Edits must reconcile through one write path. Never invent interval timestamps for legacy minutes.

Proposed streak rule is consecutive local dates with qualifying positive saved study time, current streak ending today or yesterday, longest over all dates, preparation days distinct qualifying dates. Rest-day behavior, minimum duration, manual/legacy eligibility, and whether a completed task alone qualifies need owner approval. Report definitions alongside metrics. Subject and syllabus progress are separate from time and must not be inferred from it.

## Privacy and public profiles

Default all preparation data to private. Public Mode enables only selected records and approved fields, independently of creator teaching privileges. The owner explicitly chooses dates/topics and whether duration, streak, progress and history are shared. Preview the exact projection. No notes, document IDs, storage keys, annotations, target exam dates or personal account fields are implicitly shared. Consider aggregate inference from small date ranges before enabling detailed exploration.

Keep base tables owner-only under RLS with active-account checks. Use narrow security-definer RPCs with fixed search paths, explicit actor/visibility checks and explicit output columns. A share change and mode change are transactional. Recheck current consent and account status on every read; Private Mode, removed consent and suspension deny subsequent reads immediately. Avoid shared caches and stale public query data; invalidate on visibility changes and refetch on focus. Previously received copies cannot be recalled. Public search/indexing is disabled until approved.

Phase 1 currently permits authenticated discovery only. The approved term “visitors” leaves anonymous access unresolved. Recommend authenticated viewers first, with a separate reviewed anonymous projection if the owner approves it. Decide whether students without creator activation may publish preparation profiles and how handles are assigned. Do not grant anonymous table access or assume creator opt-in grants consent to all history.

## PDF workspace

Use private object storage behind a provider interface. §30 proposes Cloudflare R2 for delivery; confirm provider, limits and cost before provisioning. No storage account or dependencies are created in planning. An authenticated backend issues short-lived, owner-scoped upload and read authorizations for opaque keys. Validate size, type, PDF signature and processing status server-side, quarantine pending inspection, reject unsafe files, and prevent public bucket access. Authorize range requests and downloads; signed URLs remain usable until expiry, so choose short lifetimes and use an authenticated proxy if immediate revocation is required. Never include storage credentials in Vite configuration.

Lazy-load PDF.js in Study Workspace, render visible pages, save reading progress independently and support page navigation, zoom, search, highlights, annotations and bookmarks. Store annotation coordinates relative to the page, text anchors where available, and document version/checksum. Editing a PDF creates a new version or invalidates anchors explicitly. Keep annotations private. Define retention, quota, deletion, scanning and export policy before enabling uploads. Future paid resources require separate entitlement checks and are outside this stage.

## API and RPC contracts

Proposed names are illustrative. All mutation RPCs derive owner from the authenticated actor, validate inputs and reject inactive accounts. Return normalized DTOs, typed error codes and no private data in errors.

| Contract | Inputs and result |
|---|---|
| listPreparation(range, timezone) | Owner tasks, targets, timetable and progress for a bounded range |
| saveTask / saveTarget | Validated editable fields, optional ID/version and idempotency key; return updated record |
| getSyllabus / setTopicProgress | Exam and subject scope, topic and expected version; return tree and explicit progress |
| materializeTimetable | Template and date range; transactionally return unique dated tasks |
| transitionStudySession | Action, session ID, expected version, request ID and context; return authoritative state and intervals |
| recordManualStudy | Subject, local date, duration and optional links; return ledger entry |
| getPreparationDay / getPreparationAnalytics | Date/range and timezone; return source-derived owner-only summaries |
| setPreparationSharing | Mode, explicit selections and expected version; return current consent |
| getSharedPreparation | Handle and bounded date range; return only currently permitted fields or unavailable |
| authorizeDocumentUpload / authorizeDocumentRead | Owner-validated document metadata or ID; return expiring authorization |
| saveReadingProgress / saveAnnotation | Document ID, page/anchor and version; return private record |

Keep direct table grants minimal. Use transactional operations for coupled writes and unique constraints for retries. Apply RLS and negative HTTP tests even if the UI hides controls. Specify pagination, version conflict and network failure behavior in implementation review.

## Migration and rollout

1. Inventory actual schema and grants against committed 001/002, preserve a protected backup and verify migration history before any approved change. No database work is authorized now.
2. Add new migrations after 002, using additive nullable references and owner-only defaults. Keep current task/target IDs, notes, statuses, dates and flags. Validate legacy slug mappings and report unmapped records before enforcing FKs. Do not silently discard or reinterpret them.
3. Backfill only approved mappings in bounded idempotent batches with per-record provenance and reconciliation counts. Preserve existing sharing behavior until explicit consent mapping is reviewed; never broaden it. Keep old reads compatible during cutover.
4. Validate constraints and indexes, then switch writes to the shared engine. Compare counts, owner isolation and duration totals before retiring old write paths. Roll forward with corrective migrations; avoid destructive rollback or resetting the hosted project. Rehearse on a separately authorized isolated database.
5. Deploy client and schema in a reviewed order, refresh API schema cache as needed, and verify rollback/forward compatibility. No seed, migration, deployment or tracking repair is authorized by this plan.

## Testing and acceptance

Retain the 44 existing tests and all security assertions. Add unit tests for date boundaries, status transitions, idempotency, interval splitting, streak gaps and duplicate prevention. Test local adapter parity and error states. Run database RLS tests for anonymous, owner, other user, suspended and pending-deletion accounts; verify direct REST denial, restricted RPC fields and immediate revocation. Test concurrent session starts and retries using independent clients. Test browser navigation, refresh, cross-tab conflicts, keyboard controls, responsive layout and PDF access with another account. Test historical data migration and rollback on an isolated copy. Never treat mocked tests as hosted security acceptance. Automatic token refresh remains pending until independently observed.

## Performance and cost

Use indexed owner/date queries, cursor pagination, bounded calendar windows and server-side aggregates. Start with on-demand aggregation; add materialized summaries only after measuring workload and defining invalidation. Avoid per-day requests and per-second database writes. Store intervals at transitions. Lazy-render PDF pages and limit concurrent canvases. Monitor database size, request counts, storage, egress, scanning and rendering costs. Apply quotas and lifecycle controls after owner approval. Avoid public CDN caching of private content. No paid services are assumed.

## Finalized Phase 2A design

### Existing tables and columns

| Existing table | Reuse |
|---|---|
| `public.exams` | `id`, unique `slug`, `name`, `is_active` identify examinations |
| `public.subjects` | `id`, unique `slug`, `name`, `domain`, `is_active` identify subjects |
| `public.exam_subjects` | Composite key `(exam_id, subject_id)` defines permitted pairs |
| `public.profiles` | `id` references Auth identity; existing account status gates access |
| `public.creator_profiles` | `user_id`, `preparation_mode` retain existing creator identity and mode; no duplicate preparation records |
| `public.preparation_tasks` | `id`, `user_id`, `exam_slug`, `subject_slug`, `title`, `notes`, `planned_minutes`, `recorded_minutes`, `status`, `task_date`, `is_public`, timestamps |
| `public.preparation_targets` | `id`, `user_id`, `title`, `exam_slug`, nullable `subject_slug`, `target_date`, `target_type`, `status`, `created_at`; reuse milestone type |

Existing slugs and IDs remain valid. The catalog has no verified topic syllabus. The existing task visibility flag only serves the restricted Phase 1 projection. Phase 2A does not expand that projection or grant access to new records.

### Proposed relational model

These are proposed structures for a reviewed migration, not executable SQL. UUID primary keys and timestamps are assumed unless a composite key is specified.

| New table | Columns and relationships |
|---|---|
| `canonical_topics` | Stable `id`, `canonical_key`, title, optional parent topic, provenance kind, source reference, review status and reviewed timestamp. Curated topics are global; user-defined topics carry `owner_id` and are private. Use separate unique keys for global and owner-scoped topics. Development fixtures are explicitly labelled and never promoted as verified. |
| `syllabuses` | `id`, `exam_id`, `subject_id`, version, source reference, review status and active flag. Composite FK to `exam_subjects`. A version identifies a specific reviewed mapping. |
| `syllabus_items` | `id`, `syllabus_id`, `topic_id`, nullable parent item, required depth/description and sort order. The item represents an exam-specific requirement, not a duplicate canonical topic. |
| `topic_progress` | `user_id`, `topic_id`, state, version and updated timestamp. One foundational state per owner/topic, reused across exams. |
| `syllabus_item_progress` | `user_id`, `syllabus_item_id`, state, version and updated timestamp. Exam-specific depth is tracked independently of the shared foundation. |
| `personal_roadmaps` | `id`, `user_id`, title, optional exam, start date, deadline and status. Private owner planning only. |
| `roadmap_items` | `id`, `roadmap_id`, optional syllabus item or user-defined topic reference, ordered position and optional target link. Milestones reuse `preparation_targets` with type `milestone`. |
| `timetable_rules` | `id`, `user_id`, planned title, subject/topic and optional roadmap item. Stable identity for one recurring block. |
| `timetable_rule_revisions` | `id`, `rule_id`, effective local date, recurrence kind, validated interval/weekdays or custom dates, start/end bounds, local start time, planned minutes, timezone and version. Revisions are immutable once used. |
| `task_schedule_events` | `id`, `task_id`, owner, event type, old/new dates and rule revisions, reason, request ID and timestamp. Append-only history of materialization, rescheduling and cancellation. |

Add nullable `topic_id`, `syllabus_item_id`, `roadmap_item_id`, `target_id`, `timetable_rule_id`, `rule_revision_id` and `nominal_date` to `preparation_tasks` as applicable. Add nullable `roadmap_id` to `preparation_targets`. Track cancelled schedule occurrences separately from the existing task progress status. Legacy tasks may remain unlinked. A syllabus item determines its canonical topic and exam/subject scope, so derive or validate redundant references in the write operation.

### Constraints, indexes and authorization

- Enforce unique global canonical keys and unique owner/key pairs for private topics. Enforce unique syllabus version per exam/subject, at most one active syllabus per pair, and unique topic per syllabus. Syllabus parent and child must belong to the same syllabus. Reject cycles and non-curated topics in curated mappings. Validate source and review status before marking content verified.
- Use unique owner/topic and owner/syllabus-item progress keys. Check the five allowed states. The initial implementation increments progress versions; conflict rejection for concurrent progress edits remains future work. Global topic identity remains stable when labels change. Publish a new syllabus version for changed requirements; never silently transfer exam-depth progress.
- Enforce owner-consistent references among roadmaps, targets, rules and tasks through composite foreign keys where practical and transactional checks otherwise. Require positive planned minutes, valid date bounds and valid recurrence parameters. Unique `(timetable_rule_id, nominal_date)` prevents duplicate occurrences even after a move. Use idempotency keys for retryable writes.
- Index syllabus items by syllabus and parent/order, mappings by topic, progress by owner, tasks by owner/date and owner/subject/date, roadmaps and rules by owner, revisions by rule/effective date, and schedule events by task/time. Keep existing indexes. Use bounded queries and inspect query plans in an isolated environment.
- Enable RLS on every new table. Authenticated active accounts may read curated catalog data through the existing actor check. Private user-defined topics and all owner records are visible only to their owner. Anonymous access is denied. Catalog writes require a separately authorized trusted curation operation, never a client-supplied role.
- Prefer narrow RPCs for new writes, deriving owner from `crow_private.actor()` and validating all referenced records. Restrict direct grants to necessary reads; revoke new-column writes from client roles. Existing Phase 1 task writes remain compatible but cannot set new references or bypass checks. Where direct grants cannot enforce new invariants, use database constraints/triggers or migrate writes to validated RPCs before enabling the feature.
- Security-definer functions use fixed empty search paths, qualified objects, explicit actor checks and limited EXECUTE grants. No client can modify another owner’s rows, grant roles or write schedule audit events directly. Suspended and pending-deletion accounts fail the actor check. No new public preparation RPC is exposed in 2A.

| Policy surface | Proposed client access |
|---|---|
| Curated topics, syllabuses, items | Active authenticated read of reviewed content; no client writes |
| Private user topics | Owner read; validated create/update via RPC, with parent restricted to permitted scope |
| Topic and item progress | Owner read; RPC validates actor, scope and version on write |
| Roadmaps, items, rules and revisions | Owner read through direct ownership or checked parent; transactional RPC writes |
| Schedule events | Owner read; insert only through the scheduling operation |
| Existing tasks and targets | Preserve owner access; enforce new links and recurrence invariants in the database |

Use parent ownership checks for child tables without an owner column. Do not rely on a client-provided user ID. Revise direct grants before enabling new links so an old client cannot bypass validation. Test both RPCs and direct table requests as anonymous, owner, other owner and inactive accounts.

### Progress and coverage

The states are Not Started, In Progress, Studied, Practiced and Revised. Store explicit user changes, including corrections, independently from task status. A shared foundation may be shown next to every mapped requirement. Exam-specific coverage uses that exam’s item progress and required depth. Neither task completion nor time automatically advances a topic.

Proposed reporting counts eligible leaf requirements in the active syllabus version. Study coverage counts Studied, Practiced and Revised; practice coverage counts Practiced and Revised; revision coverage counts Revised. Divide each count by the number of eligible leaves. Show an empty state for zero leaves. This ordered interpretation is a reporting convention for review, not a weighted mastery score. Exclude unverified fixtures and user-defined topics from official coverage; report personal planning coverage separately.

### Recurrence and history

One-time, daily, weekly and custom schedules use local calendar dates in Asia/Kolkata initially. Weekly rules carry weekdays and an interval. Custom rules support explicit dates or validated interval/weekday combinations. The calendar previews saved rules before materialization. Use bounded expansion rather than generating unbounded future tasks.

Each generated task keeps its rule ID and original nominal date as its identity. Its current `task_date` can change without changing that identity. A move of unfinished work updates the existing task and appends an old/new date event in the same transaction. The original date retains a history marker, not a second counted task. Completed work cannot be moved by a series edit or regenerated. Cancellation preserves the occurrence and event history. Retrying expansion or a move returns the existing outcome.

Series edits create an effective-dated revision. Future unmaterialized dates use the new revision. Already materialized tasks remain unchanged and can be moved or cancelled individually when unfinished. When a rule removes a future occurrence, preserve it until the user explicitly cancels it. Individual moves and cancellations use expected versions and return a conflict for stale requests. Show planned minutes separately from recorded minutes.

### Routes and components for 2A

| Route | Proposed components |
|---|---|
| `/preparation` | Existing page with dated tasks, targets and links to personal plans |
| `/preparation/calendar` | `PreparationCalendarPage` with date grid and daily tasks; embedded syllabus/progress, timetable and personal roadmap tools |
| `/creator` | Existing workspace using the same owner-scoped queries and mutations |

Preparation date, recurrence and coverage utilities and fictional local operations live under `src/lib/preparation/`. Existing adapter exports wrap owner-scoped RPCs and invalidate the calendar after writes. The existing protected route layout provides access through My Preparation. No separate timetable, syllabus or roadmap destinations are introduced. The separate Study Workspace and timer remain later stages.

### Migration, rollback and acceptance

Propose a new migration after 002 with additive tables and nullable references. First inspect existing slug pairs and legacy public flags on an authorized isolated copy. Report unmatched values and leave those rows unlinked. Do not synthesize official topics from task titles or infer progress from completed tasks. Retain all existing notes, status, dates, minutes and IDs. Seed only reviewed catalog content with provenance; development fixtures stay clearly labelled.

Deploy schema and compatible reads before enabling new writes. Validate constraints and ownership in batches, compare counts and field values, and test the old client against the additive schema. Keep Phase 1 sharing unchanged and do not publish new fields. Roll back the client to compatible reads if needed, disable new writes, preserve all new records and use a reviewed forward correction. Do not drop populated tables, reset the database or rewrite 001/002. A destructive reversal requires a separately approved recovery plan.

Tests must cover shared topic identity across exams, independent depth states, each coverage count and empty denominators, user-topic isolation, verified versus fixture labels, owner-only RPCs and direct REST denial. Exercise all recurrence types, end bounds, duplicate retries, concurrent edits, rescheduling, cancellation and completed history. Verify legacy counts and minute totals, date rollover, target links, creator/student parity, private defaults and all 44 existing regressions. Test against an isolated database and browser workflows before requesting hosted migration approval.

## Stage sequence and acceptance criteria

The original sequence follows. The accelerated milestone authorizes local implementation of all stages. Migration 004 still requires separate approval for permanent hosted execution.

### 2A — Preparation and syllabus foundation

Dependencies: accepted catalog mapping and progress semantics. The local implementation adds `src/lib/preparation/`, `src/pages/preparation/PreparationCalendarPage.jsx`, the overview link and protected route, adapter operations and additive migration `003_preparation_foundation.sql`. Existing Creator Space continues using the same tasks. The calendar embeds syllabus, roadmap and recurrence controls. Acceptance requires historical preservation, compatible references, owner isolation and duplicate prevention. The migration requires isolated database verification before any hosted application. Timer, PDF and public expansion remain deferred.

### 2B — Circular floating timer

Depends on 2A subject/topic/task identities. Add proposed timer provider/widget and session service, mount in shell, add session/interval schema and transition RPCs. Users start, pause, resume and save from any authenticated route with compact, expanded and minimized layouts. Verify refresh, multi-tab conflicts, active duration, midnight and reconnect behavior. No automatic task completion.

### 2C — Calendar and preparation diary

Depends on 2A tasks and 2B ledger. Add proposed calendar/day pages and diary service, owner/date note storage and indexes. Calendar shows planned, partial, complete, pending and additional study with private notes. Verify exact date attribution, historical navigation, no duplicate totals and owner-only access.

### 2D — Analytics and streaks

Depends on stable ledger, diary dates and progress rules. Add proposed analytics page and aggregation RPCs; no summary tables initially. Show total and subject duration, syllabus progress, current/longest streak and preparation days with definitions. Verify against known fixtures, legacy values and timezone boundaries.

### 2E — Explorable preparation profiles

Depends on approved audience and sharing granularity. Extend existing creator profile and add consent UI and restricted RPCs/storage. Show only chosen dates, topics and aggregates; preserve teaching in Private Mode. Verify revocation on the next request, no private notes or documents, suspension and direct API denial. Anonymous access requires separate approval.

### 2F — PDF Study Workspace

Depends on storage provider, quota and dependency approval. Add reader and library components, private document metadata, progress, annotations, bookmarks and authorization endpoints. Integrate timer through optional document reference. Verify unauthorized reads fail, upload validation, page resume, annotation persistence, signed access expiry and no automatic study credit. No marketplace or paid entitlements.

### 2G — Integration and acceptance

Depends on all approved stages. Review shared query invalidation, accessibility, responsive behavior, security tests and migration reconciliation. Add end-to-end workflows and operational documentation. No new schema expected unless a reviewed defect requires a forward migration. Verify student and creator see the same owner records, all permissions hold, and Phase 1 regressions pass.

## Proposed file and migration map

Paths are proposals, not files created by this plan. Each database change would be a new reviewed migration after 002, with matching isolated SQL tests. Existing migration files remain immutable.

| Stage | Expected files | Database changes |
|---|---|---|
| 2A | `src/lib/preparation/`, `src/pages/preparation/PreparationCalendarPage.jsx`, `MyPreparationPage.jsx`, `src/lib/dataAdapter.js`, `src/App.jsx` | `003_preparation_foundation.sql` adds topic mappings, owner progress, roadmaps, rules and nullable task links |
| 2B | `src/context/StudyTimerContext.jsx`, `src/components/study/TimerWidget.jsx`, session service, `AppShell.jsx` | Session and interval tables, transition RPCs, ownership and overlap constraints |
| 2C | `src/pages/preparation/CalendarPage.jsx`, `DayDiaryPage.jsx`, diary service | Private owner/date diary entries and range queries |
| 2D | `src/pages/preparation/PreparationAnalyticsPage.jsx`, aggregation service | Read-only aggregate RPCs and supporting indexes as measured |
| 2E | Existing `CreatorPages.jsx`, proposed sharing controls and projection service | Consent settings and item selections, restricted projection RPCs, revocation checks |
| 2F | `src/pages/study/StudyWorkspacePage.jsx`, `PdfReaderPage.jsx`, library pages and document service | Private document metadata, progress, annotations, bookmarks and authorized storage operations |
| 2G | New preparation, timer, privacy and document integration tests under `src/test/`, `supabase/tests/` and updated docs | No planned schema change |

## Phase 2A implementation plan

1. Review the approved decisions and remaining technical choices below. Freeze the API and migration review before coding.
2. Add isolated schema tests and an additive migration proposal. Validate existing slugs and ownership; retain task IDs, notes, dates, statuses, recorded minutes and target IDs. Do not create timer history from planned duration.
3. Implement owner-scoped preparation services with equivalent fictional development operations. Validate exam/subject/topic relationships on the server. Use versioned writes and stable occurrence keys for idempotent timetable materialization.
4. Extend My Preparation with syllabus, dated task and timetable views. Reuse the same data in Creator Space. Keep manual minute logging and history available during transition.
5. Verify existing tests, new unit and RLS tests, cross-user denial, duplicate prevention, date rollover and legacy records. Review desktop and responsive behavior. Obtain separate approval before applying any hosted migration or moving to 2B.

## Decisions and remaining product questions

- Catalog curation authority, syllabus revision and source-review process, and maximum hierarchy depth remain to be finalized. No weighted progress or fabricated official content.
- Custom recurrence syntax, time-of-day conflicts and the exact UI for rescheduling a series need review. Preserve original occurrences and completed work.
- Timer stale/offline policy, manual corrections, multi-device takeover and maximum session duration.
- Streak qualification, rest days, historical timezone changes and legacy manual-minute inclusion.
- Whether non-creators or anonymous visitors may access shared profiles, precise per-field consent, indexing and cache expectations.
- PDF provider, upload limits, malware scanning, retention, signed URL expiry, deletion and annotation behavior after document replacement.
- Whether legacy public task flags require fresh consent before expanded history is available.

Current implementation uses Asia/Kolkata dates, a four-hour cap per uninterrupted timer interval, positive saved or legacy manual time for streaks, authenticated creator-profile viewers, explicit sharing selections and a private 20 MB PDF bucket. Public anonymous access, rest-day rules, document scanning and long-term retention remain product decisions. Do not treat development fixtures as validated official syllabuses. Phase 3 remains separately gated.
