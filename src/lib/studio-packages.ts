import type {
  PackageAutomations,
  ProposalAddonOption,
  ProposalPackageOption,
} from "../db/schema";
import { createId } from "./id";
import { STUDIO_SESSION_SCHEDULE } from "./payments-schedule";
import { DEFAULT_QUESTIONNAIRE_REMINDERS } from "./questionnaire";
import {
  SENIOR_QUESTIONNAIRE,
  STARTER_QUESTIONNAIRE,
} from "./questionnaire-presets";
import type { ParsedProposalTemplate } from "./proposals";

/**
 * The Jessica Martin's sessions. Every session type uses the same Half and Full
 * pricing, with a $250 retainer and the balance due by the session date.
 * Sales tax (8.25%) is set on the studio in Settings and added on top.
 */

export const HALF_SESSION_CENTS = 89_500;
export const FULL_SESSION_CENTS = 125_000;

export function studioSessionOptions(): ProposalPackageOption[] {
  return [
    {
      id: createId(),
      name: "Half Session",
      description: "1 hour, 1 flexible location, 2 outfits, at least 60 digital images.",
      priceCents: HALF_SESSION_CENTS,
    },
    {
      id: createId(),
      name: "Full Session",
      description: "2 hours, 1 to 2 locations, 3 to 5 outfits, at least 100 digital images.",
      priceCents: FULL_SESSION_CENTS,
    },
  ];
}

export function studioAddons(): ProposalAddonOption[] {
  return [
    {
      id: createId(),
      name: "The Book",
      description:
        "An 8x12 custom-designed book: 10 pages (20 layflat spreads), a custom cover image and 20 to 40 images. Made after your session.",
      priceCents: 65_000,
    },
    {
      id: createId(),
      name: "The VHS Tape",
      description:
        "A 1 to 3 minute video with royalty-free music. Planned before your session so the footage and sound can be captured.",
      priceCents: 75_000,
    },
  ];
}

export const STUDIO_AUTOMATIONS: PackageAutomations = {
  questionnaireDaysBefore: null,
  finalReminderDaysBeforeDue: 7,
  ...DEFAULT_QUESTIONNAIRE_REMINDERS,
  questionnaireReminderDaysBefore: [
    ...DEFAULT_QUESTIONNAIRE_REMINDERS.questionnaireReminderDaysBefore,
  ],
};

type SessionType = {
  name: string;
  intro: string;
  senior?: boolean;
};

const SESSION_TYPES: SessionType[] = [
  {
    name: "Senior Session",
    intro:
      "I can't wait to photograph your senior! Pick the session length that fits, and add the book or a VHS tape if you'd like.",
    senior: true,
  },
  {
    name: "Family Session",
    intro:
      "Thank you for reaching out about your family session! Pick the session length that fits your crew, and add any extras below.",
  },
  {
    name: "Newborn Session",
    intro:
      "Congratulations on your little one! Pick the session length that fits, and add any extras below.",
  },
  {
    name: "Brand Session",
    intro:
      "I'm so glad you want photos for your business! Pick the session length that fits, and add any extras below.",
  },
  {
    name: "Christmas Session",
    intro:
      "Let's capture your family's holiday traditions! Pick the session length that fits, and add any extras below.",
  },
];

export function buildStudioProposalPresets(): ParsedProposalTemplate[] {
  return SESSION_TYPES.map((t) => ({
    name: t.name,
    intro: t.intro,
    packageSectionTitle: "Choose your session",
    addonsSectionTitle: "Optional add-ons",
    options: studioSessionOptions(),
    addons: studioAddons(),
    paymentSchedule: STUDIO_SESSION_SCHEDULE,
    automations: {
      ...STUDIO_AUTOMATIONS,
      // Seniors: mom is usually the main contact, so copy the senior too.
      questionnaireCopySecondContact: t.senior === true,
    },
    contractBody: null,
    questionnaireTemplate: t.senior ? SENIOR_QUESTIONNAIRE : STARTER_QUESTIONNAIRE,
    active: true,
  }));
}
