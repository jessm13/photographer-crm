/**
 * Questionnaire questions, the question editor's form parsing, and the reminder schedule.
 *
 * Kept free of database and network imports so the scheduling rules can be unit tested
 * directly with `node --test`.
 */

export type QuestionType =
  | "text"
  | "textarea"
  | "select"
  | "checkboxes"
  | "email"
  | "tel"
  | "date";

export type QuestionnaireQuestion = {
  id: string;
  label: string;
  type: QuestionType;
  /** Choices for "select" and "checkboxes" questions */
  options?: string[];
  /** Defaults to true for questions saved before this field existed */
  required?: boolean;
};

export const QUESTION_TYPES: readonly { value: QuestionType; label: string }[] = [
  { value: "text", label: "Short answer" },
  { value: "textarea", label: "Long answer" },
  { value: "select", label: "Pick one" },
  { value: "checkboxes", label: "Pick any" },
  { value: "email", label: "Email" },
  { value: "tel", label: "Phone" },
  { value: "date", label: "Date" },
];

const QUESTION_TYPE_SET = new Set<string>(QUESTION_TYPES.map((t) => t.value));

export const MAX_QUESTIONS = 60;
export const MAX_QUESTION_LABEL = 500;
export const MAX_QUESTION_OPTIONS = 20;

export function isQuestionRequired(q: QuestionnaireQuestion): boolean {
  return q.required !== false;
}

export function hasChoices(type: QuestionType): boolean {
  return type === "select" || type === "checkboxes";
}

