import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconClose } from "./Icons.jsx";
import styles from "./NotificationBell.module.css";

function IconBell({ size = 17 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 5.5 2 7 2 7H4.5s2-1.5 2-7Z" />
      <path d="M10 19.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

const TIP_META = {
  mesaj: { label: "Mesaj", tone: "accent" },
  oferta: { label: "Ofertă", tone: "accent" },
  schimb: { label: "Schimb", tone: "accent" },
  rezervare: { label: "Rezervare", tone: "sage" },
  comanda: { label: "Comandă", tone: "sage" },
  sistem: { label: "Notificare", tone: "neutral" },
};

function obtineMetaTip(tip) {
  const key = String(tip ?? "").toLowerCase();
  return TIP_META[key] || { label: tip || "Notificare", tone: "neutral" };
}

function esteCitita(notificare) {
  if (typeof notificare?.citita === "boolean") return notificare.citita;
  if (typeof notificare?.read === "boolean") return notificare.read;
  return false;
}

function formateazaTimpRelativ(dataInput, nowMs) {
  if (!dataInput) return "Recent";
  const ts =
    typeof dataInput === "number" ? dataInput : new Date(dataInput).getTime();
  if (Number.isNaN(ts)) return "Recent";

  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "Acum";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Acum ${diffMin} min`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? "Acum o oră" : `Acum ${diffHours} ore`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Ieri";
  if (diffDays < 7) return `Acum ${diffDays} zile`;

  return new Intl.DateTimeFormat("ro-RO", {
    day: "numeric",
    month: "short",
  }).format(new Date(ts));
}

export default function NotificationBell({
  notificari = [],
  onMarkRead,
  onMarkAllRead,
  onDelete,
}) {
  const [deschis, setDeschis] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const navigate = useNavigate();
  const panelId = useId();
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);

  const lista = Array.isArray(notificari) ? notificari : [];
  const unreadCount = lista.reduce(
    (acc, n) => (esteCitita(n) ? acc : acc + 1),
    0
  );
  const badgeText = unreadCount > 9 ? "9+" : String(unreadCount);

  useEffect(() => {
    if (!deschis) return undefined;

    function handleOutsideClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setDeschis(false);
      }
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setDeschis(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [deschis]);

  function handleToggle() {
    setNowMs(Date.now());
    setDeschis((prev) => !prev);
  }

  function handleNotificationClick(notificare) {
    if (onMarkRead && notificare?.id != null) {
      onMarkRead(notificare.id);
    }
    setDeschis(false);
    if (notificare?.link) {
      navigate(notificare.link);
    }
  }

  function handleDeleteClick(e, id) {
    e.stopPropagation();
    if (onDelete) {
      onDelete(id);
    }
  }

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${deschis ? styles.triggerOpen : ""}`}
        onClick={handleToggle}
        aria-expanded={deschis}
        aria-haspopup="dialog"
        aria-controls={deschis ? panelId : undefined}
        aria-label={
          unreadCount > 0
            ? `Notificări (${unreadCount} necitite)`
            : "Notificări"
        }
        title="Notificări"
      >
        <IconBell size={17} />
        {unreadCount > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {badgeText}
          </span>
        )}
      </button>

      {deschis && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Panou notificări"
          className={styles.dropdown}
          data-lenis-prevent
        >
          <div className={styles.dropdownHeader}>
            <div className={styles.headerLeft}>
              <h3 className={styles.headerTitle}>Notificări</h3>
              {unreadCount > 0 && (
                <span className={styles.unreadCountPill}>
                  {unreadCount} noi
                </span>
              )}
            </div>

            {unreadCount > 0 && onMarkAllRead && (
              <button
                type="button"
                className={styles.markAllBtn}
                onClick={onMarkAllRead}
              >
                Marchează tot citit
              </button>
            )}
          </div>

          {lista.length === 0 ? (
            <div className={styles.emptyState}>
              <span className={styles.emptyIconWrap} aria-hidden="true">
                <IconBell size={18} />
              </span>
              <p className={styles.emptyTitle}>Nu ai notificări noi</p>
              <p className={styles.emptySubtitle}>
                Vei vedea aici ofertele, rezervările și mesajele importante din
                Târg Local.
              </p>
            </div>
          ) : (
            <ul className={styles.list} aria-label="Lista de notificări">
              {lista.map((n) => {
                const citita = esteCitita(n);
                const tipMeta = obtineMetaTip(n.tip);
                const tagToneClass =
                  tipMeta.tone === "accent"
                    ? styles.typeAccent
                    : tipMeta.tone === "sage"
                      ? styles.typeSage
                      : "";
                const timp = formateazaTimpRelativ(
                  n.created_at ?? n.data ?? n.timestamp,
                  nowMs
                );

                return (
                  <li
                    key={n.id}
                    className={`${styles.itemRow} ${!citita ? styles.itemRowUnread : ""}`}
                  >
                    <button
                      type="button"
                      className={styles.itemButton}
                      onClick={() => handleNotificationClick(n)}
                    >
                      <div className={styles.itemTop}>
                        <span className={styles.typeWrap}>
                          {!citita && (
                            <span
                              className={styles.unreadDot}
                              aria-label="Necitită"
                            />
                          )}
                          <span className={`${styles.typeTag} ${tagToneClass}`}>
                            {tipMeta.label}
                          </span>
                        </span>
                        <span className={styles.timeText}>{timp}</span>
                      </div>

                      {n.titlu && (
                        <span className={styles.itemTitle}>{n.titlu}</span>
                      )}
                      {n.mesaj && (
                        <p className={styles.itemMessage}>{n.mesaj}</p>
                      )}
                    </button>

                    {onDelete && (
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        onClick={(e) => handleDeleteClick(e, n.id)}
                        aria-label={`Șterge notificarea ${n.titlu || ""}`}
                        title="Șterge notificarea"
                      >
                        <IconClose size={13} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
