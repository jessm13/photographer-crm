import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_QUESTIONNAIRE_REMINDERS,
  normalizeAnswer,
  parseDayList,
  parseQuestionnaireForm,
  planQuestionnaireStep,
  questionIdFromLabel,
  questionnaireNeedsFollowUp,
  type QuestionnaireJobState,
} from "../src/lib/questionnaire";
import { SENIOR_QUESTIONNAIRE } from "../src/lib/questionnaire-presets";

const DAY = 86_400_000;
const at = (iso: string) => new Date(`${iso}T15:00:00Z`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);

function job(overrides: Partial<QuestionnaireJobState> = {}): QuestionnaireJobState {
  return {
    status: "booked",
    eventDate: at("2027-04-10"),
    automations: {
      questionnaireDaysBefore: null,
      ...DEFAULT_QUESTIONNAIRE_REMINDERS,
      questionnaireReminderDaysBefore: [35, 21, 14],
    },
    questionnaireSentAt: null,
    questionnaireCompletedAt: null,
    questionnaireReminderCount: 0,
    questionnaireLastReminderAt: null,
    ...overrides,
  };
}

/** Run the daily schedule from `start` to the session and return the days each email went out. */
function simulate(start: Date, base: QuestionnaireJobState) {
  const state = { ...base };
  const sent: { day: number; kind: string }[] = [];
  for (let d = start; d < state.eventDate; d = addDays(d, 1)) {
    const step = planQuestionnaireStep(state, d);
    const daysBefore = Math.round((state.eventDate.getTime() - d.getTime()) / DAY);
    if (step.kind === "initial") {
      state.questionnaireSentAt = d;
      sent.push({ day: daysBefore, kind: "initial" });
    } else if (step.kind === "reminder") {
      state.questionnaireReminderCount += 1;
      state.questionnaireLastReminderAt = d;
      sent.push({ day: daysBefore, kind: `reminder ${step.number}` });
    }
  }
  return sent;
}

describe("questionnaire reminder schedule", () => {
  it("booked months ahead: one ask now, reminders only as the session gets close", () => {
    const sent = simulate(addDays(at("2027-04-10"), -120), job());
    assert.deepEqual(sent, [
      { day: 120, kind: "initial" },
      { day: 35, kind: "reminder 1" },
      { day: 21, kind: "reminder 2" },
      { day: 14, kind: "reminder 3" },
    ]);
  });

  it("booked about a month out: roughly one email a week", () => {
    const sent = simulate(addDays(at("2027-04-10"), -30), job());
    assert.deepEqual(sent, [
      { day: 30, kind: "initial" },
      { day: 24, kind: "reminder 1" },
      { day: 18, kind: "reminder 2" },
      { day: 12, kind: "reminder 3" },
    ]);
  });

  it("never sends two emails closer together than the gap", () => {
    const sent = simulate(addDays(at("2027-04-10"), -9), job());
    assert.deepEqual(sent, [
      { day: 9, kind: "initial" },
      { day: 3, kind: "reminder 1" },
    ]);
  });

  it("stops once answers are in", () => {
    const state = job({
      questionnaireSentAt: addDays(at("2027-04-10"), -60),
      questionnaireCompletedAt: addDays(at("2027-04-10"), -50),
    });
    assert.equal(planQuestionnaireStep(state, addDays(at("2027-04-10"), -20)).kind, "none");
  });

  it("sends nothing for proposals, cancelled jobs, or after the session", () => {
    assert.equal(planQuestionnaireStep(job({ status: "proposal" }), at("2027-03-01")).kind, "none");
    assert.equal(planQuestionnaireStep(job({ status: "cancelled" }), at("2027-03-01")).kind, "none");
    assert.equal(planQuestionnaireStep(job(), at("2027-04-11")).kind, "none");
  });

  it("keeps the old single-email behaviour when no reminders are set", () => {
    const old = job({
      automations: { questionnaireDaysBefore: 14 },
    });
    const sent = simulate(addDays(at("2027-04-10"), -60), old);
    assert.deepEqual(sent, [{ day: 14, kind: "initial" }]);
  });

  it("flags a personal follow-up close to the session", () => {
    const state = job({ questionnaireSentAt: addDays(at("2027-04-10"), -40) });
    assert.equal(questionnaireNeedsFollowUp(state, addDays(at("2027-04-10"), -11)), false);
    assert.equal(questionnaireNeedsFollowUp(state, addDays(at("2027-04-10"), -10)), true);
    assert.equal(
      questionnaireNeedsFollowUp(
        { ...state, questionnaireCompletedAt: at("2027-04-01") },
        addDays(at("2027-04-10"), -5),
      ),
      false,
    );
  });
});

describe("questionnaire editor parsing", () => {
  function formWith(rows: [string, string, string, string, string][]) {
    const form = new FormData();
    for (const [id, label, type, options, required] of rows) {
      form.append("questionId", id);
      form.append("questionLabel", label);
      form.append("questionType", type);
      form.append("questionOptions", options);
      form.append("questionRequired", required);
    }
    return form;
  }

  it("keeps ids, makes ids for new questions, and drops blank rows", () => {
    const parsed = parseQuestionnaireForm(
      formWith([
        ["senior_name", "Senior Name", "text", "", "yes"],
        ["", "What High School are you graduating from?", "text", "", "no"],
        ["", "   ", "text", "", "yes"],
        ["", "Favorite color", "select", "Blue\nGreen\n\nBlue", "yes"],
      ]),
    );
    assert.ok(parsed);
    assert.deepEqual(
      parsed.map((q) => [q.id, q.required, q.options]),
      [
        ["senior_name", true, undefined],
        ["what_high_school_are_you_graduating_from", false, undefined],
        ["favorite_color", true, ["Blue", "Green"]],
      ],
    );
  });

  it("rejects a pick-one question with no choices and unknown types", () => {
    assert.equal(parseQuestionnaireForm(formWith([["", "Pick", "select", "", "yes"]])), null);
    assert.equal(parseQuestionnaireForm(formWith([["", "Q", "rating", "", "yes"]])), null);
  });

  it("gives duplicate labels distinct ids", () => {
    const parsed = parseQuestionnaireForm(
      formWith([
        ["", "Outfit", "text", "", "yes"],
        ["", "Outfit", "text", "", "yes"],
      ]),
    );
    assert.deepEqual(parsed?.map((q) => q.id), ["outfit", "outfit_2"]);
  });

  it("parses reminder day lists", () => {
    assert.deepEqual(parseDayList("14, 35 21"), [35, 21, 14]);
    assert.deepEqual(parseDayList(""), []);
    assert.equal(parseDayList("7, soon"), null);
    assert.equal(parseDayList("400"), null);
  });

  it("normalizes answers for choice questions", () => {
    const multi = { id: "display", label: "Display", type: "checkboxes" as const, options: ["Cards", "Prints"] };
    assert.equal(normalizeAnswer(multi, ["Cards", "Hacked", "Prints"], 2000), "Cards, Prints");
    const one = { id: "heard", label: "Heard", type: "select" as const, options: ["Instagram"] };
    assert.equal(normalizeAnswer(one, ["TikTok"], 2000), null);
    assert.equal(questionIdFromLabel("Senior Email!"), "senior_email");
  });

  it("senior preset has unique ids and choices where needed", () => {
    const ids = SENIOR_QUESTIONNAIRE.map((q) => q.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(SENIOR_QUESTIONNAIRE.length, 26);
    for (const q of SENIOR_QUESTIONNAIRE) {
      if (q.type === "select" || q.type === "checkboxes") assert.ok(q.options?.length);
    }
  });
});
