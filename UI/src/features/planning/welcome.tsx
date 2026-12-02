"use client";
import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { useSession } from "../auth/provider";
import { useTaskPicker } from "../tasks/picker";
import { useLocal, writeLocal } from "../../lib/local-preference";
import { useVisibleReadError } from "../work/coordinator";
import { isNewAccount } from "./new-account";
import { focusPlanAdd } from "./add-to-plan";
import "./styles.css";

/** Yeni hesapta ilk günü üç adımda kurduran karşılama. Görev varsa ikinci adım öne çıkar; "Şimdilik atla" kartı kalıcı gizler. */
export function Welcome({ date }: { date: string }) {
  const { state } = useSession();
  const [now] = useState(() => Date.now());
  const owner = state.user?.id ?? "";
  const key = `adhd.welcome.v1:${owner}`;
  const hidden = useLocal(key) === "1";
  if (hidden || !owner || !isNewAccount(state.user?.createdAt, now)) return null;
  return <WelcomeCard date={date} storageKey={key} />;
}

function WelcomeCard({ date, storageKey }: { date: string; storageKey: string }) {
  const query = useTaskPicker(date, "");
  const queryError = useVisibleReadError(query.isError, query.error);
  const first = query.data?.pages[0];
  // Seçici sorgusu beklenirken kartın yeri korunur; ilk ziyaretin sonradan aşağı kayması önlenir.
  const ready = !!first;
  const hasTasks = first ? Number(first.assigned.total) + Number(first.other.total) > 0 : false;
  const done = hasTasks ? 1 : 0;
  const steps = [
    { title: "İlk görevini ekle", hint: "Aklındaki bir işi yaz.", action: "Görev ekle" },
    { title: "Görevi bugüne planla", hint: "Bugün neye bakacağını bil.", action: "Bugüne ekle" },
    { title: "25 dakikalık bir odak başlat", hint: "Pomodoro ile ilk çalışmanı kaydet.", action: "" },
  ];
  return (
    <section className="r2-welcome" aria-labelledby="r2-welcome-title" aria-busy={!ready && !queryError}>
      <div>
        <h2 id="r2-welcome-title">Hoş geldin</h2>
        <p>Üç küçük adımla ilk gününü kur. İstediğin zaman atlayabilirsin.</p>
      </div>
      <div
        className="r2-welcome-progress"
        role="img"
        aria-label={ready ? `${done} / 3 adım tamam` : "İlk adımlar okunuyor"}
      >
        <span className="r2-welcome-track">
          <span style={{ width: `${(done / 3) * 100}%` }} />
        </span>
        <b>{ready ? done : "…"} / 3</b>
      </div>
      <ol className="r2-welcome-steps">
        {steps.map((step, index) => {
          const state = index < done ? "done" : index === done ? "current" : "next";
          return (
            <li
              key={step.title}
              className={`r2-welcome-step ${state}`}
              aria-current={state === "current" ? "step" : undefined}
            >
              <span className="r2-welcome-mark" aria-hidden="true">
                {state === "done" ? <Check size={16} /> : index + 1}
              </span>
              <span className="r2-welcome-text">
                <strong>{step.title}</strong>
                <span>{state === "done" ? "Tamamlandı" : step.hint}</span>
                {state === "current" && step.action && (
                  <button type="button" className="primary" disabled={!ready} onClick={focusPlanAdd}>
                    {step.action}
                  </button>
                )}
                {index === 2 && state !== "done" && (
                  <Link href="/focus" prefetch={false} className="r2-welcome-link">
                    Pomodoro’ya git
                  </Link>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {queryError && !ready && (
        <p role="status">
          İlk adımlar okunamadı.{" "}
          <button type="button" onClick={() => void query.refetch()}>
            Yeniden dene
          </button>
        </p>
      )}
      <button
        type="button"
        className="r2-quiet-link"
        onClick={() => {
          writeLocal(storageKey, "1");
        }}
      >
        Şimdilik atla
      </button>
    </section>
  );
}
