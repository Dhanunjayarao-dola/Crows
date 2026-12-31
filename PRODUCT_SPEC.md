# CROW --- PRODUCT_SPEC.md --- V5.8 consolidated implementation specification

### Phase 8 — Community and discovery

Public Interaction Box supports exam, subject, topic and language discussions,
PYQs, strategies, answers, follow-ups, accepted answers, helpful votes and saves.
Authors may choose anonymous presentation while remaining accountable to
authorized moderators. Educational attachments require permission. Reporting,
copyright complaints, rate limits and moderation protect the community.
Private messaging and unrelated social networking are outside scope.

Job and Recruitment Hub covers railway, SSC, banking, UPSC, state PSC,
technical and other examinations. Listings distinguish submissions from
verified official notices. Record organization, notice number, publication
and application dates, vacancies, eligibility, fees, selection, pattern,
syllabus, official links, admit cards, exam dates, results, cutoffs, document
verification and last review. Students privately track status, save
opportunities and add deadlines to the preparation calendar. Show an empty
state when no verified notice exists. Never invent official information.

Global Search covers published briefings, rooms, hourly learning, mentorship,
academies, courses, resources, assessments, public roadmaps, creators,
discussions and recruitment. Support suggestions, recent searches, category,
exam, subject, topic, language, price, difficulty, availability and date filters.
Rank by educational relevance and freshness. Exclude private records,
unpublished content, suspended accounts and restricted academy material.

Notifications cover answers, accepted answers, replies, followed creators,
upcoming sessions, saved deadlines, verified updates and academy announcements,
with read states, preferences and deduplication. Administration uses separately
approved least-privilege scopes for moderation, recruitment, verification and
account restrictions. Public self-promotion is forbidden. Financial
administration remains separate. Production payments, withdrawals and
settlements remain disabled.

### Change history

- V5.8 — Phase 8 adds educational discussions, recruitment discovery, unified
  full-text search, scoped moderation and deduplicated notifications. Home
  remains a discovery surface. Private preparation, documents and academy
  materials remain excluded from public search. See [Phase 8 architecture](docs/PHASE_8_ARCHITECTURE.md).

- V5.7 — Phase 7 marketplace, configurable pricing and commission snapshots,
  session packages, server-authoritative orders, entitlements, refunds and
  financial reporting. Simulated and Razorpay test environments are distinct.
  Production payments, withdrawals and settlements remain disabled. See
  [Phase 7 architecture](docs/PHASE_7_ARCHITECTURE.md) and
  [financial rules](docs/FINANCIAL_BUSINESS_RULES.md).

- V5.6 — Phase 6 academy ecosystem. Extend existing institutes, memberships, shared classrooms and assessments with verified storefronts, structured courses, batches, enrolment and private teaching materials. Academy verification requires platform review. Paid enrolment remains test-pending until Phase 7 payment integration. See [Phase 6 architecture](docs/PHASE_6_ARCHITECTURE.md).

### Phase 6 academy boundaries

Academy owners and administrators manage their own institute. Faculty access is limited to assigned courses and batches and ends on revocation. Students access eligible enrolled courses and classrooms. Platform administrators review private verification documents and record decisions. Public storefronts expose only approved academy information and genuine reviews.

Courses contain modules and lessons, with multiple batches, schedules, materials, assessments and assignments. Reuse the Unified Live Classroom, Unified Assessment Engine, PDF workspace, preparation calendar and timer. Attendance and course completion do not automatically create personal study time. Private preparation notes and documents remain private. Recording stays disabled by default. Real payments and settlements remain Phase 7.

- Phase 5 implementation checkpoint — Hourly Learning, shared interactive classrooms and server-scored assessments. Paid bookings remain test-pending without payment authorization. See [Phase 5 architecture](docs/PHASE_5_ARCHITECTURE.md).

- V5.5 — Phase 4 Live Study Rooms implementation direction. Free one-way rooms support scheduled and live discovery, host-controlled chat, independent study timing and educational screen sharing. LiveKit is the preferred transport. Interactive classrooms and assessments remain Phase 5.
- V5.4 — Phase 3 implementation direction. Daily Briefings uses a single private video pipeline, portrait discovery and playback, subject revision collections, creator contribution metrics and moderated official notices. The Phase 4 and 5 boundaries below remain in force. See [Phase 3 architecture](docs/PHASE_3_ARCHITECTURE.md).