/** Turn a question label into a short, stable id like "senior_name". */
export function questionIdFromLabel(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40)
    .replace(/_+$/g, "");
  return slug || "question";
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}_${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

/**
 * Read the question rows from the proposal template form.
 * Each row posts questionId, questionLabel, questionType, questionOptions (one per line)
 * and questionRequired ("yes" / "no") in the same order.
 * Returns null when the rows are malformed.
 */
export function parseQuestionnaireForm(form: FormData): QuestionnaireQuestion[] | null {
  const ids = form.getAll("questionId").map((v) => String(v));
  const labels = form.getAll("questionLabel").map((v) => String(v));
  const types = form.getAll("questionType").map((v) => String(v));
  const optionsRaw = form.getAll("questionOptions").map((v) => String(v));
  const required = form.getAll("questionRequired").map((v) => String(v));

  const count = labels.length;
  if (
    ids.length !== count ||
    types.length !== count ||
    optionsRaw.length !== count ||
    required.length !== count
  ) {
    return null;
  }
  if (count > MAX_QUESTIONS) return null;

  const used = new Set<string>();
  const questions: QuestionnaireQuestion[] = [];

  for (let i = 0; i < count; i += 1) {
    const label = labels[i]!.trim();
    if (!label) continue; // blank rows are dropped
    if (label.length > MAX_QUESTION_LABEL) return null;

    const type = types[i]!.trim();
    if (!QUESTION_TYPE_SET.has(type)) return null;

    const existingId = ids[i]!.trim().slice(0, 64);
    const id = uniqueId(
      /^[a-z0-9_]+$/.test(existingId) ? existingId : questionIdFromLabel(label),
      used,
    );

    const question: QuestionnaireQuestion = {
      id,
      label,
      type: type as QuestionType,
      required: required[i] !== "no",
    };

    if (hasChoices(question.type)) {
      const options = [
        ...new Set(
          optionsRaw[i]!
            .split(/\r?\n/)
            .map((o) => o.trim().slice(0, 120))
            .filter(Boolean),
        ),
      ];
      if (options.length === 0 || options.length > MAX_QUESTION_OPTIONS) return null;
      question.options = options;
    }

    questions.push(question);
  }

  return questions;
}

/**
 * Clean up one submitted answer. Checkbox questions arrive as several values and are
 * joined with ", ". Choice answers must be one of the question's options.
 */
export function normalizeAnswer(
  question: QuestionnaireQuestion,
  values: string[],
  maxLength: number,
): string | null {
  const trimmed = values.map((v) => v.trim()).filter(Boolean);
  if (trimmed.length === 0) return null;

  if (question.type === "select") {
    const pick = trimmed[0]!;
    return question.options?.includes(pick) ? pick : null;
  }
  if (question.type === "checkboxes") {
    const allowed = new Set(question.options ?? []);
    const picks = [...new Set(trimmed.filter((v) => allowed.has(v)))];
    return picks.length ? picks.join(", ").slice(0, maxLength) : null;
  }
  return trimmed[0]!.slice(0, maxLength);
}

// --- Reminder schedule -------------------------------------------------------

/** The questionnaire fields of a job's (or template's) automations. */
export type QuestionnaireAutomationSettings = {
  /** Days before the session to send the first ask; null = off unless sending at booking */
  questionnaireDaysBefore: number | null;
  /** Send the first ask as soon as the job is booked */
  questionnaireSendAtBooking?: boolean;
  /** Reminder checkpoints, in days before the session (e.g. [35, 21, 14]) */
  questionnaireReminderDaysBefore?: number[];
  /** Never send two questionnaire emails closer together than this many days */
  questionnaireReminderMinGapDays?: number;
  /** Flag the job for a personal follow-up once the session is this close; null = never */
  questionnaireFollowUpDaysBefore?: number | null;
  /** Also email the client's second contact (for example, the senior when mom is primary) */
  questionnaireCopySecondContact?: boolean;
};

/** Defaults for new templates: about weekly for close bookings, spread out for early ones. */
export const DEFAULT_QUESTIONNAIRE_REMINDERS = {
  questionnaireSendAtBooking: true,
  questionnaireReminderDaysBefore: [35, 21, 14],
  questionnaireReminderMinGapDays: 6,
  questionnaireFollowUpDaysBefore: 10,
  questionnaireCopySecondContact: false,
} as const;

const DAY_MS = 86_400_000;

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

export type QuestionnaireJobState = {
  status: string;
  eventDate: Date;
  automations: QuestionnaireAutomationSettings;
  questionnaireSentAt: Date | null;
  questionnaireCompletedAt: Date | null;
  questionnaireReminderCount: number;
  questionnaireLastReminderAt: Date | null;
};

export function questionnaireEnabled(a: QuestionnaireAutomationSettings): boolean {
  return a.questionnaireDaysBefore != null || a.questionnaireSendAtBooking === true;
}

/** Sorted, de-duplicated reminder checkpoints (largest first). */
export function reminderCheckpoints(a: QuestionnaireAutomationSettings): number[] {
  return [...new Set(a.questionnaireReminderDaysBefore ?? [])]
    .filter((d) => Number.isInteger(d) && d >= 0)
    .sort((x, y) => y - x);
}

export type QuestionnaireStep =
  | { kind: "none" }
  | { kind: "initial" }
  | { kind: "reminder"; number: number };

/**
 * What the daily run should send for this job today.
 *
 * - The first ask goes out when the job is booked (if "send at booking" is on), or on
 *   the set number of days before the session, whichever comes first.
 * - Reminder N goes out once the session is within checkpoint N, and at least the
 *   minimum gap after the last questionnaire email. So a session booked months ahead
 *   gets one ask now and reminders as it gets close, and a session booked a month out
 *   gets about one email a week.
 * - Nothing goes out once answers are in, the job isn't booked, or the session has passed.
 */
export function planQuestionnaireStep(
  job: QuestionnaireJobState,
  now: Date,
): QuestionnaireStep {
  const a = job.automations;
  if (job.status !== "booked") return { kind: "none" };
  if (job.questionnaireCompletedAt) return { kind: "none" };
  if (!questionnaireEnabled(a)) return { kind: "none" };

  const today = startOfUtcDay(now);
  const eventDay = startOfUtcDay(job.eventDate);
  if (today.getTime() >= eventDay.getTime()) return { kind: "none" };

  if (!job.questionnaireSentAt) {
    if (a.questionnaireSendAtBooking) return { kind: "initial" };
    const sendOn = addDaysUtc(eventDay, -(a.questionnaireDaysBefore ?? 0));
    return sendOn.getTime() <= today.getTime() ? { kind: "initial" } : { kind: "none" };
  }

  const checkpoints = reminderCheckpoints(a);
  const index = job.questionnaireReminderCount;
  if (index >= checkpoints.length) return { kind: "none" };

  const dueOn = addDaysUtc(eventDay, -checkpoints[index]!);
  const lastContact = job.questionnaireLastReminderAt ?? job.questionnaireSentAt;
  const gap = Math.max(1, a.questionnaireReminderMinGapDays ?? 6);
  const earliest = addDaysUtc(startOfUtcDay(lastContact), gap);
  const sendOn = dueOn.getTime() > earliest.getTime() ? dueOn : earliest;

  return sendOn.getTime() <= today.getTime()
    ? { kind: "reminder", number: index + 1 }
    : { kind: "none" };
}

/**
 * True when the questionnaire still isn't back and the session is close enough that
 * the photographer should reach out personally.
 */
export function questionnaireNeedsFollowUp(job: QuestionnaireJobState, now: Date): boolean {
  const a = job.automations;
  if (job.status !== "booked") return false;
  if (job.questionnaireCompletedAt || !job.questionnaireSentAt) return false;
  const followUpDays = a.questionnaireFollowUpDaysBefore;
  if (followUpDays == null) return false;

  const today = startOfUtcDay(now);
  const eventDay = startOfUtcDay(job.eventDate);
  if (today.getTime() > eventDay.getTime()) return false;
  return addDaysUtc(eventDay, -followUpDays).getTime() <= today.getTime();
}

/** Parse "35, 21, 14" into [35, 21, 14]. Returns null when any entry isn't a whole number 0–365. */
export function parseDayList(raw: string): number[] | null {
  const parts = raw
    .split(/[,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 10) return null;
  const days: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 365) return null;
    days.push(n);
  }
  return [...new Set(days)].sort((x, y) => y - x);
}
