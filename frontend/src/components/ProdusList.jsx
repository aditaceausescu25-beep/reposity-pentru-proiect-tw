import { AnimatePresence, motion } from "framer-motion";
import ProdusCard from "./ProdusCard.jsx";
import { EASE_EXPO } from "../constants.js";
import styles from "./ProdusList.module.css";

export default function ProdusList({
  produse,
  onToggle,
  onDelete,
  favorite,
  onToggleFavorite,
  onAdaugaInCos,
  cos = [],
  compara = [],
  onToggleCompara,
  onQuickView,
  acum,
}) {
  if (produse.length === 0) {
    return (
      <motion.div
        className={`panel ${styles.emptyWrap}`}
        data-testid="empty"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_EXPO }}
      >
        <img
          src="/illustrations/empty-results.jpg"
          alt=""
          className={styles.emptyIllustration}
          loading="lazy"
        />
        <p className={styles.emptyTitle}>
          Nu am găsit niciun anunț pentru filtrele selectate.
        </p>
        <p className={styles.emptyHint}>
          Încearcă un alt termen de căutare sau comută categoria de mai sus.
        </p>
      </motion.div>
    );
  }

  return (
    <ul className={styles.list}>
      <AnimatePresence initial={false}>
        {produse.map((produs, index) => (
          <ProdusCard
            key={produs.id}
            index={index}
            produs={produs}
            onToggle={onToggle}
            onDelete={onDelete}
            isFavorite={favorite.includes(produs.id)}
            onToggleFavorite={onToggleFavorite}
            onAdaugaInCos={onAdaugaInCos}
            inCos={cos.some((item) => item.id === produs.id)}
            inCompara={compara.some((item) => item.id === produs.id)}
            onToggleCompara={onToggleCompara}
            onQuickView={onQuickView}
            acum={acum}
          />
        ))}
      </AnimatePresence>
    </ul>
  );
}