### Phase 3 and future delivery boundaries

Daily Briefings supports preparation updates, tricks, concepts, PYQs, announcements, current affairs, revision, strategies and creator updates in one 9:16 system up to 120 seconds. Official notices require a reviewed source link and publication date, with deadlines where relevant. Home uses portrait cards and the dedicated player supports vertical navigation, captions and controls. Exam, subject, topic, category and language guide discovery. Following, saving, sharing and subject revision collections remain available. Watching never counts as study time or a preparation streak.

CROW Impact separates educational contributions from personal preparation analytics. Count published briefings, distinct subject topics, deduplicated meaningful learners and savers, helpful feedback and followers. Exclude self-interactions where applicable. Public profiles show only permitted aggregate information. Teaching hours, learners taught, assessments and resource contributions remain future metrics.

Phase 4 retains free one-way landscape 16:9 Live Study Rooms, horizontal Home discovery, a dedicated landscape player, silent study, explanations and host-controlled chat. Modes include Silent Study, Concept Explanation, PYQ Discussion, Revision Session and Preparation Discussion. Creators can schedule or start rooms with exam, subject, topic, language, optional thumbnail and expected duration. Viewers remain subscribe-only. Chat defaults off for Silent Study and on for discussion modes, with slow mode, reporting and host moderation. Sharing supports screen or window or browser tab, camera only, screen only, camera overlay and side-by-side layouts, with microphone and optional system audio where supported. Recording is disabled by default. The existing independent study timer can link sessions to a room; viewing alone never counts as study time. See [Phase 4 architecture](docs/PHASE_4_ARCHITECTURE.md) for security and deployment requirements.

Phase 5 proposes a unified LiveKit/WebRTC interactive classroom for individual mentors and authorized academy faculty. It includes permitted camera and microphone, screen sharing, whiteboard, PDF/PPT presentation, raise hand, chat, participant management, attendance and live quizzes. Free Study Rooms remain separate.

Phase 5 also defines a unified assessment engine for mentor exams, quizzes, chapter and sectional tests, full-length mocks, lawful PYQ practice and scheduled community examinations. It supports configurable duration and marking, negative marking, navigation, review flags, server-authoritative submission, explanations, results, accuracy, time analysis and appropriate rankings. Protect answers before submission. Reuse the engine for academy examinations in Phase 6 and integrate preparation, revision and creator contributions later.

- V5.0 — Consolidated 38-section baseline.
- V5.1 — 15 December 2026. Phase 1A revises §§7–10 and 35. Home leads with Daily Briefings. My Preparation owns personal study management. Creator Space retains preparation first and same-account activation. All later phase requirements remain in force.
- V5.2 — Approved Daily Briefings direction. Clarifies §§8–9 and 35 with shared desktop and mobile viewing, educational recommendations, revision collections and study-duration boundaries. Video implementation remains scheduled for Phase 3.
- V5.3 — Approved Phase 2 planning direction. Clarifies shared preparation records, separate Study Workspace, circular timer, diary, analytics, opt-in explorable profiles and private PDF workspace. See [Phase 2 architecture](docs/PHASE_2_ARCHITECTURE.md). Architecture only; implementation requires stage approval. V5.2 Daily Briefings remain scheduled for Phase 3.
- V5.3 architecture finalization — Canonical topics, exam-specific syllabus mappings, explicit progress states, historical recurrence, personal roadmaps and private-by-default preparation are specified below. Implementation remains approval-gated.
- V5.3 Home discovery clarification — Preserve the Home discovery sections and distinct Phase 3 portrait briefing and Phase 4 landscape live-room formats. Phase 2 preparation work must not replace these sections.

### Phase 2 planning scope

