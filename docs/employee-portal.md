# Employee Portal & LMS

The app now serves two portals from one codebase:

| | Employee Portal (`/employee`) | Client Portal (`/dashboard` …) |
|---|---|---|
| Who | G247 staff: `employee`, `pm`, `superadmin` | Clients: `client_admin`, `client_user`, plus staff |
| What | Onboarding, training courses, completion tracking | Projects, approvals, quotes, requests |

`/` is a landing page where users pick a portal. They then **sign in or sign up with Google** (`/login?portal=employee|client`). Email and password still work as a secondary option for accounts that admins created with a password.

## Access model

Signing in with Google creates an account, but **an account on its own grants no access**:

* **Employees** get access in one of three ways:
  1. **Invite:** a superadmin adds the person's Google email under *People & Progress → Invite employee*. Their first sign-in to the Employee Portal grants access automatically.
  2. **Access request:** someone who signs up through the Employee Portal without an invite gets a pending request. A superadmin approves or declines it on *People & Progress*.
  3. **Users page:** a superadmin sets the role to *Employee* (or PM/Super Admin) there.

  In every case, the required onboarding courses are assigned automatically.
* **Clients** who sign up on their own see "No company assigned" until an admin links them to a company on the Users page, as before. Existing users (for example, admin-created clients) can switch to Google sign-in: Supabase links the Google identity to the existing account when the verified email matches.
* Users with the `employee` role can't open the Client Portal. Staff (`pm`, `superadmin`) can use both portals via the "switch portal" link in the sidebar.

## LMS

Employee menu:
* **Dashboard** (`/employee`): **Announcements** come first: every active company announcement, with important ones on top. The section is collapsed to one line each by default, and isn't shown when no announcement is active. Next come compact training summary cards (onboarding progress, assigned, completed, in progress, not started, overdue, estimated time remaining) and the next few trainings.
  Users with the `employee` role also see **Leave credits** above the training summary: this year's available / total days per leave type (the same figures as *My Leave*), how many requests are awaiting approval, and their next approved leave.
* **Onboarding → My Trainings** (`/employee/trainings`): full lists, on the To do / Completed / Optional courses tabs.
* **Time off → My Leave** (`/employee/leave`): employees without HR access file leave and see their credits.
* **Performance → My Reviews** (`/employee/performance`): employees without HR access read the performance reviews HR has shared with them, and acknowledge them.
* **Support → Report a Concern** (`/employee/concerns`): employees without HR access report a work-related concern to HR and follow its progress.
* **Planning → My Initiatives** (`/employee/initiatives`) and **Review Initiatives** (`/employee/initiative-reviews`): for everyone. Weekly initiatives (this week's, next week's targets) with a reported status, shared with the subscribers each person chooses (see below).
* **Community → Discussion Board** (`/employee/discussions`): for everyone (see below).
* **HR Management** (HR users and superadmins):
  * **Employee Records** (`/employee/hr/employees`)
  * **Leave Management** (`/employee/leave`, with HR tabs; HR files their own leave on its *My leave* tab)
  * **Announcements** (`/employee/hr/announcements`): post company-wide announcements (see below)
  * **Performance Reviews** (`/employee/hr/performance`): record performance evaluations (see below). HR reads their own reviews on its *My reviews* tab.
  * **Employee Concerns** (`/employee/concerns`): the inbox for reported concerns, with a badge showing how many are new. HR reports their own concerns on its *My reports* tab.
  * **Company Settings** (`/employee/hr/settings`): company-wide settings, one section per tab. The first section is *Public holidays* (see below).
* **Training Management** (HR users and superadmins):
  * **Manage Trainings** (`/employee/admin/courses`): create and edit trainings
  * **Training Progress** (`/employee/admin/people`): completion tracking, invites, access requests
  * **Quiz Reviews** (`/employee/admin/reviews`): grade essay answers, with a badge showing how many are waiting

