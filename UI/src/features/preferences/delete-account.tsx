"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Surface } from "../../components/ui/surface";
import { ApiError } from "../../lib/api/errors";
import { allowLocalLogout } from "../../lib/navigation/unsaved";
import { useSession } from "../auth/provider";
import { deleteAccountFailure, type DeleteFailure } from "./delete-account-model";

/** Hesabın kalıcı silinmesi. Onay penceresinde parola istenir; parolasız Google hesabı önce parola oluşturur. */
export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const [opener, setOpener] = useState<HTMLButtonElement | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="account-delete">
      <h3>Hesabı sil</h3>
      <p className="muted">
        Hesabın; görevlerin, planların, notların, rutinlerin, hatırlatmaların ve çalışma kayıtlarınla birlikte kalıcı
        olarak silinir. Bu işlem geri alınamaz.
      </p>
      {hasPassword ? (
        <button type="button" className="danger" onClick={event => setOpener(event.currentTarget)}>
          Hesabı sil
        </button>
      ) : (
        <p className="muted">
          Silme işlemi parolayla onaylanır. Önce yukarıdaki “Şifre oluştur” bölümünden bir parola belirle.
        </p>
      )}
      {opener && (
        <Surface
          title="Hesabın kalıcı olarak silinsin mi?"
          modal
          placement="confirm"
          initialFocus="field"
          closeDisabled={busy}
          onClose={() => {
            if (busy) return false;
            setOpener(null);
          }}
          returnTo={opener}
        >
          <DeleteAccountForm busy={busy} onBusy={setBusy} onCancel={() => setOpener(null)} />
        </Surface>
      )}
    </div>
  );
}

function DeleteAccountForm({
  busy,
  onBusy,
  onCancel,
}: {
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
}) {
  const { session } = useSession();
  const [shown, setShown] = useState(false);
  const [failure, setFailure] = useState<DeleteFailure | null>(null);
  const sending = useRef(false);
  const summary = useRef<HTMLParagraphElement>(null);
  const {
    register,
    handleSubmit,
    resetField,
    setFocus,
    formState: { errors },
  } = useForm<{ password: string }>({ defaultValues: { password: "" } });
  const blocked = !!failure && failure.next !== "retry";
  const passwordError = errors.password?.message ?? (failure?.field === "password" ? failure.message : undefined);
  useEffect(() => {
    // Alan gönderim sırasında kapalıdır; odak ancak yeniden açılınca verilebilir.
    if (busy || !failure) return;
    if (failure.field === "password") setFocus("password");
    else summary.current?.focus();
  }, [busy, failure, setFocus]);

  async function submit({ password }: { password: string }) {
    // Açık taslaklar hesapla birlikte gider; kullanıcıya silmeden önce sorulur.
    if (sending.current || blocked || !allowLocalLogout()) return;
    sending.current = true;
    setFailure(null);
    onBusy(true);
    try {
      // Başarıda oturum sağlayıcısı yerel verileri temizleyip giriş ekranına geçer.
      await session.deleteAccount(password);
    } catch (error) {
      // Biten oturumda veya hesap değişiminde bu pencere zaten kapanır.
      if (error instanceof ApiError && (error.kind === "identity-changed" || error.status === 401)) return;
      resetField("password");
      setShown(false);
      setFailure(deleteAccountFailure(error));
      sending.current = false;
      onBusy(false);
    }
  }

  return (
    <form
      className="account-delete-form"
      noValidate
      aria-busy={busy}
      onSubmit={event => {
        void handleSubmit(submit)(event);
      }}
    >
      <p id="delete-account-warning">
        <strong>Bu işlem geri alınamaz.</strong> Hesabın ve bütün verilerin silinir, tüm cihazlardaki oturumların
        kapanır.
      </p>
      <div className="form-field">
        <label htmlFor="delete-account-password">Parolan</label>
        <div className="password-control">
          <input
            id="delete-account-password"
            type={shown ? "text" : "password"}
            autoComplete="current-password"
            required
            disabled={busy || blocked}
            aria-invalid={!!passwordError}
            aria-describedby={passwordError ? "delete-account-password-error" : "delete-account-warning"}
            {...register("password", {
              required: "Onaylamak için parolanı gir.",
              onChange: () => {
                if (failure?.field === "password") setFailure(null);
              },
            })}
          />
          <button
            type="button"
            aria-label={shown ? "Parolayı gizle" : "Parolayı göster"}
            aria-pressed={shown}
            disabled={busy || blocked}
            onClick={() => setShown(value => !value)}
          >
            {shown ? "Gizle" : "Göster"}
          </button>
        </div>
        {passwordError && (
          <p id="delete-account-password-error" className="field-error" role="alert">
            {passwordError}
          </p>
        )}
      </div>
      {failure?.field === "form" && (
        <p ref={summary} tabIndex={-1} role="alert" className="form-error">
          {failure.message}
        </p>
      )}
      {failure?.next === "uncertain" && (
        <p>
          <Link href="/login" onClick={() => session.forget(session.getIdentity().epoch)}>
            Giriş ekranına dön
          </Link>
        </p>
      )}
      <div className="actions">
        <button type="submit" className="danger" disabled={busy || blocked}>
          {busy ? "Siliniyor…" : "Hesabımı kalıcı olarak sil"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel}>
          Vazgeç
        </button>
      </div>
    </form>
  );
}