My Preparation manages plans, timetables, targets and diary history. Study Workspace supports active study and private PDF reading. Creator Space uses the same preparation records with explicit sharing controls. The circular timer persists across navigation and refresh, records active intervals and excludes pauses and video scrolling. Calendar history distinguishes planned, partial, completed, pending and additional study. Analytics derive duration, syllabus progress, streaks and preparation days from the shared records.

The Preparation Calendar is the central date-based planning and history interface. My Preparation is its overview and planning entry point. Timetables, scheduled and completed tasks, topic coverage, actual sessions, durations and private daily notes converge on the same calendar and underlying records. Phases 2A–2C are engineering stages of this experience. The future public profile projects this same history only with explicit sharing permission. Study Workspace remains separate.

Explorable preparation profiles expose only explicitly shared fields and dates, topics and aggregates approved for sharing. Private notes and documents never appear automatically. Revocation must take effect on subsequent requests. The PDF workspace includes private documents, reading progress, highlights, annotations, bookmarks and timer integration. Detailed contracts, stage boundaries and unresolved decisions are in the architecture proposal. No Phase 2 application or database changes are authorized by this planning update.

Canonical topics are reusable across exams through exam-specific syllabus mappings that retain required depth. Shared foundational progress remains distinct from exam-specific requirements. Identify validated syllabus content, development fixtures and user-defined topics clearly. Do not present invented official syllabuses.

Topic states are Not Started, In Progress, Studied, Practiced and Revised. Report syllabus, practice and revision coverage separately without weighted mastery scores. Task completion does not automatically update topic progress. Timetables support one-time, daily, weekly and custom recurrence. Preserve historical occurrences and rescheduling history without duplicating completed work.

Phase 2A includes personal roadmaps, syllabus organization, targets, deadlines and milestones. Public roadmap publishing, following and copying are deferred. My Preparation and Creator Space share authoritative records with future timer, calendar, analytics and profile views. Preparation is private by default. New public projections and explicit sharing controls belong to Phase 2E.

### Phase 1B decisions pending

Resolve anonymous access to creator and academy profiles, account deletion confirmation, retention, suspension and final purge, and trusted backend authorization for verification, membership and public data fields. Review RLS before enabling public preparation sharing. Phase 1A interface restrictions do not secure the database.

## 1. Project objective

Build a functional desktop-first collective learning and preparation ecosystem for Indian competitive examination aspirants, independent educators, experienced aspirants and coaching institutes. Learn. Teach. Discuss. Grow. Prioritize preparation, knowledge exchange and collective success, not social popularity. Initially support RRB JE, RRB NTPC, SSC JE, SSC CGL, GATE, banking, UPSC and state examinations; extensible exam/subject taxonomy. Not an Instagram clone, conventional LMS or generic coaching website.

## 2. Development instructions

Inspect existing repository https://github.com/Dhanunjayarao-dola/Crows and preserve existing files and history. Plan architecture, schema, permissions and reusable design before implementation. Implement and test module by module. Every implemented control must work; clearly identify unavailable integrations and test adapters. Do not fabricate success. Phase 1 is accepted. Phase 2 architecture planning is approved and coding requires separate stage approval. Do not push without approval.

## 3. Original branding and animated logo (final override)

Use the existing approved mascot at `public/branding/logoCROW.jpeg` exactly as provided. This supersedes earlier geometric logo redesign instructions. Calm, clever, composed anime-inspired crow; standalone mascot primary, CROW wordmark optional. Preserve colors and expression. JPEG is opaque; do not claim transparency or rename JPEG to PNG. If an approved transparent PNG is supplied later, replace through a centralized asset reference. Use subtle CSS entrance/floating motion, approximately two seconds, static reduced-motion fallback; no full replay on navigation. Create favicon and appropriately sized icon variants without redesigning mascot. No copied franchise assets; commercial IP clearance remains unresolved.

## 4. UI/UX design system

Desktop-first 1440×900 and 1920×1080; responsive tablet/mobile secondary. Calm premium preparation workspace. Dark palette background #0D1018, secondary #141824, surface #1B2030, accent #8B5CF6, lavender #B8A5F5, text #F1F2F6, muted #9DA5B5, border #292E3D, success #35B88A, warning #E5B45C, error #E66B75. Accessible light theme. Inter or Manrope, Lucide icons, reusable typography, spacing, forms, modals and navigation. Avoid excessive neon, gradients, rounded cards, oversized stats, generic education icons, Instagram layout. Keyboard access, focus indicators, contrast and reduced motion.