* **Course:** title, category, length, *required for onboarding*, *due within N days*, quiz pass mark, optional signed acknowledgement (policies), and a draft/published state.
* **Who authors:** HR users and superadmins (migration 020 moved LMS administration from superadmin-only to `is_hr()`).
* **Lessons:** reading (Markdown subset), **video**, or a resource link.
  * For video, paste the **YouTube embed code** (YouTube → *Share → Embed*) or any YouTube link: watch, youtu.be, shorts, live, embed or nocookie URLs, including start times.
  * The editor validates the link, shows the detected video ID and start time, and previews the video.
  * Only the validated video ID is kept: the lesson stores a canonical `https://www.youtube.com/watch?v=ID&t=Ns` URL, never the pasted HTML.
  * The player renders a privacy-enhanced `youtube-nocookie.com` embed with `referrerpolicy="strict-origin-when-cross-origin"`, which YouTube now requires.
  * Vimeo and `.mp4` links still work.
  * A database constraint requires every lesson URL to be `http(s)`.
* **Quiz questions** (ordered, and each counts equally):
  * **Multiple choice:** graded on the server. The correct answers live in `quiz_answer_keys`, which only HR can read, so answers never reach employees' browsers.
  * **Essay:** a free-text answer with an optional minimum word count (enforced in the UI and the API). HR can add **reviewer guidance** (`quiz_answer_keys.rubric`, HR-only).
* **Essay reviews:**
  * A submission that contains essays is saved as *awaiting review*. The employee sees their multiple-choice results straight away.
  * In **Quiz Reviews**, HR reads each answer next to the guidance and marks it **Accepted** or **Needs revision**; feedback is required for a revision.
  * HR can add overall feedback and sees the projected final score and pass/fail before submitting.
  * Score = (correct multiple-choice + accepted essays) / total questions. The training completes once the quiz is passed.
  * Employees see per-essay and overall feedback and can retake after a failed attempt.
  * Only one attempt can await review at a time, and an essay quiz can't be retaken once it's passed.
  * **Reviewers can't grade their own attempt** (UI + API).
* Multiple-choice-only quizzes are graded instantly and can be retaken for practice.
* **Completion:** a course is complete when every lesson is done, the quiz is passed (if the course has one), and the acknowledgement is signed (if required). Completion is permanent: editing a course later doesn't undo existing completions. Admins can **reset** progress, for example for an annual refresher.
* **Tracking (superadmin):**
  * *People & Progress:* stats, the list and matrix views, overdue filters, and CSV export.
  * Per-person page: due dates, reset, remove, and assign.
  * Per-course completion report in the course editor.
* **Due dates:** the later of the employee's start date or the assignment date, plus the course's `due_days`. A training that isn't complete by its due date shows as *Overdue*.

Employees can read their own progress but **can't write it**. Progress changes only go through `/api/lms/*` routes, which check enrollment and ordering (lessons → quiz → acknowledgement) and then write with the service role.

## Employee Records (migration 019)

Used by HR (superadmins, plus anyone given **HR access**):

