import type { Kind } from "../notes/model";
import type { Hint, HintNote } from "./glance";

export const stepModes = ["first", "followUp", "note"] as const;
export type StepMode = (typeof stepModes)[number];
export const stepDetails = {
  first: {
    field: "nextStep",
    kind: "NextStep",
    label: "İlk Adım:",
    editor: "İlk adım",
    action: "İlk adımı yaz",
    edit: "İlk adımı düzenle",
    tone: "primary",
    placeholder: "Başlamak için ilk küçük hareket",
  },
  followUp: {
    field: "followUpStep",
    kind: "FollowUpStep",
    label: "Sonraki Adım:",
    editor: "Sonraki adım",
    action: "Sonraki adımı yaz",
    edit: "Sonraki adımı düzenle",
    tone: "teal",
    placeholder: "Ardından yapacağın küçük hareket",
  },
  note: {
    field: "note",
    kind: "Task",
    label: "Not:",
    editor: "Not",
    action: "Not yapıştır",
    edit: "Notu düzenle",
    tone: "amber",
    placeholder: "Notu buraya yapıştır",
  },
} as const satisfies Record<
  StepMode,
  {
    field: keyof Hint;
    kind: Kind;
    label: string;
    editor: string;
    action: string;
    edit: string;
    tone: string;
    placeholder: string;
  }
>;
export const stepText = (text: string) => text.replace(/^Sıradaki küçük adım:\s*/i, "");
export const stepValue = (hint: Hint | undefined, mode: StepMode) => hint?.[stepDetails[mode].field];
export const stepAction = (hint: Hint | undefined, mode: StepMode) =>
  stepValue(hint, mode) ? stepDetails[mode].edit : stepDetails[mode].action;
/** `existing` varsa düzenleyici yeni not açmaz, aynı notu sürümüyle günceller. */
export type StepDraft = { prompt: StepMode; initialText: string; existing?: HintNote; clipboard?: Promise<string> };

/** Pano yalnız kullanıcının eylemi sırasında okunur. İzin yoksa boş düzenleyici açık kalır. */
export function stepDraft(prompt: StepMode, hint?: Hint): StepDraft {
  const existing = stepValue(hint, prompt) ?? undefined;
  const initialText = stepText(existing?.text ?? "");
  if (prompt !== "note" || initialText) return { prompt, initialText, existing };
  let clipboard: Promise<string>;
  try {
    clipboard = navigator.clipboard?.readText().catch(() => "") ?? Promise.resolve("");
  } catch {
    clipboard = Promise.resolve("");
  }
  return { prompt, initialText, clipboard };
}