## 5. Roles and accounts

Student, individual creator, coaching institute, institute administrator, institute faculty, platform administrator. Student may also become creator within same account. Institutes support multiple faculty/admins and least-privilege assignments. Enforce backend authorization and database policies, not frontend checks alone.

## 6. Authentication and onboarding

Supabase Auth: email registration, verification, login, password reset, sessions, logout, Google when configured, profile/account settings and deletion workflow. Student: name, avatar, target exams, subjects, languages, preparation stage, optional exam date, privacy. Creator: bio, education, expertise, exam experience, languages, interests, public/private preparation, optional verification. Institute: name, official contact, description, exams, faculty, verification documents, authorized admin. Separate financial onboarding.

## 7. Global navigation

Persistent collapsible desktop sidebar: Home, Daily Briefings, Study Rooms, Hourly Learning, CROW Academies, Public Interaction Box, Roadmaps, Resources, Job Information, My Preparation, My Library, Creator Space (show same-account activation to non-creators). Top bar: mascot, global search, notifications, create menu, theme and account. Avoid duplicated navigation.

## 8. Student home and discovery

Home leads with a shared discovery feed of Daily Briefings up to two minutes long from creators across the community, including creators the learner does not follow. Support exam, subject, topic and language discovery. Show creator identity, educational context, exam relevance, publication date and duration. Prioritize exam, subject and educational relevance while allowing cross-exam exploration. No engagement-first ranking. Secondary discovery includes active Study Rooms, upcoming Hourly Learning, academies, public questions, roadmaps, resources and recruitment updates.

My Preparation owns today's tasks, continuing study, targets, study duration, records and personal management. Exclude personal productivity panels from Home. Use Indian calendar dates for development while retaining support for future timezone selection.

Home is an educational discovery experience. Its primary discovery sections include Daily Briefings, Live Study Rooms, Hourly Learning, CROW Academies, study resources, roadmaps and community discussions. Preserve these sections through Phase 2, with clearly labelled previews or availability states for future functionality. Keep the original CROW logo, charcoal, midnight navy, purple and lavender identity, desktop-first layout and responsive mobile experience.

## 9. Daily Briefings

Phase 1A provides a clearly labelled fictional development preview on Home. Watch, follow, save and share must indicate unavailability until implemented. Actual uploads, storage, playback and publishing remain Phase 3.

Daily creator videos up to two minutes: topics completed, subjects, PYQs, progress, tomorrow's plan, discoveries, short explanations, strategies and mistakes. Publishing inputs: video, title, description, exam, subject, topic, preparation date, optional linked calendar entry, captions/transcript, visibility, thumbnail. Upload progress, processing, preview, publish. Desktop discovery player with creator, context, tags, related briefings, date, save/follow/share/report/profile. Searchable and date-linked; circulate relevant briefings across learner discovery without vanity metrics.

Daily Briefings supports educational short-form videos up to two minutes, including preparation updates, quick tricks, concept explanations, previous-year question (PYQ) solutions, revision tips and current affairs. Desktop retains a discovery grid and a dedicated video viewing experience. Mobile supports a full-screen vertical swipe feed using 9:16 videos. Both experiences share the same content, creator accounts and backend infrastructure. Recommendations prioritize exam, subject and educational relevance. Users can save briefings into subject-wise revision collections. Video scrolling time does not count toward actual study duration. Daily Briefings is the single module for these experiences. Do not introduce a separate Shorts module. Implementation remains scheduled for Phase 3.

Use vertical 9:16 portrait video and horizontally scrollable portrait cards on Home. The dedicated desktop portrait player supports vertical navigation between briefings. Mobile uses full-screen vertical swipe navigation. Support following, saving, sharing and creator profile discovery in the shared briefing system. Do not create a separate Shorts or Reels content system.

## 10. Creator Space

