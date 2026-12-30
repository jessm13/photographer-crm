import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { jobs } from "../../../../db/schema";
import {
  getJobByClientToken,
  isClientPortalExpired,
} from "../../../../lib/jobs";
import { DEFAULT_QUESTIONNAIRE } from "../../../../lib/payments-schedule";
import { isQuestionRequired, normalizeAnswer } from "../../../../lib/questionnaire";
import { getAppContext } from "../../../../lib/request";
import { checkEdgeRateLimit, getClientIp } from "../../../../lib/security";
import {
  recordProposalEvent,
  sanitizeUserAgent,
} from "../../../../lib/tracking";

const MAX_ANSWER_LENGTH = 2_000;

export const POST: APIRoute = async (context) => {
  const token = context.params.token!;
  const safeToken = encodeURIComponent(token);

  const ip = getClientIp(context.request);
  const { db, kv } = await getAppContext(context);
  const rate = await checkEdgeRateLimit(
    kv,
    `portal:questionnaire:${ip}:${token}`,
    10,
    10 * 60_000,
  );
  if (!rate.allowed) {
    return context.redirect(`/c/${safeToken}?notice=rate_limited`);
  }

  const job = await getJobByClientToken(db, token);
  if (!job) return new Response("Not found", { status: 404 });
  if (isClientPortalExpired(job)) return new Response("Link expired", { status: 410 });

  if (job.status === "cancelled") {
    return context.redirect(`/c/${safeToken}?notice=job_cancelled`);
  }
  if (job.status === "completed") {
    return context.redirect(`/c/${safeToken}?notice=job_completed`);
  }

  if (job.questionnaireCompletedAt) {
    return context.redirect(
      `/c/${safeToken}?notice=questionnaire_already_submitted`,
    );
  }

  const template =
    job.proposalSnapshot?.questionnaireTemplate ??
    job.package?.questionnaireTemplate ??
    DEFAULT_QUESTIONNAIRE;
  const form = await context.request.formData();
  const answers: Record<string, string> = Object.create(null) as Record<
    string,
    string
  >;

  let missingRequired = false;
  for (const question of template) {
    const values = form
      .getAll(question.id)
      .filter((v): v is string => typeof v === "string");
    const answer = normalizeAnswer(question, values, MAX_ANSWER_LENGTH);
    if (answer) {
      answers[question.id] = answer;
    } else if (isQuestionRequired(question)) {
      missingRequired = true;
    }
  }

  if (missingRequired || Object.keys(answers).length === 0) {
    return context.redirect(`/c/${safeToken}?notice=questionnaire_invalid`);
  }

  await db
    .update(jobs)
    .set({
      questionnaireAnswers: { ...answers },
      questionnaireCompletedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(jobs.id, job.id));

  try {
    await recordProposalEvent(db, {
      workspaceId: job.workspaceId,
      jobId: job.id,
      type: "questionnaire_submitted",
      ip,
      userAgent: sanitizeUserAgent(context.request),
    });
  } catch (err) {
    console.error("Failed to log questionnaire_submitted event", err);
  }

  return context.redirect(`/c/${safeToken}?notice=questionnaire_submitted`);
};
