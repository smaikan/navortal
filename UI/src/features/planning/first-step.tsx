"use client";
import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useSession } from "../auth/provider";
import { ApiError } from "../../lib/api/errors";
import { queryKeys } from "../../lib/api/query-client";
import { noteFailure, noteFields, readNote, textLimit } from "../notes/model";
import { useNotesCache } from "../notes/queries";
import { withHintNote, type Glance } from "./glance";
import { stepDetails, stepText, type StepDraft } from "./step-model";
import "./steps.css";

type EditorProps = { taskId: string; close: () => void } & StepDraft;

/** Sayaç yalnız sınıra yaklaşınca görünür; kısa adımlarda gürültü yapmaz. */
const counterFrom = Math.floor(textLimit * 0.9);
const numbers = new Intl.NumberFormat("tr-TR");

/** Tür değişince taslak, etiket ve pano okuması sıfırdan başlar. */
export function FirstStepEditor(props: EditorProps) {
  return <StepEditor key={`${props.taskId}:${props.prompt}`} {...props} />;
}

/** Adımlar ve görev notu aynı satır içi düzenleyiciyi paylaşır; kayıt hemen görünür, sonra sunucudan doğrulanır. */
function StepEditor({ taskId, prompt, close, initialText = "", existing, clipboard }: EditorProps) {
  const { session, state } = useSession();
  const client = useQueryClient();
  const notes = useNotesCache(false);
  const id = useId();
  const [text, setText] = useState(initialText);
  const [reading, setReading] = useState(!!clipboard);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const field = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const dirty = useRef(false);
  // Çakışmadan sonra özetten gelen güncel sürüm; ikinci kayıt onunla gider.
  const target = useRef(existing);
  const details = stepDetails[prompt];
  const multiline = prompt === "note";
  useEffect(() => {
    // Kapanınca odak, hâlâ sayfadaysa düzenleyiciyi açan düğmeye döner.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    field.current?.focus();
    return () => {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && opener?.isConnected) opener.focus();
    };
  }, []);
  useEffect(() => {
    let current = true;
    void clipboard?.then(value => {
      if (!current) return;
      setReading(false);
      if (!dirty.current && value) setText(value);
    });
    return () => {
      current = false;
    };
  }, [clipboard]);
  async function save() {
    if (busy) return;
    if (!text.trim()) {
      setFailure(`${details.editor} için kısa bir şey yaz.`);
      field.current?.focus();
      return;
    }
    let body;
    try {
      body = noteFields(details.kind, text, { taskId }, "", null);
    } catch (error) {
      setFailure((error as Error).message);
      field.current?.focus();
      return;
    }
    // Var olan not değişmediyse istek gitmez; değiştiyse aynı not güncellenir, yeni not birikmez.
    const base = target.current;
    if (base && body.text === stepText(base.text).trim()) {
      close();
      return;
    }
    setBusy(true);
    setFailure("");
    const glances = queryKeys.resource(state.user!.id, "plan-glance").slice(0, 3);
    try {
      const request = base
        ? session.api.mutation("/api/notes/{id}", "put", {
            path: { id: base.noteId },
            body: { version: base.version, text: body.text, dueAt: base.dueAt },
          })
        : session.api.mutation("/api/notes", "post", { body });
      const saved = readNote(await request.execute());
      if (base && saved.id !== base.noteId)
        throw new ApiError("protocol", "Not kimliği uyuşmuyor. Güncel notları kontrol et.");
      // Uçuştaki eski özet yeni kaydı ezmesin; etiket hemen görünür, ardından sunucudan yeniden okunur.
      await client.cancelQueries({ queryKey: glances });
      client.setQueriesData<Glance>({ queryKey: glances }, glance =>
        glance
          ? withHintNote(glance, taskId, details.field, {
              noteId: saved.id,
              text: saved.text,
              version: saved.version,
              dueAt: saved.dueAt,
            })
          : glance,
      );
      notes.changed();
      void client.invalidateQueries({ queryKey: glances });
      close();
    } catch (error) {
      // Not başka yerde değiştiyse taslak kalır; özet yenilenir, ikinci denemede güncel sürüm kullanılır.
      if (error instanceof ApiError && error.code === "version_conflict" && base) {
        await client.refetchQueries({ queryKey: glances }).catch(() => undefined);
        const fresh = client
          .getQueriesData<Glance>({ queryKey: glances })
          .map(([, glance]) => glance?.hints.find(h => h.taskId === taskId)?.[details.field])
          .find(note => note?.noteId === base.noteId);
        if (fresh) target.current = fresh;
      }
      setFailure(
        error instanceof ApiError && error.status === 400 && !error.code?.startsWith("note_")
          ? `${details.editor} kaydedilemedi; sunucu bu kaydı kabul etmedi. Sayfayı yenileyip yeniden dene.`
          : noteFailure(error),
      );
      field.current?.focus();
    } finally {
      setBusy(false);
    }
  }
  const hintId = `${id}-keys`,
    errorId = `${id}-error`,
    counterId = `${id}-count`;
  const counting = text.length >= counterFrom;
  const inputProps = {
    id: `${id}-field`,
    className: "step-editor-field",
    value: text,
    maxLength: textLimit,
    readOnly: busy,
    placeholder: reading && !text ? "Pano okunuyor…" : details.placeholder,
    "aria-invalid": failure ? true : undefined,
    "aria-describedby": [hintId, counting && counterId, failure && errorId].filter(Boolean).join(" "),
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      dirty.current = true;
      setText(event.target.value);
      if (failure) setFailure("");
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      // Not alanında Shift+Enter yeni satır açar; harf birleştirme sürerken Enter kaydetmez.
      if (event.key !== "Enter" || event.nativeEvent.isComposing || (multiline && event.shiftKey)) return;
      event.preventDefault();
      void save();
    },
  };
  return (
    <form
      className={`first-step-editor step-editor step-editor-${details.tone}`}
      aria-busy={busy || undefined}
      onSubmit={event => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <label className="step-editor-label" htmlFor={inputProps.id}>
        <ArrowRight aria-hidden="true" size={14} />
        {details.editor}
      </label>
      {multiline ? (
        <textarea
          ref={element => {
            field.current = element;
          }}
          rows={3}
          {...inputProps}
        />
      ) : (
        <input
          ref={element => {
            field.current = element;
          }}
          type="text"
          enterKeyHint="done"
          autoComplete="off"
          {...inputProps}
        />
      )}
      {failure && (
        <p id={errorId} role="alert" className="step-editor-error">
          {failure}
        </p>
      )}
      <div className="step-editor-foot">
        <span id={hintId} className="step-editor-keys">
          {multiline ? "Enter kaydeder · Shift+Enter yeni satır · Esc vazgeçer" : "Enter kaydeder · Esc vazgeçer"}
        </span>
        {counting && (
          <span id={counterId} className="step-editor-count" aria-live="polite">
            {numbers.format(text.length)} / {numbers.format(textLimit)}
          </span>
        )}
        <div className="step-editor-actions">
          <button type="button" className="step-editor-cancel" disabled={busy} onClick={close}>
            Vazgeç
          </button>
          <button type="submit" className="primary step-editor-save" disabled={busy || !text.trim()}>
            {busy ? "Kaydediliyor…" : "Kaydet"}
          </button>
        </div>
      </div>
    </form>
  );
}