Only activated creators access the workspace and analytics. Lead with the creator’s own planned study and preparation, followed by knowledge sharing.

Preparation-first dashboard: identity, current preparation mode, today's subjects/topics/tasks, completed/pending, recorded duration, notes, timetable, independent timer, calendar preview/history/targets. Create & Share: briefing, Study Room, Hourly Learning, resource, roadmap/timetable, group discussion. My Content: briefings, streams, teaching sessions, resources, roadmaps, drafts. Upcoming teaching, discussions, milestones and exams. Public mode selectively shares preparation; private mode teaches without exposing personal progress. Separate analytics for followers, content performance, bookings, earnings, attendance, sales and settlements; never dominate dashboard.

## 11. Creator profiles

Identity, bio, exam experience, expertise, languages, verification, shared calendar, briefings, Study Rooms, Hourly Learning, roadmaps, resources and public Q&A. Follow, save, report. Respect privacy; no popularity-first rankings.

## 12. Study Rooms

Free Live Study Rooms are scheduled for Phase 4. Use landscape 16:9 video, horizontally scrollable landscape cards on Home and a dedicated landscape live-stream player. Cards identify the creator, topic, examination and live status. Support free one-way broadcasts, silent study, educational explanations and host-controlled chat. Interactive paid classrooms remain separate from free Study Rooms.

Free one-way creator broadcasts for silent study, preparation, PYQs, explanation, revision and discussion. Viewers cannot broadcast camera/mic. Host start/end, camera/mic, screen share, title/topic, chat toggle, slow mode, moderation, removal and optional selected educational recording. Silent study chat off by default; full-day recording off by default. Viewer sees stream, host, topic, duration, shared timetable, independent timer, chat if enabled and resources. Viewer timer independent of stream. LiveKit, suitable one-way delivery, reconnection and clear states.

## 13. Hourly Learning

Independent one-to-one or small-group sessions, free/paid, host-defined capacity. Inputs: title, exam, subject, topic, objectives, difficulty, language, description, prerequisites, format, capacity, date/time, duration, price per student, materials, recording availability, cancellation policy. Example: Network Theory Two-Port Networks, RRB JE/SSC JE Electrical, 60 min, 3 students, illustrative ₹30/student, Z/Y/ABCD and PYQs. Filter by exam, subject, topic, teacher, language, difficulty, date, price, availability, format. Cards emphasize objectives. Booking: select, review, transactional temporary capacity reservation, payment, backend verification, confirmation, notification, timed access, attendance, feedback, earnings eligibility. Handle expiry, late/failed payment, cancellation and simultaneous bookings safely.

## 14. CROW Academies

Dedicated institute discovery, not renamed Tuition/Tutorials. Verified institutes, exams, faculty, courses, subjects, languages, duration, price, live/recorded availability, objectives, previews and feedback. Public institute profile with policies. Course inputs: title, exam, description, syllabus, subjects, modules, lessons, faculty, language, dates, duration, live schedule, recordings, materials, assessments, price, capacity, previews, enrolment rules. Free and paid courses.

## 15. Academy Dashboard

Institute profile and verification; course create/edit/publish, modules, lessons, schedules, faculty assignment, materials, price, enrolment. Faculty invites, qualifications, subjects, courses, batches, permissions and schedules; faculty access only assigned students/courses. Student enrolments, batches, attendance, access, assessment results and progress. MCQs, timed exams, quizzes, practice tests, assignments, explanations and history. Separate analytics for enrolment, participation, attendance, completion, finances and settlements. Faculty use the SAME Unified Live Classroom, never a duplicate live system.

## 16. Unified Live Classroom

One UI, API, session model, recording infrastructure and permission system for individual creators, Hourly Learning, academy faculty and discussion hosts; ownership/host/enrolment differ. Desktop central teaching workspace, teacher camera, participants, collapsible chat, toolbar, session info, recording indicator and timer. Teacher camera/mic; student mic permission, optional camera, devices, raise hand, mute, reconnect. Browser tab/window/screen share. Synchronized whiteboard: freehand, shapes, lines/arrows, equations, text, pages, eraser, undo/redo, save/export, optional student annotation. PDF and secure PPT/PPTX rendering/conversion, navigation, zoom, highlight and annotation. Chat, Q&A, polls, quizzes, announcements, breakout rooms. Host controls admission, removal, mic/camera, sharing, annotation, chat, downloads, recording and breakout assignments. Recording consent/indicator, restricted access, retention; attendance entry/exit, duration and export. Backend-generated LiveKit tokens; no exposed secrets.

