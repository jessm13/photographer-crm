import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { packages, workspaces } from "../db/schema";
import {
  type AppEnv,
  isDemoUserEmail,
  isMultiStudioSignupEnabled,
} from "./env";
import { createId } from "./id";
import {
  DEFAULT_CONTRACT,
  STUDIO_SALES_TAX_BASIS_POINTS,
  STUDIO_SESSION_SCHEDULE,
} from "./payments-schedule";
import { seedDefaultProposalTemplates } from "./proposals";
import { ensureDefaultBookingTypes } from "./scheduling";
import { STARTER_QUESTIONNAIRE } from "./questionnaire-presets";
import {
  FULL_SESSION_CENTS,
  HALF_SESSION_CENTS,
  STUDIO_AUTOMATIONS,
} from "./studio-packages";
import { ensureDefaultMessageTemplates } from "./templates";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export async function isSignupOpen(
  db: Db,
  env: Pick<AppEnv, "ALLOW_SIGNUP">,
): Promise<boolean> {
  if (isMultiStudioSignupEnabled(env)) {
    return true;
  }
  const existing = await db.query.workspaces.findFirst({
    columns: { id: true },
  });
  return !existing;
}

export function defaultStudioName(userName: string): string {
  const trimmed = userName.trim();
  if (!trimmed) return "My Photography Studio";
  if (/\bphotography\b/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed} Photography`;
}

export async function ensureWorkspaceForUser(
  db: Db,
  user: { id: string; name: string; email?: string },
  env?: Pick<
    AppEnv,
    | "ALLOW_SIGNUP"
    | "DEMO_LOGIN_ENABLED"
    | "DEMO_EMAIL"
    | "DEMO_PASSWORD"
    | "DEMO_STUDIO_NAME"
  >,
) {
  const existing = await db.query.workspaces.findFirst({
    where: eq(workspaces.ownerUserId, user.id),
  });
  if (existing) {
    // Backfill contact email once when the owner signs in.
    if (!existing.contactEmail && user.email) {
      const [updated] = await db
        .update(workspaces)
        .set({ contactEmail: user.email, updatedAt: new Date() })
        .where(eq(workspaces.id, existing.id))
        .returning();
      return updated ?? existing;
    }
    return existing;
  }

  // Single-owner mode: refuse to provision a second studio workspace once one exists,
  // except for the explicitly configured demo account when demo login is enabled.
  const allowDemoProvision = Boolean(env && isDemoUserEmail(user.email, env));
  if (env && !allowDemoProvision && !(await isSignupOpen(db, env))) {
    return null;
  }

  const studioName =
    (allowDemoProvision && env?.DEMO_STUDIO_NAME?.trim()) ||
    defaultStudioName(user.name);
  const photographerName =
    allowDemoProvision &&
    user.name.trim().toLowerCase() === studioName.toLowerCase()
      ? null
      : user.name.trim() || null;

  const baseSlug = slugify(studioName) || "studio";
  const slug = `${baseSlug}-${createId().slice(0, 6)}`;
  const workspaceId = createId();

  const [workspace] = await db
    .insert(workspaces)
    .values({
      id: workspaceId,
      name: studioName,
      slug,
      ownerUserId: user.id,
      businessName: studioName,
      photographerName,
      contactEmail: user.email || null,
      defaultContractBody: DEFAULT_CONTRACT,
      salesTaxBasisPoints: STUDIO_SALES_TAX_BASIS_POINTS,
    })
    .returning();

  await Promise.all([
    seedDefaultPackages(db, workspaceId),
    ensureDefaultMessageTemplates(db, workspaceId),
    seedDefaultProposalTemplates(db, workspaceId),
    ensureDefaultBookingTypes(db, workspaceId),
  ]);
  return workspace!;
}

export async function seedDefaultPackages(db: Db, workspaceId: string) {
  const existing = await db.query.packages.findFirst({
    where: eq(packages.workspaceId, workspaceId),
  });
  if (existing) return;

  await db.insert(packages).values([
    {
      id: createId(),
      workspaceId,
      name: "Half Session",
      description: "1 hour, 1 flexible location, 2 outfits, at least 60 digital images.",
      category: "portrait",
      priceCents: HALF_SESSION_CENTS,
      paymentSchedule: STUDIO_SESSION_SCHEDULE,
      automations: STUDIO_AUTOMATIONS,
      questionnaireTemplate: STARTER_QUESTIONNAIRE,
      sortOrder: 0,
    },
    {
      id: createId(),
      workspaceId,
      name: "Full Session",
      description: "2 hours, 1 to 2 locations, 3 to 5 outfits, at least 100 digital images.",
      category: "portrait",
      priceCents: FULL_SESSION_CENTS,
      paymentSchedule: STUDIO_SESSION_SCHEDULE,
      automations: STUDIO_AUTOMATIONS,
      questionnaireTemplate: STARTER_QUESTIONNAIRE,
      sortOrder: 1,
    },
  ]);
}

export function renderContractTemplate(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
}
