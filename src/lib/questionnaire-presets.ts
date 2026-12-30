import type { QuestionnaireQuestion } from "./questionnaire";

export type QuestionnairePreset = {
  id: string;
  name: string;
  questions: QuestionnaireQuestion[];
};

export const STARTER_QUESTIONNAIRE: QuestionnaireQuestion[] = [
  { id: "arrival", label: "Preferred arrival / start time", type: "text" },
  { id: "location", label: "Primary location / address", type: "textarea" },
  { id: "must_have", label: "Must-have shots or moments", type: "textarea" },
  { id: "avoid", label: "Anything to avoid?", type: "textarea" },
  { id: "contacts", label: "Day-of contact name and phone", type: "text" },
];

/**
 * Senior session questionnaire. Contact details are required; the getting-to-know-you
 * questions are optional so a half-finished form can still be sent in.
 * The choices on the last two pick-any / pick-one questions are a starting point to edit.
 */
export const SENIOR_QUESTIONNAIRE: QuestionnaireQuestion[] = [
  { id: "senior_name", label: "Senior Name", type: "text", required: true },
  { id: "senior_email", label: "Senior Email", type: "email", required: true },
  { id: "senior_birthday", label: "Senior Birthday", type: "date", required: false },
  { id: "contact_phone", label: "Contact Phone No", type: "tel", required: true },
  {
    id: "high_school",
    label: "What High School are you graduating from?",
    type: "text",
    required: true,
  },
  { id: "parent_name", label: "Parent/Guardian Name", type: "text", required: true },
  { id: "parent_email", label: "Parent/Guardian Email", type: "email", required: true },
  {
    id: "one_word",
    label:
      "If your best friend had to sum you up in one word (or a made-up one that really captures you), what would it be?",
    type: "text",
    required: false,
  },
  {
    id: "perfect_day_off",
    label:
      "Describe your perfect day off. No school, no responsibilities... just you. What's on the agenda?",
    type: "textarea",
    required: false,
  },
  {
    id: "after_graduation",
    label: "The dreaded question... What are you planning after graduation? 💀",
    type: "textarea",
    required: false,
  },
  {
    id: "magic_photo_booth",
    label:
      "You've got a magic photo booth for a day. You can take pictures anywhere in the world or any time in history... where are we heading?",
    type: "textarea",
    required: false,
  },
  {
    id: "favorite_songs",
    label: "All time top 3-5 favorite songs:",
    type: "textarea",
    required: false,
  },
  {
    id: "felt_confident",
    label:
      "Think back to the last time you felt super confident, what were you doing? (Dancing, deep in a hobby, accomplishing something amazing etc.)",
    type: "textarea",
    required: false,
  },
  {
    id: "movie_vibe",
    label:
      "If your session were a scene in a movie, what's the vibe? Think golden-hour coming-of-age film, moody black-and-white indie, bright and playful rom-com, or an epic adventure montage?",
    type: "textarea",
    required: false,
  },
  {
    id: "should_not_feel_like",
    label:
      "Fill in the blank: My photos should NOT feel like ______, but I DO want them to feel like ______.",
    type: "textarea",
    required: false,
  },
  {
    id: "desert_island",
    label:
      "You're stranded on a desert island, but you can bring one snack and one book, movie, or TV character. Who (or what) is making the cut?",
    type: "textarea",
    required: false,
  },
  {
    id: "dream_superpower",
    label:
      "What's your dream superpower? (But only the weirdly specific ones, like \"always find a parking spot.\")",
    type: "text",
    required: false,
  },
  {
    id: "biography_chapter",
    label:
      "Let's say I'm your future biographer (just roll with it). What's the chapter title for this moment in your life?",
    type: "text",
    required: false,
  },
  {
    id: "outfits",
    label:
      "Do you already have outfits picked out? If so, let me know what you're thinking. If not, don't worry it doesn't have to be figured out today.",
    type: "textarea",
    required: false,
  },
  {
    id: "props",
    label:
      "Any props, special items, or specific poses/looks you want in your photos? (Hobbies, instruments, sports gear, a car, pets, etc.)",
    type: "textarea",
    required: false,
  },
  {
    id: "who_is_coming",
    label:
      "Who will be coming with you to your session? Or would you like to include anyone else with your session? (fur babies welcome!)",
    type: "textarea",
    required: false,
  },
  {
    id: "display_photos",
    label: "How would you like to display and enjoy your photos in your home?",
    type: "checkboxes",
    options: ["Graduation Cards", "Wall Prints", "Album", "Digital Only", "Other"],
    required: false,
  },
  {
    id: "heard_about",
    label: "How did you hear about The Jessica Martin Photography & Films?",
    type: "select",
    options: ["Instagram", "Facebook", "Google", "A friend or family member", "Other"],
    required: false,
  },
  {
    id: "biggest_struggle",
    label: "What's the biggest struggle you faced recently and what made it difficult?",
    type: "textarea",
    required: false,
  },
  { id: "why_hire", label: "Why did you hire me?", type: "textarea", required: false },
  {
    id: "anything_else",
    label:
      "Is there anything else you would like to share or you think would be helpful for me to know before your session? Any special needs or requirements?",
    type: "textarea",
    required: false,
  },
];

export const QUESTIONNAIRE_PRESETS: readonly QuestionnairePreset[] = [
  { id: "senior", name: "Senior session questionnaire", questions: SENIOR_QUESTIONNAIRE },
  { id: "starter", name: "Starter questions", questions: STARTER_QUESTIONNAIRE },
];