## 17. Public Interaction Box

Searchable public educational Q&A, not DMs or generic comments. Question title, details, exam, subject, topic, attachments, optional public anonymity, answers, follow-ups, accepted answer, save, search, notifications, report. Creator moderation, abuse protection; authorized moderators can identify anonymous posters.

## 18. Roadmaps and timetables

Free 30-day, 90-day, six-month, subject, revision, PYQ and exam plans. Builder: title, exam, duration, description, prerequisites, subjects, weekly objectives, daily tasks, estimated duration, milestones, revision cycles, resources. Follow, copy, customize, reschedule, complete, track, add tasks. Copies independent unless student explicitly applies updates.

## 19. Preparation Calendar

Monthly/weekly/daily, date navigation, today and history. Each date aggregates planned subjects/topics, completed/partial/pending/additional topics, actual duration, timer sessions, documents, notes, linked briefing, tasks, PYQ targets/progress. Illustrative Nov 25: Network Theory Z/Y completed, ABCD partial, 40 PYQs, 5h35m, 4/5 tasks, briefing. Targets: subject/syllabus completion, revision, PYQs, exam dates, custom milestones; title, description, exam, subject, date, linked tasks, progress/status. Private, public or selectively shared entries. Private notes/documents never public or indexed.

## 20. Floating Study Timer

Persistent throughout navigation and PDF reader. Start/pause/resume/stop-save/reset confirmation, subject/topic/document/note, minimize/expand, drag/resize, remember position/size. Timestamp-based source of truth, not JS interval. Store start, pause/resume events, stop, status and metadata; exclude paused time. Recover after refresh/closure/reconnection, prevent duplicate active/overlapping sessions, save backend, split across correct calendar dates including midnight. Timer never automatically completes tasks. Compare planned vs actual separately.

## 21. CROW Study Workspace and PDF Reader

Functional PDF.js reader: pages/input, zoom, fullscreen, thumbnails, text search/selection, last page/resume, authorized download, lazy rendering. Highlight, underline, page notes, bookmarks, important sections, annotation search/edit/delete; separate from original, private by default. Personal library uploads, folders, exam/subject/topic, purchases, recent docs, synced progress. Workflow: open PDF, choose subject/topic, timer, read/annotate, pause/resume, stop/save, calendar records document, topic, duration/date/note/progress. Opening PDF is not study. Authenticated signed URLs, protected personal/paid docs.

## 22. Resources Marketplace

Original notes, formula sheets, PYQ explanations, revision/practice documents, summaries, plans. Publishing: title, description, exam, subject, topic, language, file, preview, free/paid, price, download permission, copyright declaration. ₹10--49 illustrative only. Discover, preview, buy, in-app read, authorized download, history, feedback, copyright report, refund requests. Protect paid access; no unauthorized copyrighted textbooks/coaching materials.

## 23. Job Information Hub

Recruitment notices, eligibility, age, qualifications, vacancies, zone/category, deadlines, application links, post preferences, pattern, syllabus, admit cards, results, cutoffs, DV. Organization, notification number, official URL, publication and verification dates, application status. Distinguish official from commentary; no fictional vacancies. Saved jobs, reminders and calendar integration.

## 24. Study tracking and consistency

Recorded duration, tasks, current/longest streak, preparation days, weekly/monthly and subject progress, milestones, planned vs actual. Rest days/configurable schedules. App opens and short video views do not count. Distinguish timer, self-report, tasks, reading and classroom participation. Streaks not proof of learning or addictive mechanics.

## 25. Weekly group discussions

Free/paid scheduled educational discussions: strategy, current affairs, PYQs, application guidance, revision, problem solving. Title, description, exam, topic, date/time, duration, capacity, price, objectives. Reuse booking and Unified Live Classroom.