* **List:** all staff, with search and filters (department, country, role, HR access, active/deactivated) and CSV export. A notice lists active employees who have no country set. It also shows stats (active employees, new starters, on leave today, deactivated) and pending **Employee Portal access requests**, which HR can approve or decline.
* **Add employee:** name, Google email, job title, department, employment type, manager, start date, role, HR access, phone, **country** (pre-filled with the country most staff are in), location, and an optional temporary password. The sign-in account is created immediately. The person can sign in with Google using that email, and the Google identity is linked automatically. Required onboarding courses and this year's leave credits are set up at the same time. If the email already belongs to a bare sign-up, that account is converted instead.
* **Record page:**
  * *Employment details*, including the **country** (see [Countries and public holidays](#countries-and-public-holidays-migration-025))
  * *Role & access:* Employee or Project Manager, plus HR access
  * *Account:* change the sign-in email, set a temporary password, see sign-in methods and last sign-in
  * *Leave credits:* edit the entitlement or adjustment per leave type, and see recent leave
  * *Onboarding:* progress
* **Remove:**
  * **Deactivate** (offboard) blocks sign-in, records the last working day, and cancels pending leave and approved leave after that date. The record and all history are **kept**, and HR can **Reactivate** later. Deactivated staff can't use either portal, and the database (`is_employee()` / `is_hr()`) treats them as inactive.
  * **Delete permanently** removes the account and all related records (leave, credits, training, performance reviews). It requires typing the employee's email to confirm.

**Guardrails** (enforced in `/api/hr/*`):
* Only superadmins can create superadmins, or change, deactivate or delete a superadmin.
* HR can't change their own role or HR access, deactivate themselves, or delete themselves.
* HR can only manage staff records, not client accounts.
* Employees can edit only their own name, phone, location and avatar; a database trigger protects the rest.

## Company Settings

*HR Management → Company Settings* (`/employee/hr/settings`) is where company-wide settings live. It's for HR users and superadmins; anyone else is redirected. Each setting is a section with its own tab and page under `/employee/hr/settings/<section>`. `/employee/hr/settings` opens the first section.

| Section | What HR can do |
|---|---|
| Public holidays (`/employee/hr/settings/holidays`) | Manage each country's public holidays (see below). |

**Adding a setting:** add an entry to `SETTINGS_SECTIONS` in `src/lib/settings.ts`, then add a page at `src/app/employee/(app)/hr/settings/<section>/page.tsx`. The shared layout there provides the header and the section tabs.

## Countries and public holidays (migration 025)

Staff can be in different countries, and each country has its own public holidays.

* **Country per employee:** HR sets it on the employee record (*Employment details → Country*) or when adding an employee. It's an ISO 3166-1 code (`profiles.country_code`). Only HR and admins can change it, because it changes how leave is counted. *Location* stays a free-text field (city, "Remote").
* **Holidays per country** (*Company Settings → Public holidays*): a button for each country that has employees or holidays shows its staff and holiday counts. Pick one to see its holidays for this year and next, add a holiday (date and name) or remove one. *+ Add a country…* opens an empty calendar for a country nobody uses yet. The same date can be a holiday in several countries. Employees without a country are listed at the top.
* **Leave counting:** a request's working days skip weekends and the public holidays of **the employee's own country** only. This applies both in the form preview and on the server. Employees see their own country's upcoming holidays on *My Leave*.
* **No country set:** no public holidays are excluded, only weekends. The employee is told on *My Leave* and in the file-leave form, and HR sees them flagged in Employee Records and on the Public holidays tab. New accounts created through an access request, an invite or a Google sign-up start without a country, so HR should set it.
* **Changes apply to new requests.** Changing someone's country, or a country's holidays, doesn't recount leave that is already filed. This matches how holiday changes already worked.
* **Existing data:** the migration gives every existing holiday the country from its old `region` column (`AU` by default). It gives existing staff the country those holidays are in, so their leave counts don't change. `region` is kept but no longer used.

## Initiatives planning (migrations 026–030)

A simple weekly planning tool for the weekly meeting where employees report to the people they report to. Each **initiative** is something to complete in a given week. Every week an employee lists:
* the initiatives they're completing this week, with each one's status;
* their targets for next week.

Anything not done moves to next week automatically on Sunday at 11 pm. It's for everyone on the Employee Portal: employees, PMs, HR and superadmins. It has two pages under *Planning*:

| Page | What it shows |
|---|---|
| **My Initiatives** (`/employee/initiatives`) | Your initiatives for this week and next week, and your **subscribers**. |
| **Review Initiatives** (`/employee/initiative-reviews`) | **View as** a colleague who subscribed you: their week and completed initiatives, read-only, plus your feedback. |

**An initiative** has:
* a title;
* optional **details** (for example the action plan);
* the week it's planned for (weeks start on Monday);
* a **status** the owner reports: *Not started*, *In progress*, *Blocked* or *Done*. The system also uses *Dropped* and *Moved on* (not done, moved to the following week).

**My Initiatives:**
* **This week:** what you're completing. Change each initiative's status from its status pill. You can also edit it (title and details), move it to next week, drop it, or delete it.
* **Next week:** your **targets**, planned the same way.
* **Stats:** done / planned, still open, and blocked.
* **Completed in the last month:** a log of every initiative marked *Done* since the same day last month, newest first. It's grouped by week and shows the date each one was done, its details, and whether it was carried over before being completed. The log is the same whichever week you're viewing, and subscribers see it too.
* **Feedback** from your subscribers on this week.
* **Copy weekly update:** copies a plain-text report (done, in progress, blocked, not started, next week's targets) to paste into chat or email.
* **Moving to next week (every Sunday, 11 pm):** every initiative that isn't done (*Not started*, *In progress* or *Blocked*) and wasn't already moved to next week moves there **automatically on Sunday at 11 pm** company time (Sydney; that's 8 pm in Manila).
  * It keeps its status and details, and is marked *Carried over* (×2, ×3… if it keeps slipping).
  * In the database the old week keeps a copy marked *Moved on* (`carried_over`), so the record of what was done each week stays accurate.
  * Carried initiatives can't be deleted, only **dropped**, so the history shows what happened to them.
  * You can still move something to next week yourself before then (*Next week →*).
* **This week and next week only:** the pages always show this week and next week's targets, and only those can change. There's no past-week view: done initiatives are in *Completed in the last month*, and unfinished ones have moved into this week. Old links with `?week=` show this week.

**Subscribers.** You decide who sees your initiatives. On *My Initiatives*, use **+ Add subscriber** to add the people you report to (for example, if you report to Jason, you add Jason).
* If your manager on record isn't subscribed yet, a one-click *Add … (your manager)* button appears. Nobody is subscribed automatically.
* A subscriber sees your initiatives, their statuses and your completed log (read-only), and can leave feedback.
* You can remove a subscriber at any time, and a subscriber can **Stop reviewing** you.
* Subscribers pick you under *Review Initiatives → View as*.
* Only the owner and their subscribers can see a plan. The manager on record and HR have no automatic access.

**Review Initiatives** (`/employee/initiative-reviews?as=<colleague>`):
* A **View as** dropdown lists the colleagues who subscribed you, by name; the first is selected by default.
* Choosing a colleague shows their page the way they see it, **read-only**:
  * this week's initiatives with their statuses;
  * next week's targets;
  * **Completed in the last month**;
  * the stats.
* Leave **your feedback** on the week (each subscriber has their own; the colleague and their other subscribers see it with your name), or **Stop reviewing** them.
* Choosing someone who hasn't subscribed you gives a 404. Old per-colleague links (`/employee/initiative-reviews/<id>`) redirect to *View as*.

**How it works:**
* **Weeks:** weeks start on Monday in the company time zone (`COMPANY_TIME_ZONE` in `src/lib/initiatives/shared.ts`, *Australia/Sydney*), not UTC. A Monday-morning meeting therefore already sees the new week.
* **The Sunday move** is done in two places, both using the same rule (open initiatives belong in next week from Sunday 23:00 Sydney time: `rolloverWeek()` in `src/lib/initiatives/shared.ts` = `public.initiatives_rollover_week()` in SQL):
  1. **Scheduled job** (migration 030): `pg_cron` runs `public.initiatives_roll_over()` every 15 minutes, so the move happens at 11 pm on Sunday and any missed run is caught up. The function moves open initiatives from earlier weeks into the target week for active staff:
     * each old row is marked `carried_over` (shown as *Moved on*);
     * a copy is created with `carried_from_id` pointing to it and `carry_count + 1`.

     It's idempotent (`carried_from_id` is unique) and isn't callable through the API.
  2. **On page load** as a safety net: the app applies the same move for the person being viewed, and before any change, in case the job hasn't run (for example locally, where `pg_cron` isn't installed).
* **Weeks:** weeks start on Monday in the company time zone (`COMPANY_TIME_ZONE`, *Australia/Sydney*), not UTC.
* **Tables:**
  * `initiatives`: one row per initiative per week; the completed log reads `status = 'done'` and `done_at`;
  * `initiative_feedback`: one per subscriber per week;
  * `initiative_subscribers`.
* **Security:** the owner and their subscribers can read a plan (RLS: `can_view_initiatives()`). All writes go through `/api/initiatives/*`, which validates the input and checks who is acting:
  * only the owner edits initiatives and subscribers;
  * only subscribers give feedback;
  * a subscriber can remove only their own subscription.

  Users only get SELECT.
* **History of the migrations:**
  * 026 first built initiatives as programs with tasks under them, visible to the manager on record and HR.
  * 027 replaced that access with subscribers and per-subscriber feedback.
  * 028 made initiatives the weekly items themselves. The old tasks became initiatives (noting their old program as "Part of: …" in the details), and the program table was dropped.
  * 029 removed the weekly notes (`initiative_week_notes`) and added an index for the completed log.
  * 030 added the Sunday 11 pm move (`initiatives_roll_over()` and its `pg_cron` schedule).

  Since the feature hasn't been released, 026–030 can be squashed into one migration before the first deploy.
* **Deleting:** deleting an employee deletes their initiatives, subscriptions and feedback.

## Discussion Board (migration 024)

A company-wide board under *Community → Discussion Board*. It's for everyone on the Employee Portal: employees, PMs and superadmins.

* **Topics:** a title (3–150 characters), a category (General, Ideas & suggestions, Questions & help, Work & projects, Social) and a post. Posts support the same safe Markdown subset as lessons and announcements, with a live preview.
* **Comments and replies:** comments on a topic, with **one level of replies**. Replying to a reply joins the same thread.
* **Comment order:**
  * Comments on the same level are ordered by **number of upvotes**, most first. Downvotes don't move a comment down.
  * Equal counts, including no upvotes, are ordered **by date, oldest first**.
  * Replies under a comment always use this order. Top-level comments use it by default (*Most upvoted*) and can be switched to Oldest or Newest.
  * The order updates when the page loads, not while someone is voting.
* **Voting:**
  * Upvote or downvote **topics and comments or replies**. Clicking the same arrow again removes your vote; the other arrow switches it.
  * One vote per person per post, and **you can't vote on your own posts**.
  * Votes are **private**: everyone sees scores, but nobody, including HR, can see who voted.
* **The board:**
  * Pinned topics come first, then the order chosen in the **Sort by** dropdown: **Active** (latest topic or comment), **Top** (score) or **New**. The dropdown sits on the same row as the small category pills.
  * It can be filtered by category and searched by title or post. 50 topics show per page, with a *Show more* link.
* **Editing:** authors can edit their topics and comments (marked "edited") or delete them. Deleting a topic deletes its comments.
  * A deleted comment that has replies stays as a *[deleted]* placeholder, so the thread still makes sense, and nobody can reply to it. Other deleted comments are removed.
* **Moderation (HR):**
  * **Pin** or **lock** a topic. A locked topic takes no new comments, except from HR.
  * **Remove** any topic or comment. A removed comment shows as "removed by a moderator".
  * HR can't edit other people's words.
* **Integrity and security:**
  * Scores, vote counts, comment counts and last activity are kept up to date by **database triggers**, so they can't drift or be set directly.
  * Users have SELECT only. Every write goes through `/api/discussions/*`, which validates the input and checks authorship and HR rights.
  * Rate limits: 10 topics and 100 comments per person per day.
  * Clients and deactivated staff can't read the board.
* **Deleted accounts:** their topics and comments stay and show as **"Former employee"**, so other people's conversations stay intact. Their votes are removed and the scores recalculated.

**Mobile navigation:** when a role has more than five pages, the bottom tab bar shows four tabs and a **More** tab that lists the rest, with badges. Before, pages after the fifth couldn't be reached on a phone. This applies to both portals.

## Performance Reviews (migration 023)

HR (superadmins, plus anyone with HR access) records employees' performance evaluations. Employees see their own reviews once HR shares them.

**A review:**
* The type: probation review, quarterly check-in, mid-year, annual or ad hoc.
* The period it covers, and the review date.
* The reviewer: who conducted it, usually the employee's manager. They don't need HR access; HR records it for them.
* An **overall rating** from 1 to 5: Unsatisfactory, Needs improvement, Meets expectations, Exceeds expectations, Outstanding.
* Optional ratings for five competencies: quality of work; productivity & reliability; communication; teamwork & collaboration; initiative & problem solving.
* An overall summary, strengths, areas for improvement, and goals for the next period.

**Workflow:** *Draft → Shared → Acknowledged*.
1. **Draft:** HR clicks *New review* (or *+ New review* on an employee's record) and picks the employee, type, period, review date and reviewer. The reviewer defaults to the employee's manager. HR then adds the ratings and comments, saves, and can **preview the review as the employee** will see it. Only HR can see a draft, and drafts can be deleted.
2. **Shared:** sharing needs an overall rating and a summary. The employee now sees it under *Performance → My Reviews*, with a nav badge and a dashboard prompt. HR can **return it to draft** to correct it until the employee acknowledges it. A shared review can't be edited directly.
3. **Acknowledged:** the employee confirms they've read the review and can add a comment for HR. This confirms they've read it, not that they agree. The review is then **locked**: it can't be edited, returned to draft or deleted.

**HR list:** counts of drafts, reviews awaiting acknowledgement, reviews acknowledged this year, and staff **due for review** (active staff with no review in the last 12 months and none in progress). It can be filtered by type and stage and searched. Each employee's record has a *Performance reviews* section.

**Confidentiality and rules** (enforced by RLS in the database and in `/api/hr/performance`, `/api/performance/[id]/acknowledge`):
* Employees read **only their own, shared** reviews. Drafts don't exist for them: the page is 404 and REST returns nothing.
* HR reads everyone's reviews **except their own**. An HR user's own review, including the draft, is written by another HR user or a superadmin. HR sees it like any employee once it's shared.
* HR can't review themselves. Only a superadmin can review a superadmin. Only staff can be reviewed, and the reviewer can't be the employee.
* Managers and reviewers who aren't HR don't get access to the reviews they conducted.
* Writes happen only through the API routes, which validate the type, dates, period order, reviewer, ratings (1–5, known competencies only) and text lengths.
* Reviews are part of the employee's record: **deleting an employee permanently deletes their reviews**. Deactivating keeps them.

## Announcements (migration 022)

HR (superadmins, plus anyone with HR access) posts company-wide announcements under *HR Management → Announcements*. Everyone on the Employee Portal (employees, PMs, superadmins) sees the active ones first on their dashboard.

* **Post:** a title (up to 120 characters) and a message (up to 5,000 characters). The message supports the same Markdown subset as lessons: **bold**, *italic*, lists and http(s) links. No HTML, and `javascript:` links aren't rendered.
* **Important:** highlighted in red and listed above the others. A live preview shows the announcement exactly as employees will see it.
* **When it shows:** post now or schedule a start time. It shows until HR ends it, or until an end date and time.
* **Active:** an announcement is active while it has started and hasn't reached its end. It appears and disappears on dashboards automatically at those times. When nothing is active, the dashboard section disappears.
* **Collapsed by default:** on the dashboard the section shows one line per announcement: the title, an *Important* tag, a **New** tag for the first 3 days after it starts, and the date.
  * *Expand* (or clicking a line) shows the full announcements. The choice is stored in a cookie, so the server renders the section expanded next time, without flashing collapsed first.
  * *Collapse* goes back to the default.
* **Manage:** the page groups announcements into Active (in dashboard order), Scheduled and Ended. HR can **edit** an announcement (including moving a scheduled start to now), **end it now**, or **delete** it. A scheduled announcement can't be "ended"; edit or delete it instead.
* **Security:**
  * Staff can read only *active* announcements. Scheduled and ended ones stay hidden from them, even through the REST API.
  * HR can read all of them.
  * Writes go through `/api/hr/announcements`, which requires HR access and validates the input (required fields, lengths, valid dates, the end after the start and in the future).
  * Clients and deactivated staff see nothing.
* **Records:** the author's name is stored with the announcement. Announcements stay when the author's account is deleted.

## Employee Concerns (migration 021)

Employees can report a work-related concern to HR confidentially, for example bullying or harassment, sexual harassment, discrimination, misconduct, health & safety, conflict with a colleague, or workload and wellbeing.

**Employees** (*Support → Report a Concern*):
* **Report a concern:** category, who it's about (a colleague from the staff list, someone not on the list such as a client contact, or no one in particular), when it happened, what happened (20–5,000 characters), witnesses or evidence, and an *urgent* flag. The form tells people to call 000 first if someone is in immediate danger.
* Each report gets a reference (`C-0001`). Reference numbers can skip a value, because a rejected insert still uses up a sequence number.
* **My reports** lists their reports and statuses. A report's page shows HR's messages and the outcome. The reporter can add information, or withdraw the report, while it's open.

**HR** (*HR Management → Employee Concerns*):

| Tab | What HR can do |
|---|---|
| Inbox | Open concerns, urgent first and then oldest first, with counts for new, in review, urgent and resolved. |
| All concerns | Every concern, filtered by status and category, with search. |
| My reports | Concerns HR reported themselves. Another HR member handles these. |

On a concern's page HR can **take the case** (assigns it to them and moves it to *In review*), **message the reporter**, add **internal notes** (HR only), **resolve** it with an outcome the reporter can read (required), and **reopen** it. Taking a case writes an internal "Assigned to …" note as an audit trail. If the person concerned is on the staff list, the page links to their employee record.

Statuses: *New → In review → Resolved*, or *Withdrawn* by the reporter. A resolved concern can be reopened.

**Confidentiality** (enforced by RLS in the database and again in `/api/concerns/*`):
* The reporter sees their own report and every update except internal notes. HR members are shown to them as "HR team".
* The person a report is about can never see it, even if they have HR access. A report about an HR member is hidden from that person, and other HR users or a superadmin handle it. If a company has only one HR user, a superadmin must handle reports about them.
* An HR user who reports a concern is treated as the reporter: they can't handle it or read its internal notes.
* Managers, PMs (other than HR), clients and deactivated staff can't see reports.
* Users have SELECT only. Every write goes through `/api/concerns/*`, which validates the input and checks the rules above. Anything the user isn't allowed to see returns 404, so the API doesn't reveal that a report exists.
* Each person can file up to 10 reports a day, so the inbox can't be flooded.

**Records are kept:** concerns are HR case records. Permanently deleting an employee doesn't delete concerns they reported or were named in. Their ID is cleared, and the name snapshot taken when the report was filed stays.

**Notifications:** HR is notified in the app, through the nav badge and the inbox. The app has no email provider, so nothing is emailed yet.

## Leave Management (migration 018)

**Employees** (*Leave Management* page):
* View their **leave credits** for the current year: available / entitlement, used, and pending (pending days are reserved).
* **File leave.** Choose a type and dates, with a half-day option for single days. The form shows a live working-day count (weekends and the public holidays of their country are excluded) and the balance left after the request. It blocks requests that exceed the balance or fall only on weekends or holidays.
* Cancel their own **pending** leave, or **approved** leave that hasn't started yet.

**HR** (superadmins, plus anyone a superadmin gives **HR access** to on *People & Progress → person → HR access*):

| Tab | What HR can do |
|---|---|
| Approvals | The pending queue. Each card shows the **balance after approval** and **who else is away** on those dates, plus a "Who's away (next 14 days)" panel. Approve, or reject (a note is required and is shown to the employee). |
| All requests | Every request, filtered by status, type and employee. Cancel approved leave. Export to CSV. |
| Leave credits | A balance grid for all employees. Click a balance to change the entitlement or add an adjustment (for example a carry-over), with a note. |

**Rules enforced on the server** (`/api/leave/*`):
* Working days are recounted on the server.
* A request can't overlap the employee's own pending or approved leave.
* A request can't exceed the available balance.
* A request must stay within one calendar year.
* Leave can be back-dated up to 90 days and booked up to 12 months ahead.
* Approving re-checks the balance. **HR can't approve their own leave**; another HR user or a superadmin must.
* Employees can only read their own leave rows and credits; all writes go through these routes.

**Credits** are per calendar year. They're created automatically from each leave type's `default_days`, prorated in a new starter's first year when the type has `prorate = true`. Defaults are in the style of the Australian National Employment Standards: Annual 20 days, Personal/Carer's 10, Compassionate 2 (not prorated), Study 3 (not prorated), and Unpaid with no limit. Change them in the `leave_types` table. Carry-over isn't automatic; HR records it as an adjustment.

**Public holidays:** these are set per country (see [Countries and public holidays](#countries-and-public-holidays-migration-025)). Add your state's holidays, such as Labour Day or Melbourne Cup Day, to your country under *Company Settings → Public holidays*. Old links to Leave Management's holidays tab (`/employee/leave?tab=holidays`) redirect there.

## Security changes (migration 017)

Public sign-up means anyone with a Google account can create an account, so migration 017 also fixes two existing problems:

1. **Privilege escalation:** the `profiles_update_self` policy let any user update their own `role` (for example to `superadmin`) through the Supabase REST API. A trigger (`protect_profile_columns`) now blocks non-superadmins from changing `role`, `company_id`, `email` or `start_date`.
2. **Role at sign-up:** `handle_new_user` used to read the role from `user_metadata`, which users control when they sign up. It now reads `app_metadata.role`, which only the service role can set. `/api/admin/users` was updated to match.

## Production setup

1. **Run the migrations:** `supabase/migrations/017_employee_portal_lms.sql`, `018_leave_management.sql`, `019_employee_records.sql`, `020_hr_training_authoring.sql`, `021_employee_concerns.sql`, `022_announcements.sql`, `023_performance_reviews.sql`, `024_discussions.sql`, `025_holiday_countries.sql`, `026_initiatives.sql`, `027_initiative_subscribers.sql`, `028_initiatives_as_items.sql`, `029_remove_initiative_notes.sql` and `030_initiatives_sunday_rollover.sql`. **Before running 030, enable `pg_cron`** (Supabase → Database → Extensions), so it can schedule the Sunday move of unfinished initiatives (`select * from cron.job where jobname = 'initiatives-rollover'` shows it). If 030 ran without `pg_cron`, enable it and run the last block of 030 again. Then load each country's public holidays under *Company Settings → Public holidays* (HR), and check every employee's country in Employee Records.
2. **Google OAuth client:** in Google Cloud Console → APIs & Services → Credentials, create an *OAuth client ID* (type *Web application*).
   * Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
   * OAuth consent screen: app name, support email, and the scopes `email`, `profile`, `openid`.
3. **Supabase → Authentication → Providers → Google:** enable it and paste the client ID and secret.
4. **Supabase → Authentication → URL Configuration:**
   * Site URL: `https://<your-portal-domain>`
   * Redirect URLs: add `https://<your-portal-domain>/**` (the app redirects to `/auth/callback?portal=…&next=…`).
5. **Recommended:** under Providers → Email, turn off *Enable sign-ups* (keep sign-in enabled), so that new accounts can only come from Google or admins. If you keep email sign-ups, leave *Confirm email* on: invites are only honoured for verified emails.
6. Optional: to make someone an LMS admin, give them the `superadmin` role. LMS management is superadmin-only.

No new environment variables are needed; Google is configured in Supabase.

## Code map

| Area | Files |
|---|---|
| Landing, login, OAuth callback | `src/app/page.tsx`, `src/app/login/*`, `src/app/auth/callback/route.ts`, `src/proxy.ts` |
| Role helpers | `src/lib/portal.ts` |
| Access (invites / requests), completion, assignment | `src/lib/lms/server.ts` |
| Employee pages | `src/app/employee/(app)/…` (onboarding, trainings, course player) |
| Pending-access page | `src/app/employee/pending/*` |
| LMS admin | `src/app/employee/(app)/admin/{people,courses}/…` |
| API | `src/app/api/lms/**`, `src/app/api/employee/access-request` |
| Shared UI | `src/components/lms/*` (Markdown renderer, progress ring, status pill, video embed) |
| Leave management | `src/app/employee/(app)/leave/*`, `src/lib/leave/*`, `src/app/api/leave/**` |
| Employee records (HR) | `src/app/employee/(app)/hr/**`, `src/lib/hr/server.ts`, `src/components/hr/*`, `src/app/api/hr/**`, `src/lib/countries.ts` |
| Company Settings (HR) | `src/app/employee/(app)/hr/settings/**`, `src/lib/settings.ts` |
| Initiatives planning | `src/app/employee/(app)/initiatives/**`, `src/app/employee/(app)/initiative-reviews/**`, `src/app/api/initiatives/**`, `src/lib/initiatives/*`, `src/components/initiatives/*` |
| Employee concerns | `src/app/employee/(app)/concerns/**`, `src/lib/concerns/*`, `src/app/api/concerns/**` |
| Discussion board | `src/app/employee/(app)/discussions/**`, `src/components/discussions/*`, `src/lib/discussions/*`, `src/app/api/discussions/**` |
| Performance reviews | `src/app/employee/(app)/hr/performance/**`, `src/app/employee/(app)/performance/**`, `src/components/performance/*`, `src/lib/performance/*`, `src/app/api/hr/performance/**`, `src/app/api/performance/**` |
| Announcements | `src/app/employee/(app)/hr/announcements/*`, `src/components/announcements/*`, `src/lib/announcements/*`, `src/app/api/hr/announcements/**`; the dashboard section is in `src/app/employee/(app)/page.tsx` |
| Training authoring / quizzes | `src/app/employee/(app)/admin/{courses,people,reviews}/**`, `src/lib/lms/{youtube,quiz}.ts`, `src/app/api/lms/**` |
| Schema | `supabase/migrations/017_employee_portal_lms.sql` … `024_discussions.sql` |
