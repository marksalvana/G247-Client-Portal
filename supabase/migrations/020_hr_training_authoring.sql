-- ─────────────────────────────────────────────────────────────────────────────
-- HR training authoring + essay questions
--
--   1. HR (is_hr(): superadmins + users with HR access) can author courses,
--      assign them, track progress, review quizzes and manage invites —
--      previously superadmin-only.
--   2. Quiz questions can be 'multiple_choice' (auto-graded) or 'essay'
--      (reviewed by HR). Reviewer guidance (rubric) lives in the admin-only
--      quiz_answer_keys table, like multiple-choice answers.
--   3. Quiz attempts with essays start as 'pending_review'; HR grades each
--      essay (accepted / needs revision + feedback) and the score is final.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. LMS administration: superadmin → HR ──────────────────────────────────
drop policy if exists "courses_select" on public.courses;
drop policy if exists "courses_admin"  on public.courses;
create policy "courses_select" on public.courses
  for select using (public.is_hr() or (is_published and public.is_employee()));
create policy "courses_admin" on public.courses
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "lessons_select" on public.lessons;
drop policy if exists "lessons_admin"  on public.lessons;
create policy "lessons_select" on public.lessons
  for select using (public.is_hr() or (public.is_employee() and exists (
    select 1 from public.courses c where c.id = lessons.course_id and c.is_published)));
create policy "lessons_admin" on public.lessons
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "quiz_questions_select" on public.quiz_questions;
drop policy if exists "quiz_questions_admin"  on public.quiz_questions;
create policy "quiz_questions_select" on public.quiz_questions
  for select using (public.is_hr() or (public.is_employee() and exists (
    select 1 from public.courses c where c.id = quiz_questions.course_id and c.is_published)));
create policy "quiz_questions_admin" on public.quiz_questions
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "quiz_answer_keys_admin" on public.quiz_answer_keys;
create policy "quiz_answer_keys_admin" on public.quiz_answer_keys
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "assignments_select" on public.course_assignments;
drop policy if exists "assignments_admin"  on public.course_assignments;
create policy "assignments_select" on public.course_assignments
  for select using (user_id = auth.uid() or public.is_hr());
create policy "assignments_admin" on public.course_assignments
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "lesson_progress_select" on public.lesson_progress;
drop policy if exists "lesson_progress_admin"  on public.lesson_progress;
create policy "lesson_progress_select" on public.lesson_progress
  for select using (user_id = auth.uid() or public.is_hr());
create policy "lesson_progress_admin" on public.lesson_progress
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "quiz_attempts_select" on public.quiz_attempts;
drop policy if exists "quiz_attempts_admin"  on public.quiz_attempts;
create policy "quiz_attempts_select" on public.quiz_attempts
  for select using (user_id = auth.uid() or public.is_hr());
create policy "quiz_attempts_admin" on public.quiz_attempts
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "employee_invites_admin" on public.employee_invites;
create policy "employee_invites_admin" on public.employee_invites
  for all using (public.is_hr()) with check (public.is_hr());

drop policy if exists "access_requests_select" on public.employee_access_requests;
drop policy if exists "access_requests_admin"  on public.employee_access_requests;
create policy "access_requests_select" on public.employee_access_requests
  for select using (user_id = auth.uid() or public.is_hr());
create policy "access_requests_admin" on public.employee_access_requests
  for all using (public.is_hr()) with check (public.is_hr());

-- ── 2. Essay questions ──────────────────────────────────────────────────────
alter table public.quiz_questions
  add column if not exists question_type text not null default 'multiple_choice',
  add column if not exists min_words     integer;
alter table public.quiz_questions drop constraint if exists quiz_questions_type_check;
alter table public.quiz_questions add constraint quiz_questions_type_check
  check (question_type in ('multiple_choice','essay'));
alter table public.quiz_questions drop constraint if exists quiz_questions_min_words_check;
alter table public.quiz_questions add constraint quiz_questions_min_words_check
  check (min_words is null or min_words between 0 and 2000);

alter table public.quiz_answer_keys alter column correct_index drop not null;
alter table public.quiz_answer_keys add column if not exists rubric text;   -- essay reviewer guidance

-- ── 3. Reviewed attempts ────────────────────────────────────────────────────
alter table public.quiz_attempts alter column score drop not null;   -- null while pending review
alter table public.quiz_attempts
  add column if not exists status         text not null default 'graded',
  add column if not exists mc_correct     integer,
  add column if not exists question_count integer,
  add column if not exists essay_grades   jsonb not null default '{}'::jsonb,  -- { questionId: { accepted, feedback } }
  add column if not exists feedback       text,
  add column if not exists reviewed_by    uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at    timestamptz;
alter table public.quiz_attempts drop constraint if exists quiz_attempts_status_check;
alter table public.quiz_attempts add constraint quiz_attempts_status_check
  check (status in ('graded','pending_review'));
create index if not exists quiz_attempts_pending_idx on public.quiz_attempts (status) where status = 'pending_review';
alter table public.quiz_attempts
  add column if not exists mc_results jsonb not null default '{}'::jsonb;   -- { questionId: true|false } for multiple choice

-- ── 4. Lesson URLs must be http(s) (videos are stored as canonical YouTube /
--       Vimeo / .mp4 URLs — never as raw embed HTML) ─────────────────────────
alter table public.lessons drop constraint if exists lessons_url_http_check;
alter table public.lessons add constraint lessons_url_http_check check (url is null or url ~* '^https?://');