## 26. Global CROW Search Engine

Search all briefings, recorded videos, live Study Rooms, upcoming classes, Hourly Learning, academy courses, PDFs/resources, creators, academies, public Q&A, roadmaps and jobs. Persistent search, autocomplete, suggestions, recent searches, subjects, category tabs, filters, sorting, pagination, loading/empty states. Filters exam, subject, topic, type, creator, academy, language, difficulty, free/paid, live/recorded, date, availability. Rank relevance, educational usefulness, verified metadata, freshness, availability; not followers/views/payment. PostgreSQL full-text search/indexes, optional trigram, extensible Meilisearch/OpenSearch, authorized transcripts. Private records never public-indexed; paid listings discoverable but content protected; direct result links.

## 27. Payment architecture

Direct INR per transaction; no compulsory coins/wallet or static personal QR/screenshots. Razorpay candidate, UPI/cards/net banking/transaction-specific QR where supported. Hourly Learning, academy enrolments, resources, discussions. Backend validates price, creates unique order linked to purchase/reservation, checkout, verifies signatures/webhooks/order/amount/currency, idempotent update, confirms access, records transaction, notifies, approved provider transfers. Evaluate Razorpay Route linked accounts, provider verification, configurable commission, gateway fees, taxes, adjustments, earnings, transfers and settlements. No unapproved escrow. Provider approval/legal requirements before production. Student/host/institute cancellations, incomplete sessions, resource requests, disputes, full/partial refunds, reversals. Separate order/payment/refund/transfer/settlement states including pending, authorized, captured, failed, cancelled, refund pending/refunded, settlement pending/settled, transfer failed. Test mode initially.

## 28. Notifications

In-app centre, preferences, configured email provider. Booked classes, streams, followed creator briefings, answers, academy announcements, targets, exam deadlines, payment/refund/cancellation and faculty invitations. No engagement spam.

## 29. Platform administration

Secure separate admin: users, creator/institute/faculty verification, taxonomy, content moderation, copyright/Q&A/stream/classroom reports, payments, refunds/disputes, commissions, recruitment, feature flags, audit logs, health. Least privilege, stronger authentication for sensitive actions, record financial/moderation changes.

## 30. Technical architecture

React, Vite, JavaScript (JSDoc where useful), Tailwind CSS, React Router, TanStack Query, Lucide React, PDF.js, LiveKit React SDK, CSS/Motion. Supabase PostgreSQL, Auth, Realtime, Edge Functions, RLS, migrations, server validation. LiveKit Cloud WebRTC; HLS where justified for one-way broadcast; server tokens. Cloudflare R2/CDN, signed uploads/access, metadata/validation, separate background transcoding/thumbnails/captions/document conversion. Razorpay test mode and approved settlement. Vercel frontend, Supabase backend, Cloudflare delivery, LiveKit realtime. Environment-specific configuration. Do not introduce Next.js, Prisma or SQLite without explicit approval.

## 31. Database architecture

Normalized logical entities (reuse rather than duplicate): - Identity: profiles, roles, user_roles, creator_profiles, institutes, institute_members, faculty_profiles, verification_requests. - Taxonomy: exams, subjects, topics, exam_subjects, languages. - Content: briefings, videos, video_assets, follows, saved_items, public_questions, public_answers, reports. - Live: study_rooms, live_sessions, live_participants, session_permissions, classroom_events, recordings, attendance_records, whiteboard_documents. - Teaching: hourly_sessions, group_discussions, bookings, capacity_reservations, session_feedback. - Academies: courses, course_modules, course_lessons, course_faculty, batches, enrolments, assessments, assessment_questions, assessment_attempts, assessment_results. - Preparation: roadmaps, roadmap_tasks, timetables, timetable_tasks, preparation_targets, preparation_milestones, calendar_entries, study_timer_sessions, study_timer_events. - Documents: user_documents, document_folders, document_reading_progress, document_annotations, document_bookmarks, document_notes, document_access_permissions, resources, resource_purchases. - Jobs: recruitment_notifications, recruitment_updates, saved_jobs. - Finance: payment_orders, payments, payment_webhook_events, payment_refunds, payment_transfers, provider_payment_accounts, provider_settlements, platform_commissions, financial_ledger_entries, transaction_disputes. - System: notifications, notification_preferences, audit_logs, feature_flags. Use PK/FK, unique/check constraints, indexes, ownership RLS, transactions, timestamps, audit records. Consistent timestamps displayed in selected timezone. Money in integer minor units.

