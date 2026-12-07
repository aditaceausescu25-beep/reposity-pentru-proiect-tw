import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { IconArrowLeft } from "../components/Icons.jsx";
import { SPRING_SNAPPY } from "../constants.js";
import styles from "./NotFoundPage.module.css";

export default function NotFoundPage() {
  return (
    <motion.section
      className={`panel ${styles.box}`}
      data-testid="not-found"
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING_SNAPPY}
    >
      <img
        src="/illustrations/not-found.jpg"
        alt="Hartă cu locație negăsită"
        className={styles.illustration}
      />
      <span className={styles.code}>404</span>
      <h1>Pagina nu a fost găsită</h1>
      <p className="info">
        Adresa cerută nu există sau anunțul a fost mutat între timp.
      </p>
      <Link to="/produse" className={`btn ${styles.btnLink}`}>
        <IconArrowLeft size={15} />
        <span>Înapoi la anunțuri</span>
      </Link>
    </motion.section>
  );
}
