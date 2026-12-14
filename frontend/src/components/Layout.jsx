import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import { useAuth } from "../auth/AuthContext.jsx";
import ComparaBar from "./ComparaBar.jsx";
import CommandPalette from "./CommandPalette.jsx";
import NotificationBell from "./NotificationBell.jsx";
import SmoothScroll from "./SmoothScroll.jsx";
import {
  IconArrowRight,
  IconCart,
  IconCheck,
  IconMoon,
  IconSun,
} from "./Icons.jsx";
import { EASE_EXPO, SPRING_SNAPPY } from "../constants.js";
import styles from "./Layout.module.css";

const NAV_ITEMS = [
  { to: "/produse", label: "Explorează", end: true },
  { to: "/conversatii", label: "Conversații", end: false, isMessages: true },
  { to: "/cont", label: "Cont", end: false },
  { to: "/despre", label: "Despre", end: false },
];

function temaInitiala() {
  try {
    const salvata = localStorage.getItem("marketplace_tema");
    if (salvata === "dark" || salvata === "light") return salvata;
  } catch {
    // ignoră eroarea de storage
  }
  return "light";
}

export default function Layout({
  numarProduseCos = 0,
  numarNecititeConversatii = 0,
  notificareCos,
  onInchideNotificare,
  notificari = [],
  onMarkNotificareCitita,
  onMarkToateNotificarileCitite,
  onDeleteNotificare,
  compara = [],
  onScoateDinCompara,
  onGolesteCompara,
  onAdaugaInCos,
}) {
  const [tema, setTema] = useState(temaInitiala);
  const [paletaDeschisa, setPaletaDeschisa] = useState(false);
  const [esteDerulat, setEsteDerulat] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    function handleScroll() {
      setEsteDerulat(window.scrollY > 36);
    }
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    try {
      localStorage.setItem("marketplace_tema", tema);
    } catch {
      // ignoră eroarea de storage
    }
  }, [tema]);

  useEffect(() => {
    function handleShortcut(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletaDeschisa((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  function handleTema() {
    setTema((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const esteStart = location.pathname === "/";
  const esteWide =
    location.pathname === "/produse" ||
    location.pathname === "/cos" ||
    location.pathname === "/cont" ||
    location.pathname === "/despre";
  const areCompara = Boolean(user && !esteStart && compara.length > 0);
  const arataProgresGlobal = !esteStart && !location.pathname.startsWith("/produse/");

  return (
    <SmoothScroll>
      <div
        className={
          areCompara ? `${styles.shell} ${styles.shellWithCompare}` : styles.shell
        }
      >
        {arataProgresGlobal && (
          <div className={styles.scrollProgressTrack} aria-hidden="true">
            <motion.div
              className={styles.scrollProgressBar}
              style={{ scaleX: scrollScaleX }}
            />
          </div>
        )}

        <div className={styles.ambientBackdrop} aria-hidden="true">
          <span className={`${styles.orb} ${styles.orbOne}`} />
          <span className={`${styles.orb} ${styles.orbTwo}`} />
          <span className={`${styles.orb} ${styles.orbThree}`} />
        </div>

        <header
          className={
            esteStart
              ? `${styles.headerWrap} ${styles.hiddenOnStart}`
              : styles.headerWrap
          }
          aria-hidden={esteStart ? true : undefined}
          inert={esteStart || undefined}
        >
          <div
            className={
              esteDerulat
                ? `${styles.header} ${styles.headerScrolled}`
                : styles.header
            }
          >
          <Link to="/" className={styles.logo}>
            <span className={styles.logoMark}>
              <span className={styles.logoDot} />
            </span>
            <span className={styles.logoText}>
              <strong>Târg Local</strong>
              <small>economie circulară</small>
            </span>
          </Link>

          <div className={styles.headerRight}>
            <nav className={styles.nav} data-testid="nav" aria-label="Navigare principală">
            {user ? (
              <>
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      isActive ? `${styles.link} ${styles.active}` : styles.link
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="nav-active-pill"
                            className={styles.activePill}
                            transition={SPRING_SNAPPY}
                          />
                        )}
                        <span className={styles.linkLabel}>
                          {item.label}
                          {item.isMessages && numarNecititeConversatii > 0 && (
                            <span className={styles.navDotBadge}>
                              {numarNecititeConversatii}
                            </span>
                          )}
                        </span>
                      </>
                    )}
                  </NavLink>
                ))}

                <NavLink
                  to="/cos"
                  className={({ isActive }) =>
                    isActive
                      ? `${styles.cartLink} ${styles.cartLinkActive}`
                      : styles.cartLink
                  }
                >
                  <motion.span
                    key={notificareCos ? `cart-${notificareCos.id}` : "cart-idle"}
                    className={styles.cartIconWrap}
                    animate={
                      notificareCos
                        ? { rotate: [0, -18, 16, -8, 0], scale: [1, 1.22, 1] }
                        : {}
                    }
                    transition={{ duration: 0.5 }}
                  >
                    <IconCart size={16} />
                  </motion.span>
                  <span>Coș</span>
                  <motion.span
                    key={notificareCos ? notificareCos.id : numarProduseCos}
                    initial={{ scale: 0.65 }}
                    animate={{ scale: 1 }}
                    transition={SPRING_SNAPPY}
                    className={
                      numarProduseCos > 0
                        ? styles.cartCount
                        : styles.cartCountEmpty
                    }
                  >
                    {numarProduseCos}
                  </motion.span>
                </NavLink>

                <NotificationBell
                  notificari={notificari}
                  onMarkRead={onMarkNotificareCitita}
                  onMarkAllRead={onMarkToateNotificarileCitite}
                  onDelete={onDeleteNotificare}
                />

                <span className={styles.userBadge} title={user.email}>
                  {user.nume}
                </span>
                <button
                  type="button"
                  className={styles.logoutBtn}
                  onClick={handleLogout}
                  data-testid="logout"
                >
                  Ieșire
                </button>
              </>
            ) : (
              <>
                <NavLink
                  to="/despre"
                  className={({ isActive }) =>
                    isActive ? `${styles.link} ${styles.active}` : styles.link
                  }
                >
                  <span className={styles.linkLabel}>Despre</span>
                </NavLink>
                <NavLink
                  to="/login"
                  className={({ isActive }) =>
                    isActive ? `${styles.link} ${styles.active}` : styles.link
                  }
                >
                  <span className={styles.linkLabel}>Autentificare</span>
                </NavLink>
                <NavLink
                  to="/register"
                  className={({ isActive }) =>
                    isActive
                      ? `${styles.cartLink} ${styles.cartLinkActive}`
                      : styles.cartLink
                  }
                >
                  <span>Cont nou</span>
                </NavLink>
              </>
            )}
          </nav>
          </div>
        </div>
      </header>

      <CommandPalette
        deschis={paletaDeschisa}
        onInchide={() => setPaletaDeschisa(false)}
        tema={tema}
        onSchimbaTema={handleTema}
      />

      <AnimatePresence>
        {!esteStart && notificareCos && (
          <motion.div
            key={notificareCos.id}
            className={
              areCompara ? `${styles.toast} ${styles.toastRaised}` : styles.toast
            }
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            transition={SPRING_SNAPPY}
          >
            <div className={styles.toastText}>
              <strong>
                <IconCheck size={14} /> Adăugat în coș
              </strong>
              <span>{notificareCos.titlu}</span>
            </div>
            <Link
              to="/cos"
              className={styles.toastLink}
              onClick={onInchideNotificare}
            >
              <span>Vezi coșul</span>
              <IconArrowRight size={14} />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      <main
        className={
          esteStart
            ? styles.mainStart
            : esteWide
              ? styles.mainWide
              : styles.main
        }
      >
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: esteStart ? 0 : 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE_EXPO }}
        >
          <Outlet />
        </motion.div>
      </main>

      {Boolean(user && !esteStart) && (
        <ComparaBar
          compara={compara}
          onScoate={onScoateDinCompara}
          onGoleste={onGolesteCompara}
          onAdaugaInCos={onAdaugaInCos}
        />
      )}

      {!esteStart && (
        <footer className={styles.footerWrap}>
          <div className={styles.footer}>
            <div className={styles.footerBrand}>
              <span className={styles.footerDot} />
              <span>Târg Local • Schimb, donații și vânzări în comunitate</span>
            </div>
            <motion.button
              type="button"
              className={styles.themeBtn}
              onClick={handleTema}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.95 }}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={tema}
                  className={styles.themeIcon}
                  initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.22 }}
                >
                  {tema === "dark" ? <IconSun size={15} /> : <IconMoon size={15} />}
                </motion.span>
              </AnimatePresence>
              <span>{tema === "dark" ? "Temă luminoasă" : "Temă întunecată"}</span>
            </motion.button>
          </div>
        </footer>
      )}
    </div>
    </SmoothScroll>
  );
}
