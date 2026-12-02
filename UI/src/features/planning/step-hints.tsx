import { Fragment, type ReactNode } from "react";
import { ArrowRight, ClipboardPaste, Pencil } from "lucide-react";
import type { Hint } from "./glance";
import { stepDetails, stepModes, stepText, stepValue, type StepMode } from "./step-model";
import "./steps.css";

export const stepIcons = { first: Pencil, followUp: ArrowRight, note: ClipboardPaste };

/** Aynı etiket ve tonlar listede, tek görevde ve işe dönüş kartında korunur. */
export function StepHint({
  mode,
  text,
  compact = false,
  edit,
}: {
  mode: StepMode;
  text: string;
  compact?: boolean;
  edit?: () => void;
}) {
  const details = stepDetails[mode];
  const Icon = ArrowRight;
  const value = stepText(text);
  return compact ? (
    <span className={`r2-chip step step-${details.tone}`} title={`${details.label} ${value}`}>
      <Icon aria-hidden="true" size={12} />
      <span>
        <span className="r2-chip-label">{details.label}</span> {value}
      </span>
    </span>
  ) : (
    <div className={`one-thing-step step-${details.tone}`}>
      <Icon aria-hidden="true" size={18} />
      <div>
        <span className="one-thing-step-label">{details.label}</span>
        <span>{value}</span>
      </div>
      {edit && (
        <button type="button" className="ghost icon" aria-label={details.edit} onClick={edit}>
          <Pencil aria-hidden="true" size={15} />
        </button>
      )}
    </div>
  );
}

/** Düzenlenen tür kendi yerinde düzenleyiciye dönüşür; diğer adımlar görünür kalır. */
export function StepHints({
  hint,
  compact = false,
  edit,
  editing,
}: {
  hint?: Hint;
  compact?: boolean;
  edit?: (mode: StepMode) => void;
  editing?: { mode: StepMode; editor: ReactNode };
}) {
  return (
    <>
      {stepModes.map(mode => {
        if (editing?.mode === mode) return <Fragment key={mode}>{editing.editor}</Fragment>;
        const value = stepValue(hint, mode);
        return value ? (
          <StepHint
            key={mode}
            mode={mode}
            text={value.text}
            compact={compact}
            edit={edit ? () => edit(mode) : undefined}
          />
        ) : null;
      })}
    </>
  );
}