## 32. Security and privacy

RLS, backend authorization, validation, rate limits, sessions, file type/size validation, malware scanning strategy, signed access, secure live tokens, webhook verification/idempotency, reporting, blocking, moderation, consent, privacy, audits, export/deletion. Never expose service-role keys, gateway/live/storage secrets, private docs/notes or restricted recordings. Never store card details. Browser cannot guarantee prevention of screenshots/recording.

## 33. Performance and scalability

Route splitting, lazy loading, efficient queries, indexes, pagination, optimized images, adaptive video, lazy PDFs, reconnection, background processing, error monitoring, structured logs, backups/recovery. Avoid loading all dashboard modules simultaneously. Configurable upload/recording/stream limits. Document infrastructure costs before unrestricted streaming.

## 34. Application states

Loading, empty, success, validation/network errors, permission denied, offline/disconnected where applicable, retry, destructive confirmation. Clear messages, no fictional success.

## 35. Development phases

1.  Foundation: repository inspection, structure, approved logo/animation, design system, authentication, roles, navigation, student home, Creator Space, academy account foundation. Phase 1A covers discovery previews and interface alignment only. Stop for visual approval before Phase 1B backend and security work.
2.  Preparation: calendar, roadmaps, timetables, targets, timer, library, PDF workspace. Plan in stages 2A–2G as described in [Phase 2 architecture](docs/PHASE_2_ARCHITECTURE.md), with separate implementation approval.
3.  Community: Daily Briefings desktop discovery and viewing, mobile vertical swipe feed, subject-wise revision collections, profiles, follows, Q&A, resource discovery, jobs, search foundation. Video scrolling does not contribute to study duration. No separate Shorts module.
4.  Live: Study Rooms, unified classroom, AV, screen sharing, whiteboard, presentations, permissions, attendance, recording.
5.  Teaching: Hourly Learning, scheduling, capacity, academy courses/faculty/enrolments, assessments, discussions.
6.  Monetization: Razorpay test, paid bookings/courses/resources, refunds, onboarding, settlements.
7.  Production: moderation, verification, financial admin, security, performance, accessibility, E2E tests, deployment docs. Complete and test each phase. Phase 2 planning is approved. Stop for explicit stage approval before implementation. Future module navigation may be clearly labeled unavailable, not falsely functional.

## 36. Testing requirements

Unit, integration and E2E: auth, roles, private calendar, profiles, uploads, search, timer pause/resume/refresh/duplicates/date assignment, PDF progress/annotations/privacy, live authorization/permissions, faculty assignment, attendance, concurrent booking capacity, payment verification/duplicate webhooks/invalid signature/wrong amount/failure/expiry, refunds/partial refunds, settlement failure, unauthorized paid access, desktop/mobile. Rendering alone is not completion.

## 37. Deliverables

Source, README, .env.example (no secrets), migrations, seed data, architecture/feature/API/testing/deployment/security/integration docs. Clearly fictional development seeds only; no fictional production creators/institutes/jobs. DEVELOPMENT_STATUS.md: complete/in-progress/remaining, dependencies, credentials, limitations, tests and next task. Preserve this specification. Report actual test results and blockers.

## 38. Final implementation rules

Preparation-first, desktop-first, no vanity dashboard or Instagram clone. Study Rooms distinct from interactive classrooms; one shared classroom for creator/faculty. Calendar integrates genuine preparation, timer persists, PDF is real workspace, Q&A public/searchable, global search comprehensive, payments server-verified, no compulsory coins, protect private/financial data, no copied branding, no silent removal of requirements or fake functionality. Modular implementation, not monolithic. Follow separately approved implementation stages. External credentials and production approvals are not assumed. Do not commit secrets or push without approval.
