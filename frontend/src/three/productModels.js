import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { applyImageMatchToObject } from "./imageMatcher.js";

// =============================================================================
// Paletă editorială de design industrial (Braun, Leica, Herman Miller, Muji)
// =============================================================================
const PALETA = {
  mineralClay: 0x9a4d36,
  mineralClaySoft: 0xb4735e,
  heritageOlive: 0x2e4a3d,
  sageMuted: 0x5c7566,
  bronze: 0xb6925c,
  bronzeDark: 0x8a6738,
  walnut: 0x4e3524,
  oak: 0xc29c6e,
  spruce: 0xddc196,
  obsidian: 0x201f1e,
  graphite: 0x2b2d31,
  aluminum: 0xd6d9de,
  stainless: 0xc8ccd2,
  gunmetal: 0x575c64,
  linen: 0xe6dfd3,
  ceramic: 0xf0ebe2,
  copper: 0xa86344,
  leatherSaddle: 0x5a3824,
  burgundyCloth: 0x3c2420,
  alabaster: 0xf6f3ed,
};

// =============================================================================
// Texturi PBR procedurale 512×512 / 256×256 partajate (`userData.shared = true`)
// =============================================================================
const TEX_CACHE = {};

function makeCanvasTexture(key, width, height, drawFn, opts = {}) {
  if (TEX_CACHE[key]) return TEX_CACHE[key];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.userData = { shared: true };
  tex.needsUpdate = true;
  TEX_CACHE[key] = tex;
  return tex;
}

function getWoodTextures(variant = "warm") {
  const palette =
    {
      light: {
        base: "#c6a276",
        grainA: "rgba(136, 98, 56, 0.22)",
        grainB: "rgba(98, 66, 34, 0.28)",
        highlight: "rgba(232, 208, 174, 0.16)",
        pore: "rgba(74, 48, 22, 0.22)",
      },
      warm: {
        base: "#8e623d",
        grainA: "rgba(68, 42, 22, 0.26)",
        grainB: "rgba(44, 24, 12, 0.34)",
        highlight: "rgba(182, 136, 92, 0.14)",
        pore: "rgba(32, 18, 8, 0.26)",
      },
      dark: {
        base: "#4e3524",
        grainA: "rgba(32, 20, 12, 0.3)",
        grainB: "rgba(20, 11, 6, 0.4)",
        highlight: "rgba(116, 84, 58, 0.16)",
        pore: "rgba(16, 9, 4, 0.32)",
      },
      spruce: {
        base: "#ddc196",
        grainA: "rgba(164, 126, 76, 0.2)",
        grainB: "rgba(128, 92, 48, 0.22)",
        highlight: "rgba(248, 232, 204, 0.2)",
        pore: "rgba(110, 76, 38, 0.16)",
      },
    }[variant] || {
      base: "#8e623d",
      grainA: "rgba(68, 42, 22, 0.26)",
      grainB: "rgba(44, 24, 12, 0.34)",
      highlight: "rgba(182, 136, 92, 0.14)",
      pore: "rgba(32, 18, 8, 0.26)",
    };

  const map = makeCanvasTexture(
    `wood-map-${variant}-v2`,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = palette.base;
      ctx.fillRect(0, 0, w, h);

      // Tonalitate subtilă de fibră organică longitudinală
      const bandCount = 140;
      for (let i = 0; i < bandCount; i++) {
        const y = (i / bandCount) * h;
        const amp = 2.2 + Math.sin(i * 0.21) * 1.8;
        ctx.strokeStyle =
          i % 7 === 0
            ? palette.highlight
            : i % 3 === 0
              ? palette.grainB
              : palette.grainA;
        ctx.lineWidth = i % 9 === 0 ? 1.8 : 0.95;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          w * 0.32,
          y + Math.sin(i * 0.37) * amp,
          w * 0.68,
          y - Math.cos(i * 0.29) * amp,
          w,
          y
        );
        ctx.stroke();
      }

      // Micro-pori fini de lemn natural (determinist, zero aleatoriu)
      ctx.fillStyle = palette.pore;
      for (let p = 0; p < 900; p++) {
        const px = (p * 137) % w;
        const py = (p * 71) % h;
        const pw = 5 + ((p * 19) % 14);
        ctx.fillRect(px, py, pw, 0.9);
      }
    },
    { repeat: [1, 1], anisotropy: 4 }
  );

  const bump = makeCanvasTexture(
    "wood-bump-shared-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 150; i++) {
        const y = (i / 150) * h;
        const amp = 1.8 + Math.sin(i * 0.22) * 1.6;
        ctx.strokeStyle = i % 2 === 0 ? "#9c9c9c" : "#646464";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          w * 0.34,
          y + Math.sin(i * 0.35) * amp,
          w * 0.66,
          y - Math.cos(i * 0.28) * amp,
          w,
          y
        );
        ctx.stroke();
      }
      ctx.fillStyle = "#4c4c4c";
      for (let p = 0; p < 700; p++) {
        const px = (p * 137) % w;
        const py = (p * 71) % h;
        ctx.fillRect(px, py, 6 + ((p * 13) % 10), 1);
      }
    },
    { linear: true, repeat: [1, 1] }
  );

  const roughnessMap = makeCanvasTexture(
    "wood-roughness-shared-v2",
    512,
    512,
    (ctx, w, h) => {
      // Fibră uleiată satinată (valori medii) vs pori deschiși mați (valori ridicate)
      ctx.fillStyle = "#a6a6a6";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        const y = (i / 140) * h;
        const amp = 1.9 + Math.sin(i * 0.22) * 1.5;
        ctx.strokeStyle = i % 3 === 0 ? "#8a8a8a" : "#bebebe";
        ctx.lineWidth = i % 6 === 0 ? 2.1 : 1.1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          w * 0.34,
          y + Math.sin(i * 0.35) * amp,
          w * 0.66,
          y - Math.cos(i * 0.28) * amp,
          w,
          y
        );
        ctx.stroke();
      }
      ctx.fillStyle = "#e0e0e0";
      for (let p = 0; p < 820; p++) {
        const px = (p * 137) % w;
        const py = (p * 71) % h;
        ctx.fillRect(px, py, 6 + ((p * 13) % 12), 1.1);
      }
    },
    { linear: true, repeat: [1, 1] }
  );

  return { map, bump, roughnessMap };
}

function getBrushedMetalBump() {
  return makeCanvasTexture(
    "brushed-metal-bump-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const y = (i / 420) * h;
        const shade = 114 + ((i * 29 + ((i * i) % 17)) % 28);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, y, w, 1);
      }
      // Micro-striuri anizotrope scurte pentru reflexii naturale de atelier
      for (let s = 0; s < 520; s++) {
        const x = (s * 83) % w;
        const y = (s * 47) % h;
        const len = 28 + ((s * 23) % 90);
        const shade = s % 2 === 0 ? 148 : 106;
        ctx.fillStyle = `rgba(${shade},${shade},${shade},0.45)`;
        ctx.fillRect(x, y, len, 0.85);
      }
    },
    { linear: true, repeat: [2, 2] }
  );
}

function getBrushedMetalRoughness() {
  return makeCanvasTexture(
    "brushed-metal-roughness-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#c8c8c8";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 380; i++) {
        const y = (i / 380) * h;
        const shade = 176 + ((i * 31 + ((i * i) % 19)) % 52);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, y, w, 1.2);
      }
      for (let s = 0; s < 420; s++) {
        const x = (s * 97) % w;
        const y = (s * 53) % h;
        const len = 34 + ((s * 29) % 110);
        const shade = s % 2 === 0 ? 160 : 236;
        ctx.fillStyle = `rgba(${shade},${shade},${shade},0.42)`;
        ctx.fillRect(x, y, len, 1);
      }
    },
    { linear: true, repeat: [2, 2] }
  );
}

function getFabricBump() {
  return makeCanvasTexture(
    "fabric-linen-bump-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#7e7e7e";
      ctx.fillRect(0, 0, w, h);
      // Țesătură fină tip in / twill (warp & weft)
      for (let y = 0; y < h; y += 2) {
        const v = 118 + ((y * 17) % 18);
        ctx.fillStyle = `rgba(${v},${v},${v},0.55)`;
        ctx.fillRect(0, y, w, 1);
      }
      for (let x = 0; x < w; x += 2) {
        const v = 116 + ((x * 23) % 20);
        ctx.fillStyle = `rgba(${v},${v},${v},0.48)`;
        ctx.fillRect(x, 0, 1, h);
      }
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          const diag = (x + y) % 8 === 0;
          ctx.fillStyle = diag ? "rgba(168,168,168,0.42)" : "rgba(92,92,92,0.36)";
          ctx.fillRect(x, y, 2, 1);
        }
      }
    },
    { linear: true, repeat: [5, 5] }
  );
}

function getFabricRoughness() {
  return makeCanvasTexture(
    "fabric-roughness-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#d8d8d8";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        const v = 202 + ((y * 13) % 34);
        ctx.fillStyle = `rgba(${v},${v},${v},0.6)`;
        ctx.fillRect(0, y, w, 1);
      }
      for (let x = 0; x < w; x += 2) {
        const v = 196 + ((x * 19) % 38);
        ctx.fillStyle = `rgba(${v},${v},${v},0.52)`;
        ctx.fillRect(x, 0, 1, h);
      }
    },
    { linear: true, repeat: [5, 5] }
  );
}

function getLeatherBump() {
  return makeCanvasTexture(
    "leather-grain-bump-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#767676";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2400; i++) {
        const x = (i * 67 + ((i * i) % 31)) % w;
        const y = (i * 113 + ((i * 19) % 29)) % h;
        const r = 1.2 + ((i * 7) % 18) * 0.08;
        const v = 114 + ((i * 37) % 38);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(68,68,68,0.22)";
      ctx.lineWidth = 0.8;
      for (let c = 0; c < 48; c++) {
        const y = (c / 48) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.35, y + 6, w * 0.65, y - 5, w, y + 2);
        ctx.stroke();
      }
    },
    { linear: true, repeat: [3, 3] }
  );
}

function getLeatherRoughness() {
  return makeCanvasTexture(
    "leather-roughness-v2",
    256,
    256,
    (ctx, w, h) => {
      // Cutele pielii mai mate, granulația ridicată ușor lustruită (patină)
      ctx.fillStyle = "#d4d4d4";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2000; i++) {
        const x = (i * 67 + ((i * i) % 31)) % w;
        const y = (i * 113 + ((i * 19) % 29)) % h;
        const r = 1.3 + ((i * 7) % 16) * 0.08;
        const v = 154 + ((i * 29) % 44);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(235,235,235,0.45)";
      ctx.lineWidth = 1.1;
      for (let c = 0; c < 42; c++) {
        const y = (c / 42) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.35, y + 6, w * 0.65, y - 5, w, y + 2);
        ctx.stroke();
      }
    },
    { linear: true, repeat: [3, 3] }
  );
}

function getCeramicGlazeBump() {
  return makeCanvasTexture(
    "ceramic-glaze-bump-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      // Urme ultra-fine de roata olarului și micro-ondulație de glazură arsă
      for (let y = 0; y < h; y += 3) {
        const v = 122 + Math.round(Math.sin(y * 0.16) * 9 + ((y * 13) % 7));
        ctx.fillStyle = `rgba(${v},${v},${v},0.48)`;
        ctx.fillRect(0, y, w, 2);
      }
      for (let i = 0; i < 950; i++) {
        const x = (i * 79 + ((i * i) % 29)) % w;
        const y = (i * 107 + ((i * 17) % 23)) % h;
        const v = 112 + ((i * 31) % 34);
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { linear: true, repeat: [2, 2] }
  );
}

function getTireTreadBump() {
  return makeCanvasTexture(
    "tire-tread-bump-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#484848";
      ctx.fillRect(0, 0, w, h);
      // Caneluri longitudinale centrale + blocuri chevron
      ctx.fillStyle = "#2e2e2e";
      ctx.fillRect(w * 0.44, 0, 10, h);
      ctx.fillRect(w * 0.56, 0, 10, h);

      ctx.fillStyle = "#c6c6c6";
      for (let y = 0; y < h; y += 16) {
        ctx.fillRect(10, y + 2, 84, 10);
        ctx.fillRect(w - 94, y + 6, 84, 10);
        ctx.fillRect(w * 0.48, y + 1, 14, 12);
      }
      ctx.strokeStyle = "#525252";
      ctx.lineWidth = 2;
      for (let y = -16; y < h + 16; y += 16) {
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(100, y + 12);
        ctx.moveTo(w - 8, y + 4);
        ctx.lineTo(w - 100, y + 16);
        ctx.stroke();
      }
    },
    { linear: true, repeat: [6, 2] }
  );
}

function getGripTapeBump() {
  return makeCanvasTexture(
    "griptape-bump-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#6e6e6e";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4800; i++) {
        const x = (i * 59 + ((i * 13) % 23)) % w;
        const y = (i * 101 + ((i * 7) % 19)) % h;
        const v = 68 + ((i * 31) % 118);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    },
    { linear: true, repeat: [3, 1] }
  );
}

function getBookCoverTexture() {
  return makeCanvasTexture(
    "book-cover-math-v2",
    512,
    640,
    (ctx, w, h) => {
      // Copertă editorială din pânză legătorie espresso-burgundy
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#462a25");
      grad.addColorStop(0.55, "#3a221e");
      grad.addColorStop(1, "#2d1a17");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Textură fină de pânză editorială
      for (let y = 0; y < h; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? "rgba(255,248,236,0.035)" : "rgba(0,0,0,0.04)";
        ctx.fillRect(0, y, w, 1);
      }
      for (let x = 0; x < w; x += 3) {
        ctx.fillStyle = x % 6 === 0 ? "rgba(255,248,236,0.025)" : "rgba(0,0,0,0.035)";
        ctx.fillRect(x, 0, 1, h);
      }

      // Nut vertical de legătorie lângă cotor
      ctx.fillStyle = "rgba(12, 6, 4, 0.34)";
      ctx.fillRect(24, 0, 6, h);
      ctx.fillStyle = "rgba(220, 186, 134, 0.14)";
      ctx.fillRect(30, 0, 2, h);

      // Chenar dublu fin în folie bronz-șampanie
      ctx.strokeStyle = "#c4a067";
      ctx.lineWidth = 3;
      ctx.strokeRect(48, 34, w - 82, h - 68);
      ctx.strokeStyle = "rgba(196, 160, 103, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(58, 44, w - 102, h - 88);

      const cx = (48 + (w - 34)) / 2;

      ctx.fillStyle = "#c4a067";
      ctx.textAlign = "center";
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText("COLECȚIA DE STUDIU • IX – XII", cx, 106);

      ctx.fillStyle = "#efe6d7";
      ctx.font = '600 34px Georgia, "Times New Roman", serif';
      ctx.fillText("CULEGERE DE", cx, 168);
      ctx.font = '700 44px Georgia, "Times New Roman", serif';
      ctx.fillText("MATEMATICĂ", cx, 224);

      // Linie fină separatoare
      ctx.strokeStyle = "rgba(196, 160, 103, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 86, 256);
      ctx.lineTo(cx + 86, 256);
      ctx.stroke();

      // Gravură geometrică minimalistă în bronz fin
      ctx.strokeStyle = "#c4a067";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, 396, 78, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(196, 160, 103, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, 396, 54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#e3cca0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, 318);
      ctx.lineTo(cx + 68, 435);
      ctx.lineTo(cx - 68, 435);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = "#c4a067";
      ctx.beginPath();
      ctx.arc(cx, 396, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(239, 230, 215, 0.72)";
      ctx.font = '500 15px Georgia, "Times New Roman", serif';
      ctx.fillText("EDIȚIE REVIZUITĂ  •  TÂRG LOCAL", cx, 558);
    },
    { anisotropy: 8 }
  );
}

function getPagesEdgeTexture() {
  return makeCanvasTexture("book-pages-edge-v2", 128, 256, (ctx, w, h) => {
    ctx.fillStyle = "#ece3d3";
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      const dark = x % 6 === 0;
      ctx.fillStyle = dark ? "rgba(120, 102, 78, 0.24)" : "rgba(255, 252, 245, 0.45)";
      ctx.fillRect(x, 0, 1, h);
    }
  });
}

function getMonitorScreenTexture() {
  return makeCanvasTexture(
    "monitor-screen-studio-v2",
    512,
    320,
    (ctx, w, h) => {
      // Interfață editorială tip Apple Studio Display / Pro Display XDR
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#141312");
      bg.addColorStop(0.6, "#181715");
      bg.addColorStop(1, "#1e1b18");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Halou ambiental cald ultra-discret
      const glow = ctx.createRadialGradient(410, 62, 10, 410, 62, 220);
      glow.addColorStop(0, "rgba(182, 146, 92, 0.18)");
      glow.addColorStop(1, "rgba(182, 146, 92, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Bară superioară minimalistă
      ctx.fillStyle = "rgba(255, 252, 246, 0.04)";
      ctx.fillRect(0, 0, w, 24);
      ctx.fillStyle = "rgba(244, 240, 232, 0.72)";
      ctx.font = '600 10px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText("STUDIO DISPLAY  •  P3 CALIBRATED", 18, 15);
      ctx.fillStyle = "rgba(182, 146, 92, 0.85)";
      ctx.textAlign = "right";
      ctx.fillText("10:42", w - 18, 15);
      ctx.textAlign = "left";

      // Panou principal editorial stânga
      ctx.fillStyle = "rgba(255, 255, 255, 0.032)";
      ctx.fillRect(22, 38, 304, 234);
      ctx.strokeStyle = "rgba(244, 240, 232, 0.09)";
      ctx.lineWidth = 1;
      ctx.strokeRect(22, 38, 304, 234);

      ctx.fillStyle = "#b6925c";
      ctx.font = '600 9px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText("ATELIER ANALIZĂ  •  CIRCULARITATE", 38, 60);

      ctx.fillStyle = "#f2ede4";
      ctx.font = '500 22px Georgia, serif';
      ctx.fillText("94.8%", 38, 92);
      ctx.fillStyle = "rgba(242, 237, 228, 0.48)";
      ctx.font = '500 10px system-ui, sans-serif';
      ctx.fillText("Eficiență cromatică & consum redus", 116, 90);

      // Grilă orizontală fină pentru grafic
      ctx.strokeStyle = "rgba(242, 237, 228, 0.06)";
      for (let r = 0; r < 4; r++) {
        const gy = 122 + r * 34;
        ctx.beginPath();
        ctx.moveTo(38, gy);
        ctx.lineTo(310, gy);
        ctx.stroke();
      }

      // Curbe elegante bronz & salvie
      ctx.strokeStyle = "#b6925c";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(38, 214);
      ctx.bezierCurveTo(96, 192, 134, 152, 184, 166);
      ctx.bezierCurveTo(232, 178, 264, 128, 310, 120);
      ctx.stroke();

      ctx.strokeStyle = "#5c8570";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(38, 226);
      ctx.bezierCurveTo(102, 218, 156, 190, 206, 196);
      ctx.bezierCurveTo(256, 202, 276, 164, 310, 154);
      ctx.stroke();

      // Punct de referință pe curbă
      ctx.fillStyle = "#f2ede4";
      ctx.beginPath();
      ctx.arc(310, 120, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Coloană dreaptă: 2 carduri tehnice minimale
      const drawCard = (y, label, value, sub, barPct, barColor) => {
        ctx.fillStyle = "rgba(255, 255, 255, 0.036)";
        ctx.fillRect(342, y, 148, 108);
        ctx.strokeStyle = "rgba(244, 240, 232, 0.09)";
        ctx.strokeRect(342, y, 148, 108);

        ctx.fillStyle = "rgba(242, 237, 228, 0.5)";
        ctx.font = '600 9px system-ui, sans-serif';
        ctx.fillText(label, 356, y + 24);

        ctx.fillStyle = "#f2ede4";
        ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(value, 356, y + 56);

        ctx.fillStyle = "rgba(242, 237, 228, 0.56)";
        ctx.font = '500 10px system-ui, sans-serif';
        ctx.fillText(sub, 356, y + 76);

        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(356, y + 90, 120, 4);
        ctx.fillStyle = barColor;
        ctx.fillRect(356, y + 90, 120 * barPct, 4);
      };

      drawCard(38, "PANOU IPS", "24\" FHD", "75Hz • Anti-Glare", 0.78, "#b6925c");
      drawCard(164, "CALIBRARE", "99% sRGB", "Delta E < 1.5", 0.92, "#5c8570");

      // Dock plutitor ultra-discret jos
      ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
      ctx.fillRect(192, h - 28, 128, 16);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i === 2 ? "#b6925c" : "rgba(242, 237, 228, 0.55)";
        ctx.fillRect(204 + i * 24, h - 24, 10, 8);
      }
    },
    { anisotropy: 8 }
  );
}

function getPressureGaugeTexture() {
  return makeCanvasTexture(
    "espresso-gauge-v2",
    256,
    256,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;

      // Cadran porțelan cald cu umbră interioară discretă
      const dialGrad = ctx.createRadialGradient(cx, cy - 12, 16, cx, cy, 120);
      dialGrad.addColorStop(0, "#f7f2e8");
      dialGrad.addColorStop(0.84, "#ece4d6");
      dialGrad.addColorStop(1, "#cfc6b6");
      ctx.fillStyle = dialGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 120, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#2b2724";
      ctx.lineWidth = 6;
      ctx.stroke();

      // Arc optim 8–10 bar în verde măsliniu discret
      ctx.strokeStyle = "#365943";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, 90, -Math.PI * 0.42, -Math.PI * 0.08);
      ctx.stroke();

      // Gradații fine de precizie (0–16 bar)
      for (let i = 0; i <= 32; i++) {
        const a = Math.PI * 0.75 + (i / 32) * Math.PI * 1.5;
        const isMajor = i % 4 === 0;
        const rIn = isMajor ? 72 : 82;
        const rOut = 98;
        ctx.strokeStyle = isMajor ? "#24201d" : "rgba(36, 32, 29, 0.55)";
        ctx.lineWidth = isMajor ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
        ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
        ctx.stroke();
      }

      // Micro-etichetă BAR
      ctx.fillStyle = "#3c352f";
      ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("BAR", cx, cy + 56);
      ctx.font = '600 13px Georgia, serif';
      ctx.fillStyle = "#6b6157";
      ctx.fillText("9.0", cx, cy - 38);

      // Ac fin tip ceas elvețian orientat exact pe 9 bar
      const needleA = -Math.PI * 0.25;
      ctx.strokeStyle = "#1c1917";
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(needleA) * 20, cy - Math.sin(needleA) * 20);
      ctx.lineTo(cx + Math.cos(needleA) * 76, cy + Math.sin(needleA) * 76);
      ctx.stroke();

      // Capac central bronz periat
      ctx.fillStyle = "#b6925c";
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2b2724";
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    },
    { anisotropy: 8 }
  );
}

function getScooterDisplayTexture() {
  return makeCanvasTexture(
    "scooter-display-oled-v2",
    256,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = "#121315";
      ctx.fillRect(0, 0, w, h);

      // Ramă discretă OLED
      ctx.strokeStyle = "rgba(182, 146, 92, 0.35)";
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      // Mod ECO / DRIVE sus
      ctx.fillStyle = "#b6925c";
      ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.fillText("DRIVE", 22, 36);

      // Indicator baterie 4 segmente dreapta sus
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i < 3 ? "#8db39d" : "rgba(255,255,255,0.16)";
        ctx.fillRect(162 + i * 18, 22, 13, 16);
      }

      // Viteză mare crisp: 22 km/h
      ctx.fillStyle = "#f4efe6";
      ctx.font = '700 72px "Space Grotesk", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("22", w / 2 - 22, 124);

      ctx.fillStyle = "rgba(244, 239, 230, 0.65)";
      ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.fillText("km/h", w / 2 + 26, 120);

      // Bară autonomie jos
      ctx.fillStyle = "rgba(244, 239, 230, 0.12)";
      ctx.fillRect(22, 152, w - 44, 10);
      ctx.fillStyle = "#b6925c";
      ctx.fillRect(22, 152, (w - 44) * 0.78, 10);
    },
    { anisotropy: 4 }
  );
}

function tagMat(mat, meta) {
  mat.userData = { ...(mat.userData || {}), ...meta };
  return mat;
}

function stdMat(color, roughness = 0.5, metalness = 0.12, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function physMat(color, roughness = 0.36, metalness = 0.1, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function woodMat(variant = "warm", extra = {}) {
  const { map, bump, roughnessMap } = getWoodTextures(variant);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map,
    bumpMap: bump,
    bumpScale: 0.012,
    roughnessMap,
    roughness: 0.72,
    metalness: 0.03,
    clearcoat: 0.18,
    clearcoatRoughness: 0.44,
    ...extra,
  });
  mat.userData = { isWood: true, nonMetallic: true };
  return mat;
}

function addMesh(
  parent,
  geometry,
  material,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  scale = [1, 1, 1]
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTubeBetween(parent, p1, p2, radius, mat, segs = 12) {
  const a = new THREE.Vector3(...p1);
  const b = new THREE.Vector3(...p2);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, len, segs),
    mat
  );
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// =============================================================================
// 1. BICICLETĂ — cadru oțel verde heritage, jante aluminiu periat, șa piele naturală
// =============================================================================
function buildBicicleta() {
  const g = new THREE.Group();
  const tireMat = stdMat(PALETA.obsidian, 0.88, 0.04, {
    bumpMap: getTireTreadBump(),
    bumpScale: 0.018,
  });
  const rimMat = physMat(PALETA.aluminum, 0.28, 0.9, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.004,
    roughnessMap: getBrushedMetalRoughness(),
    clearcoat: 0.25,
  });
  const frameMat = tagMat(
    physMat(PALETA.heritageOlive, 0.24, 0.38, {
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    }),
    { paintRole: "primary" }
  );
  const leatherMat = tagMat(
    physMat(PALETA.leatherSaddle, 0.68, 0.04, {
      bumpMap: getLeatherBump(),
      bumpScale: 0.008,
      roughnessMap: getLeatherRoughness(),
      sheen: 0.25,
    }),
    { paintRole: "secondary", nonMetallic: true }
  );
  const bronzeMat = physMat(PALETA.bronze, 0.28, 0.88, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const darkMat = stdMat(PALETA.graphite, 0.44, 0.35);

  const wheelXs = [-0.74, 0.74];
  for (const wx of wheelXs) {
    const wheel = new THREE.Group();
    wheel.position.set(wx, -0.32, 0);
    addMesh(wheel, new THREE.TorusGeometry(0.42, 0.058, 20, 44), tireMat);
    addMesh(wheel, new THREE.TorusGeometry(0.36, 0.022, 12, 40), rimMat);
    addMesh(wheel, new THREE.CylinderGeometry(0.048, 0.048, 0.105, 18), rimMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) {
      addMesh(
        wheel,
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.7, 6),
        rimMat,
        [0, 0, i % 2 === 0 ? 0.014 : -0.014],
        [0, 0, (i * Math.PI) / 12]
      );
    }
    // Disc de frână pe butuc + etrier
    addMesh(wheel, new THREE.CylinderGeometry(0.115, 0.115, 0.009, 26), rimMat, [0, 0, -0.044], [Math.PI / 2, 0, 0]);
    addMesh(wheel, new THREE.TorusGeometry(0.072, 0.008, 6, 20), darkMat, [0, 0, -0.046]);
    const caliperX = wx < 0 ? 0.088 : -0.088;
    addMesh(wheel, new RoundedBoxGeometry(0.064, 0.052, 0.036, 2, 0.008), darkMat, [caliperX, 0.082, -0.048], [0, 0, wx < 0 ? -0.55 : 0.55]);

    // Apărătoare metalică subțire în ton cu cadrul
    addMesh(
      wheel,
      new THREE.TorusGeometry(0.492, 0.02, 10, 28, Math.PI * 0.62),
      frameMat,
      [0, 0, 0],
      [0, 0, Math.PI * 0.2]
    );
    g.add(wheel);
  }

  const rearAxle = [-0.74, -0.32, 0];
  const bb = [-0.08, -0.32, 0];
  const seatCluster = [-0.26, 0.28, 0];
  const headTop = [0.48, 0.32, 0];
  const headBot = [0.54, 0.12, 0];
  const frontAxle = [0.74, -0.32, 0];

  addTubeBetween(g, bb, seatCluster, 0.026, frameMat);
  addTubeBetween(g, bb, headBot, 0.029, frameMat);
  addTubeBetween(g, seatCluster, headTop, 0.023, frameMat);
  addTubeBetween(g, headTop, headBot, 0.032, frameMat);

  // Mufe subțiri la îmbinările cadrului (bottom bracket, head tube & seat cluster)
  addMesh(g, new THREE.CylinderGeometry(0.037, 0.037, 0.092, 18), bronzeMat, bb, [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.037, 0.037, 0.03, 16), bronzeMat, [0.488, 0.295, 0], [0, 0, 0.29]);
  addMesh(g, new THREE.CylinderGeometry(0.038, 0.038, 0.03, 16), bronzeMat, [0.532, 0.145, 0], [0, 0, 0.29]);

  for (const dz of [-0.055, 0.055]) {
    addTubeBetween(g, seatCluster, [rearAxle[0], rearAxle[1], dz], 0.014, frameMat);
    addTubeBetween(g, [bb[0], bb[1], dz * 0.6], [rearAxle[0], rearAxle[1], dz], 0.015, frameMat);
    addTubeBetween(g, [headBot[0], headBot[1], dz * 0.5], [frontAxle[0], frontAxle[1], dz], 0.016, frameMat);
  }

  // Tijă șa, colier bronz + șa anatomică profilată ExtrudeGeometry cu 2 șine metalice
  addTubeBetween(g, seatCluster, [-0.32, 0.49, 0], 0.016, rimMat);
  addMesh(g, new THREE.CylinderGeometry(0.031, 0.031, 0.028, 16), bronzeMat, [-0.268, 0.285, 0], [0, 0, 0.28]);
  addMesh(g, new RoundedBoxGeometry(0.048, 0.032, 0.052, 2, 0.008), rimMat, [-0.32, 0.495, 0]);

  const saddleShape = new THREE.Shape();
  saddleShape.moveTo(-0.175, 0.014);
  saddleShape.bezierCurveTo(-0.17, 0.052, -0.095, 0.048, -0.02, 0.024);
  saddleShape.bezierCurveTo(0.055, 0.014, 0.13, 0.03, 0.165, 0.024);
  saddleShape.bezierCurveTo(0.172, 0.006, 0.125, -0.004, 0.04, 0.0);
  saddleShape.bezierCurveTo(-0.05, 0.002, -0.14, -0.008, -0.175, 0.014);
  const saddleGeo = new THREE.ExtrudeGeometry(saddleShape, {
    depth: 0.086,
    bevelEnabled: true,
    bevelSize: 0.022,
    bevelThickness: 0.024,
    bevelSegments: 4,
    curveSegments: 20,
  });
  saddleGeo.translate(0, 0, -0.043);
  addMesh(g, saddleGeo, leatherMat, [-0.325, 0.518, 0], [0, 0, -0.04]);

  // 2 șine metalice de șa + 3 nituri bronz
  for (const rz of [-0.032, 0.032]) {
    addTubeBetween(g, [-0.455, 0.525, rz], [-0.32, 0.494, rz * 0.72], 0.0055, rimMat, 8);
    addTubeBetween(g, [-0.32, 0.494, rz * 0.72], [-0.21, 0.518, rz * 0.5], 0.0055, rimMat, 8);
  }
  for (const rz of [-0.036, 0, 0.036]) {
    addMesh(g, new THREE.SphereGeometry(0.0075, 8, 8), bronzeMat, [-0.468, 0.556, rz]);
  }

  // Pipă aluminiu, ghidon ergonomic, manșoane din piele, sonerie bronz + cablu frână curbat
  addTubeBetween(g, headTop, [0.43, 0.56, 0], 0.018, rimMat);
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.34, 0.55, -0.32),
    new THREE.Vector3(0.42, 0.57, -0.14),
    new THREE.Vector3(0.43, 0.57, 0.0),
    new THREE.Vector3(0.42, 0.57, 0.14),
    new THREE.Vector3(0.34, 0.55, 0.32),
  ]);
  addMesh(g, new THREE.TubeGeometry(barCurve, 28, 0.014, 10, false), rimMat);
  addMesh(g, new THREE.CylinderGeometry(0.023, 0.023, 0.14, 14), leatherMat, [0.35, 0.555, 0.29], [Math.PI / 2, 0, -0.45]);
  addMesh(g, new THREE.CylinderGeometry(0.023, 0.023, 0.14, 14), leatherMat, [0.35, 0.555, -0.29], [Math.PI / 2, 0, 0.45]);
  addMesh(g, new THREE.SphereGeometry(0.032, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), bronzeMat, [0.42, 0.59, 0.11]);

  // Cablu frână curbat TubeGeometry de la ghidon la etrierul față
  const brakeCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.38, 0.545, 0.21),
    new THREE.Vector3(0.51, 0.44, 0.09),
    new THREE.Vector3(0.55, 0.22, -0.03),
    new THREE.Vector3(0.61, -0.02, -0.055),
    new THREE.Vector3(0.65, -0.23, -0.05),
  ]);
  addMesh(g, new THREE.TubeGeometry(brakeCableCurve, 26, 0.0055, 8, false), darkMat);

  // Far frontal clasic cromat cu lentilă caldă discretă
  addMesh(g, new THREE.CylinderGeometry(0.044, 0.034, 0.088, 18), rimMat, [0.57, 0.28, 0], [0, 0, Math.PI / 2 - 0.15]);
  addMesh(
    g,
    new THREE.SphereGeometry(0.04, 14, 14),
    stdMat(0xf7efe0, 0.14, 0.08, { emissive: 0xe6c792, emissiveIntensity: 0.35 }),
    [0.61, 0.28, 0]
  );

  // Foaie pedalier decupată (TorusGeometry + 5 brațe spider), lanț, brațe & pedale
  addMesh(g, new THREE.TorusGeometry(0.112, 0.013, 10, 32), rimMat, [-0.08, -0.32, 0.062]);
  addMesh(g, new THREE.TorusGeometry(0.086, 0.0065, 8, 24), bronzeMat, [-0.08, -0.32, 0.065]);
  addMesh(g, new THREE.CylinderGeometry(0.032, 0.032, 0.024, 16), rimMat, [-0.08, -0.32, 0.062], [Math.PI / 2, 0, 0]);
  for (let s = 0; s < 5; s++) {
    const a = (s * Math.PI * 2) / 5;
    addTubeBetween(
      g,
      [-0.08, -0.32, 0.062],
      [-0.08 + Math.cos(a) * 0.106, -0.32 + Math.sin(a) * 0.106, 0.062],
      0.009,
      rimMat,
      8
    );
  }
  addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.026, 18), darkMat, [-0.74, -0.32, 0.06], [Math.PI / 2, 0, 0]);
  addTubeBetween(g, [-0.08, -0.215, 0.062], [-0.74, -0.27, 0.06], 0.0085, darkMat, 6);
  addTubeBetween(g, [-0.08, -0.425, 0.062], [-0.74, -0.37, 0.06], 0.0085, darkMat, 6);
  addTubeBetween(g, [-0.08, -0.32, 0.08], [-0.08, -0.49, 0.08], 0.013, rimMat);
  addTubeBetween(g, [-0.08, -0.32, -0.08], [-0.08, -0.15, -0.08], 0.013, rimMat);
  addMesh(g, new RoundedBoxGeometry(0.115, 0.028, 0.075, 2, 0.008), darkMat, [-0.08, -0.49, 0.148]);
  addMesh(g, new RoundedBoxGeometry(0.115, 0.028, 0.075, 2, 0.008), darkMat, [-0.08, -0.15, -0.148]);

  // Cric discret
  addTubeBetween(g, [-0.14, -0.34, -0.05], [-0.28, -0.74, -0.14], 0.011, darkMat);

  return g;
}

// =============================================================================
// 2. CULEGERE / CARTE — ediție de legătorie din pânză espresso-burgundy & folie bronz
// =============================================================================
function buildCarte() {
  const g = new THREE.Group();
  const coverFrontMat = tagMat(
    physMat(0xffffff, 0.72, 0.04, {
      map: getBookCoverTexture(),
      bumpMap: getFabricBump(),
      bumpScale: 0.006,
      roughnessMap: getFabricRoughness(),
      sheen: 0.2,
    }),
    { photoSurface: true, nonMetallic: true }
  );
  const coverClothMat = tagMat(
    physMat(PALETA.burgundyCloth, 0.78, 0.04, {
      bumpMap: getFabricBump(),
      bumpScale: 0.007,
      roughnessMap: getFabricRoughness(),
      sheen: 0.25,
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const pageMat = stdMat(0xffffff, 0.86, 0.02, { map: getPagesEdgeTexture() });
  const bronzeMat = physMat(PALETA.bronze, 0.28, 0.88, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const ribbonMat = tagMat(
    physMat(PALETA.heritageOlive, 0.76, 0.04, {
      bumpMap: getFabricBump(),
      bumpScale: 0.005,
      roughnessMap: getFabricRoughness(),
      sheen: 0.3,
    }),
    { paintRole: "secondary", nonMetallic: true }
  );

  // Bloc pagini bumbac + coperți rigide în pânză
  addMesh(g, new RoundedBoxGeometry(1.16, 1.54, 0.215, 3, 0.014), pageMat, [0.03, 0, 0]);
  addMesh(g, new RoundedBoxGeometry(1.24, 1.64, 0.04, 3, 0.01), coverClothMat, [0, 0, 0.122]);
  addMesh(g, new THREE.PlaneGeometry(1.21, 1.61), coverFrontMat, [0.008, 0, 0.144]);
  addMesh(g, new RoundedBoxGeometry(1.24, 1.64, 0.04, 3, 0.01), coverClothMat, [0, 0, -0.122]);

  // Cotor rotunjit cu 4 nervuri de legătorie în bronz
  addMesh(
    g,
    new THREE.CylinderGeometry(0.144, 0.144, 1.64, 24, 1, false, Math.PI / 2, Math.PI),
    coverClothMat,
    [-0.6, 0, 0]
  );
  for (const ry of [-0.52, -0.18, 0.18, 0.52]) {
    addMesh(
      g,
      new THREE.TorusGeometry(0.145, 0.008, 8, 22, Math.PI),
      bronzeMat,
      [-0.6, ry, 0],
      [Math.PI / 2, 0, Math.PI / 2]
    );
  }

  // Semn de carte panglică curbată organic din mătase mată
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2, -0.74, 0.01),
    new THREE.Vector3(0.23, -0.84, 0.045),
    new THREE.Vector3(0.27, -0.94, 0.025),
    new THREE.Vector3(0.32, -1.03, 0.06),
  ]);
  const ribbonMesh = addMesh(
    g,
    new THREE.TubeGeometry(ribbonCurve, 18, 0.024, 8, false),
    ribbonMat,
    [0, 0, 0],
    [0, 0, 0],
    [1.35, 1, 0.24]
  );
  ribbonMesh.castShadow = true;

  // Volum secundar în pânză + stilou de atelier cu peniță bronz & clemă
  const book2 = new THREE.Group();
  book2.position.set(0.18, -0.62, -0.36);
  book2.rotation.set(0.1, -0.38, 0.04);
  addMesh(
    book2,
    new RoundedBoxGeometry(1.12, 0.21, 0.84, 3, 0.016),
    stdMat(PALETA.heritageOlive, 0.76, 0.04, {
      bumpMap: getFabricBump(),
      bumpScale: 0.006,
      roughnessMap: getFabricRoughness(),
    })
  );
  addMesh(book2, new THREE.BoxGeometry(1.04, 0.15, 0.78), pageMat, [0.04, 0, 0]);

  const pen = new THREE.Group();
  pen.position.set(0.1, 0.128, 0.12);
  pen.rotation.set(0, 0.22, 0);
  const penBodyMat = physMat(PALETA.obsidian, 0.24, 0.26, { clearcoat: 0.65 });
  // Corp stilou + secțiune grip conică + inel central bronz + clemă + peniță sculptată bronz
  addMesh(pen, new THREE.CylinderGeometry(0.022, 0.019, 0.64, 16), penBodyMat, [0.04, 0, 0], [0, 0, Math.PI / 2]);
  addMesh(pen, new THREE.CylinderGeometry(0.019, 0.012, 0.11, 14), penBodyMat, [-0.33, 0, 0], [0, 0, Math.PI / 2]);
  addMesh(pen, new THREE.CylinderGeometry(0.024, 0.024, 0.032, 16), bronzeMat, [0.02, 0, 0], [0, 0, Math.PI / 2]);
  addMesh(pen, new THREE.CylinderGeometry(0.02, 0.02, 0.014, 14), bronzeMat, [-0.28, 0, 0], [0, 0, Math.PI / 2]);
  addMesh(pen, new THREE.BoxGeometry(0.18, 0.007, 0.011), bronzeMat, [0.16, 0.024, 0]);
  // Peniță bronz profilată (con aplatizat cu tăietură fină)
  addMesh(pen, new THREE.ConeGeometry(0.015, 0.095, 10), bronzeMat, [-0.43, 0, 0], [0, 0, Math.PI / 2], [1, 1, 0.34]);
  book2.add(pen);
  g.add(book2);

  g.rotation.set(-0.14, 0.25, 0);
  return g;
}

// =============================================================================
// 3. MONITOR LCD — estetică Apple Studio Display din aluminiu frezat & sticlă neagră
// =============================================================================
function buildMonitor() {
  const g = new THREE.Group();
  const bezelMat = physMat(PALETA.obsidian, 0.16, 0.18, { clearcoat: 0.75, clearcoatRoughness: 0.1 });
  const aluminumMat = tagMat(
    physMat(PALETA.aluminum, 0.28, 0.88, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.0035,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "primary" }
  );
  const screenTex = getMonitorScreenTexture();
  const screenMat = tagMat(
    physMat(0xffffff, 0.08, 0.06, {
      map: screenTex,
      emissiveMap: screenTex,
      emissive: 0xfff8ee,
      emissiveIntensity: 0.4,
      clearcoat: 0.92,
      clearcoatRoughness: 0.06,
    }),
    { photoSurface: true, nonMetallic: true }
  );

  // Carcasă unibody subțire din aluminiu satinat + ramă frontală din sticlă neagră
  addMesh(g, new RoundedBoxGeometry(1.92, 1.19, 0.062, 4, 0.022), aluminumMat, [0, 0.26, -0.01]);
  addMesh(g, new RoundedBoxGeometry(1.89, 1.16, 0.024, 4, 0.014), bezelMat, [0, 0.26, 0.018]);
  // Panou spate discret de disipare + conectori
  addMesh(g, new RoundedBoxGeometry(1.24, 0.7, 0.032, 3, 0.018), aluminumMat, [0, 0.25, -0.048]);
  // Micro-lentilă webcam centrată pe rama superioară
  addMesh(g, new THREE.CylinderGeometry(0.013, 0.013, 0.006, 16), stdMat(0x111214, 0.2, 0.5), [0, 0.818, 0.03], [Math.PI / 2, 0, 0]);
  addMesh(
    g,
    new THREE.SphereGeometry(0.0065, 12, 12),
    physMat(0x1c2b3a, 0.06, 0.15, { clearcoat: 1, clearcoatRoughness: 0.04 }),
    [0, 0.818, 0.032]
  );
  // Micro-LED cald discret
  addMesh(
    g,
    new THREE.SphereGeometry(0.01, 10, 10),
    stdMat(PALETA.alabaster, 0.2, 0.1, { emissive: 0xf4e8d2, emissiveIntensity: 0.65 }),
    [0.84, -0.285, 0.031]
  );

  // Panou display editorial (marcat photoSurface = true)
  addMesh(g, new THREE.PlaneGeometry(1.81, 1.04), screenMat, [0, 0.275, 0.032]);

  // Balama tilt spate frezată + picior sculptural L din aluminiu anodizat + decupaj cablu
  addMesh(g, new RoundedBoxGeometry(0.28, 0.16, 0.056, 3, 0.014), aluminumMat, [0, 0.11, -0.068]);
  addMesh(g, new THREE.CylinderGeometry(0.028, 0.028, 0.24, 18), bezelMat, [0, 0.05, -0.095], [0, 0, Math.PI / 2]);
  addMesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.265, 16), aluminumMat, [0, 0.05, -0.095], [0, 0, Math.PI / 2]);
  addMesh(g, new RoundedBoxGeometry(0.24, 0.72, 0.036, 4, 0.012), aluminumMat, [0, -0.35, -0.088], [0.14, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.045, 0.008, 10, 20), bezelMat, [0, -0.48, -0.105]);
  addMesh(g, new RoundedBoxGeometry(0.76, 0.028, 0.56, 3, 0.01), aluminumMat, [0, -0.7, 0.02]);

  return g;
}

// =============================================================================
// 4. SET OALE INOX — oțel inoxidabil periat 3-ply, bază cupru satinat, capac sticlă
// =============================================================================
function buildOale() {
  const g = new THREE.Group();
  const inoxMat = physMat(PALETA.stainless, 0.25, 0.92, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.0035,
    roughnessMap: getBrushedMetalRoughness(),
    clearcoat: 0.3,
  });
  const copperMat = tagMat(
    physMat(PALETA.copper, 0.28, 0.88, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );
  const darkHandle = tagMat(physMat(PALETA.graphite, 0.46, 0.24), {
    paintRole: "primary",
  });
  const lidGlassMat = physMat(0xedf2f5, 0.06, 0.12, {
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  });

  const potProfile = [
    new THREE.Vector2(0.0, -0.36),
    new THREE.Vector2(0.49, -0.36),
    new THREE.Vector2(0.54, -0.31),
    new THREE.Vector2(0.56, 0.31),
    new THREE.Vector2(0.595, 0.35),
    new THREE.Vector2(0.54, 0.35),
    new THREE.Vector2(0.52, -0.3),
    new THREE.Vector2(0.0, -0.3),
  ];

  const pot1 = new THREE.Group();
  pot1.position.set(-0.24, -0.08, 0.08);
  addMesh(pot1, new THREE.LatheGeometry(potProfile, 40), inoxMat);
  addMesh(pot1, new THREE.CylinderGeometry(0.545, 0.51, 0.095, 36), copperMat, [0, -0.312, 0]);
  // Capac sticlă bombat perfect încastrat în inelul inox + orificiu abur + mâner arcuit
  addMesh(pot1, new THREE.TorusGeometry(0.568, 0.016, 12, 40), inoxMat, [0, 0.36, 0], [Math.PI / 2, 0, 0]);
  addMesh(pot1, new THREE.SphereGeometry(1.293, 36, 14, 0, Math.PI * 2, 0, 0.453), lidGlassMat, [0, -0.803, 0]);
  // Orificiu abur cu inel inox încastrat exact pe cupola capacului
  addMesh(pot1, new THREE.TorusGeometry(0.022, 0.0055, 8, 18), inoxMat, [0.24, 0.462, 0.14], [Math.PI / 2 + 0.11, 0, -0.19]);
  addMesh(pot1, new THREE.CircleGeometry(0.017, 14), stdMat(0x181a1c, 0.9, 0.1), [0.24, 0.461, 0.14], [-Math.PI / 2 + 0.11, 0, -0.19]);
  addMesh(pot1, new THREE.TorusGeometry(0.095, 0.018, 12, 22, Math.PI), inoxMat, [0, 0.495, 0]);
  addMesh(pot1, new THREE.CylinderGeometry(0.052, 0.052, 0.018, 18), inoxMat, [0, 0.494, 0]);

  for (const side of [-1, 1]) {
    addMesh(
      pot1,
      new THREE.TorusGeometry(0.132, 0.02, 12, 24, Math.PI),
      inoxMat,
      [side * 0.56, 0.15, 0],
      [0, 0, (-side * Math.PI) / 2]
    );
    addMesh(pot1, new THREE.BoxGeometry(0.028, 0.12, 0.1), inoxMat, [side * 0.56, 0.15, 0]);
    // Nituri inox pe plăcuțele mânerelor
    for (const rz of [-0.028, 0.028]) {
      addMesh(pot1, new THREE.SphereGeometry(0.011, 8, 8), inoxMat, [side * 0.575, 0.15, rz]);
    }
  }
  g.add(pot1);

  // Cratiță secundară GOALĂ PE INTERIOR (LatheGeometry) + nituri + coadă + lingură stejar
  const pot2 = new THREE.Group();
  pot2.position.set(0.58, -0.25, -0.22);
  const pot2Profile = [
    new THREE.Vector2(0.0, -0.21),
    new THREE.Vector2(0.325, -0.21),
    new THREE.Vector2(0.35, -0.175),
    new THREE.Vector2(0.368, 0.19),
    new THREE.Vector2(0.392, 0.215),
    new THREE.Vector2(0.352, 0.215),
    new THREE.Vector2(0.336, -0.17),
    new THREE.Vector2(0.0, -0.17),
  ];
  addMesh(pot2, new THREE.LatheGeometry(pot2Profile, 36), inoxMat);
  addMesh(pot2, new THREE.CylinderGeometry(0.354, 0.335, 0.072, 34), copperMat, [0, -0.174, 0]);
  // Plăcuță de prindere cu 2 nituri + coadă ergonomică
  addMesh(pot2, new RoundedBoxGeometry(0.036, 0.095, 0.088, 2, 0.008), inoxMat, [0.362, 0.08, 0]);
  for (const rz of [-0.024, 0.024]) {
    addMesh(pot2, new THREE.SphereGeometry(0.011, 8, 8), inoxMat, [0.382, 0.08, rz]);
  }
  addTubeBetween(pot2, [0.36, 0.08, 0], [0.88, 0.2, 0], 0.024, darkHandle);
  addMesh(pot2, new THREE.TorusGeometry(0.022, 0.007, 8, 16), inoxMat, [0.89, 0.205, 0], [Math.PI / 2, 0, 0]);

  const spoonMat = woodMat("light");
  addTubeBetween(pot2, [-0.06, -0.14, -0.02], [-0.22, 0.46, 0.1], 0.016, spoonMat);
  addMesh(pot2, new THREE.SphereGeometry(0.066, 16, 12), spoonMat, [-0.23, 0.5, 0.11], [0.3, 0, 0.3], [1, 1.35, 0.32]);
  g.add(pot2);

  return g;
}

// =============================================================================
// 5. ASPIRATOR VERTICAL — design industrial grafit anodizat, aluminiu & bronz
// =============================================================================
function buildAspirator() {
  const g = new THREE.Group();
  const accentMat = tagMat(
    physMat(PALETA.mineralClay, 0.32, 0.42, { clearcoat: 0.4 }),
    { paintRole: "primary" }
  );
  const bronzeMat = tagMat(
    physMat(PALETA.bronze, 0.28, 0.86, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );
  const tubeMat = physMat(PALETA.aluminum, 0.28, 0.88, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.004,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const darkMat = physMat(PALETA.graphite, 0.42, 0.26);
  const rubberMat = stdMat(PALETA.obsidian, 0.88, 0.04);
  const binMat = physMat(0xe5ecf0, 0.08, 0.08, {
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    clearcoat: 0.9,
  });

  // Cap motorizat profil jos cu perie rotativă & roți cauciucate
  addMesh(g, new RoundedBoxGeometry(0.76, 0.13, 0.44, 4, 0.038), darkMat, [0, -0.88, 0.12]);
  addMesh(g, new RoundedBoxGeometry(0.68, 0.055, 0.14, 3, 0.018), binMat, [0, -0.822, 0.235]);
  addMesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.64, 16), accentMat, [0, -0.86, 0.225], [0, 0, Math.PI / 2]);
  for (const rx of [-0.39, 0.39]) {
    addMesh(g, new THREE.CylinderGeometry(0.082, 0.082, 0.052, 20), rubberMat, [rx, -0.87, -0.05], [0, 0, Math.PI / 2]);
    addMesh(g, new THREE.CylinderGeometry(0.04, 0.04, 0.056, 16), bronzeMat, [rx, -0.87, -0.05], [0, 0, Math.PI / 2]);
  }

  // Articulație + tub aluminiu satinat + colier bronz de eliberare
  addMesh(g, new THREE.SphereGeometry(0.076, 16, 16), darkMat, [0, -0.78, -0.06]);
  addMesh(g, new THREE.CylinderGeometry(0.04, 0.04, 1.3, 20), tubeMat, [0, -0.18, 0.01], [0.14, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.07, 18), bronzeMat, [0, 0.34, 0.08], [0.14, 0, 0]);

  // Recipient policarbonat + coroană 6 cicloane interne + motor grafit
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0.04);
  head.rotation.x = 0.14;
  addMesh(head, new THREE.CylinderGeometry(0.148, 0.138, 0.44, 28), binMat, [0, -0.06, 0.12]);
  addMesh(head, new THREE.CylinderGeometry(0.056, 0.048, 0.36, 18), tubeMat, [0, -0.06, 0.12]);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    addMesh(
      head,
      new THREE.ConeGeometry(0.03, 0.14, 12),
      accentMat,
      [Math.cos(a) * 0.092, 0.16, 0.12 + Math.sin(a) * 0.092],
      [Math.PI, 0, 0]
    );
  }
  addMesh(head, new THREE.CylinderGeometry(0.142, 0.142, 0.34, 24), darkMat, [0, 0.18, -0.08], [Math.PI / 2, 0, 0]);
  addMesh(head, new THREE.CylinderGeometry(0.122, 0.122, 0.085, 22), bronzeMat, [0, 0.18, -0.27], [Math.PI / 2, 0, 0]);
  addMesh(head, new THREE.TorusGeometry(0.168, 0.03, 12, 26, Math.PI * 1.1), darkMat, [0, 0.02, -0.18], [0, Math.PI / 2, 0.15]);
  addMesh(head, new RoundedBoxGeometry(0.108, 0.136, 0.195, 3, 0.02), rubberMat, [0, -0.14, -0.22]);
  addMesh(head, new THREE.BoxGeometry(0.024, 0.075, 0.038), accentMat, [0, 0.03, -0.12], [0.3, 0, 0]);
  addMesh(
    head,
    new THREE.BoxGeometry(0.016, 0.055, 0.008),
    stdMat(PALETA.sageMuted, 0.24, 0.1, { emissive: 0x5c8570, emissiveIntensity: 0.55 }),
    [0.056, -0.14, -0.2]
  );
  g.add(head);

  return g;
}

// =============================================================================
// 6. CHITARĂ ACUSTICĂ — molid Sitka satinat, laterale nuc, rozetă bronz & fildeș
// =============================================================================
function buildChitara() {
  const g = new THREE.Group();
  const topWood = tagMat(
    woodMat("spruce", { roughness: 0.56, clearcoat: 0.52, clearcoatRoughness: 0.22 }),
    { paintRole: "primary" }
  );
  const sideWood = woodMat("dark", { roughness: 0.62, clearcoat: 0.42 });
  const neckWood = woodMat("dark", { roughness: 0.68, clearcoat: 0.2 });
  const fretboardMat = stdMat(0x231914, 0.62, 0.05);
  const pickGuardMat = tagMat(
    physMat(0x3a1c14, 0.18, 0.06, { clearcoat: 0.85 }),
    { paintRole: "secondary" }
  );
  const ivoryMat = stdMat(PALETA.ceramic, 0.36, 0.04);
  const bronzeMat = physMat(PALETA.bronze, 0.24, 0.9, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
    clearcoat: 0.25,
  });
  const stringMat = stdMat(PALETA.aluminum, 0.2, 0.92);

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(0, -0.94);
  bodyShape.bezierCurveTo(0.56, -0.94, 0.58, -0.34, 0.26, -0.18);
  bodyShape.bezierCurveTo(0.2, -0.14, 0.22, -0.02, 0.34, 0.08);
  bodyShape.bezierCurveTo(0.46, 0.2, 0.4, 0.46, 0, 0.46);
  bodyShape.bezierCurveTo(-0.4, 0.46, -0.46, 0.2, -0.34, 0.08);
  bodyShape.bezierCurveTo(-0.22, -0.02, -0.2, -0.14, -0.26, -0.18);
  bodyShape.bezierCurveTo(-0.58, -0.34, -0.56, -0.94, 0, -0.94);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 4,
    curveSegments: 28,
  });
  bodyGeo.translate(0, 0, -0.11);
  addMesh(g, bodyGeo, [topWood, sideWood]);

  // Orificiu de rezonanță + rozetă dublă bronz & fildeș
  addMesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.02, 32), stdMat(0x160f0b, 0.96, 0.02), [0, 0.06, 0.123], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.16, 0.01, 8, 32), bronzeMat, [0, 0.06, 0.134]);
  addMesh(g, new THREE.TorusGeometry(0.184, 0.0055, 8, 32), ivoryMat, [0, 0.06, 0.134]);

  const pgShape = new THREE.Shape();
  pgShape.moveTo(0.16, 0.02);
  pgShape.bezierCurveTo(0.32, -0.05, 0.36, -0.28, 0.22, -0.4);
  pgShape.bezierCurveTo(0.14, -0.3, 0.18, -0.16, 0.14, -0.04);
  const pgGeo = new THREE.ExtrudeGeometry(pgShape, { depth: 0.007, bevelEnabled: false });
  addMesh(g, pgGeo, pickGuardMat, [0, 0, 0.131]);

  // Cordar din abanos + saddle fildeș + 6 pini
  addMesh(g, new RoundedBoxGeometry(0.34, 0.084, 0.03, 2, 0.008), fretboardMat, [0, -0.48, 0.14]);
  addMesh(g, new THREE.BoxGeometry(0.18, 0.012, 0.016), ivoryMat, [0, -0.46, 0.158]);
  for (let i = 0; i < 6; i++) {
    addMesh(g, new THREE.SphereGeometry(0.0085, 8, 8), ivoryMat, [-0.06 + i * 0.024, -0.5, 0.158]);
  }

  // Gât conic (mai lat la corp, îngust spre prăguș) + călcâi sculptat la corp
  const neckShape = new THREE.Shape();
  neckShape.moveTo(-0.072, 0.36);
  neckShape.lineTo(0.072, 0.36);
  neckShape.lineTo(0.055, 1.365);
  neckShape.lineTo(-0.055, 1.365);
  neckShape.closePath();
  const neckGeo = new THREE.ExtrudeGeometry(neckShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.012,
    bevelSegments: 3,
  });
  addMesh(g, neckGeo, neckWood, [0, 0, 0.048]);

  // Călcâi sculptat al gâtului integrat pe spatele corpului
  addMesh(g, new THREE.CylinderGeometry(0.052, 0.072, 0.19, 18), neckWood, [0, 0.43, -0.02], [Math.PI / 2 - 0.18, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.048, 0.048, 0.014, 16), ivoryMat, [0, 0.45, -0.112], [Math.PI / 2, 0, 0]);

  // Tastieră conică + prăguș fildeș + 14 taste din nichel & marcaje sidef
  const fbShape = new THREE.Shape();
  fbShape.moveTo(-0.071, 0.2);
  fbShape.lineTo(0.071, 0.2);
  fbShape.lineTo(0.055, 1.365);
  fbShape.lineTo(-0.055, 1.365);
  fbShape.closePath();
  const fbGeo = new THREE.ExtrudeGeometry(fbShape, { depth: 0.018, bevelEnabled: false });
  addMesh(g, fbGeo, fretboardMat, [0, 0, 0.098]);
  addMesh(g, new THREE.BoxGeometry(0.114, 0.016, 0.022), ivoryMat, [0, 1.365, 0.11]);

  for (let f = 0; f < 14; f++) {
    const fy = 0.28 + f * 0.075;
    const t = (fy - 0.2) / 1.165;
    const fretW = 0.14 - t * 0.03;
    addMesh(g, new THREE.BoxGeometry(fretW, 0.0055, 0.008), stringMat, [0, fy, 0.118]);
    if (f === 3 || f === 6 || f === 9 || f === 11) {
      addMesh(g, new THREE.CylinderGeometry(0.0095, 0.0095, 0.004, 10), ivoryMat, [0, fy + 0.038, 0.117], [Math.PI / 2, 0, 0]);
    }
  }

  // Headstock profilat clasic + 6 posturi metalice frontale + cheițe bronz
  const hsShape = new THREE.Shape();
  hsShape.moveTo(-0.056, 0);
  hsShape.lineTo(0.056, 0);
  hsShape.quadraticCurveTo(0.096, 0.14, 0.104, 0.34);
  hsShape.quadraticCurveTo(0, 0.365, -0.104, 0.34);
  hsShape.quadraticCurveTo(-0.096, 0.14, -0.056, 0);
  const hsGeo = new THREE.ExtrudeGeometry(hsShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelSize: 0.006,
    bevelThickness: 0.006,
    bevelSegments: 2,
  });
  const hsAnchorY = 1.365;
  const hsAnchorZ = 0.068;
  const hsTilt = -0.18;
  const headGroup = new THREE.Group();
  headGroup.position.set(0, hsAnchorY, hsAnchorZ);
  headGroup.rotation.x = hsTilt;
  addMesh(headGroup, hsGeo, neckWood, [0, 0, 0]);

  // 6 posturi metalice + cheițe acordaj bronz
  const postWorldTips = [];
  for (let row = 0; row < 3; row++) {
    const ly = 0.075 + row * 0.092;
    for (const side of [-1, 1]) {
      const lx = side * 0.054;
      // Post metalic frontal + bucșă bronz
      addMesh(headGroup, new THREE.CylinderGeometry(0.0085, 0.0085, 0.044, 12), stringMat, [lx, ly, 0.036], [Math.PI / 2, 0, 0]);
      addMesh(headGroup, new THREE.CylinderGeometry(0.015, 0.015, 0.008, 12), bronzeMat, [lx, ly, 0.041], [Math.PI / 2, 0, 0]);
      // Ax și buton acordaj lateral
      addMesh(headGroup, new THREE.CylinderGeometry(0.01, 0.01, 0.095, 10), bronzeMat, [side * 0.105, ly, 0.014], [0, 0, Math.PI / 2]);
      addMesh(headGroup, new RoundedBoxGeometry(0.036, 0.048, 0.015, 2, 0.005), bronzeMat, [side * 0.155, ly, 0.014]);

      // Coordonate exacte în spațiul chitarei pentru convergența corzilor
      const lz = 0.052;
      const wy = hsAnchorY + ly * Math.cos(hsTilt) - lz * Math.sin(hsTilt);
      const wz = hsAnchorZ + ly * Math.sin(hsTilt) + lz * Math.cos(hsTilt);
      postWorldTips.push({ side, row, pos: [lx, wy, wz] });
    }
  }
  g.add(headGroup);

  // 6 corzi: segment principal bridge -> prăguș + segment convergent prăguș -> post acordaj
  const stringTargets = [
    postWorldTips.find((p) => p.side === -1 && p.row === 0).pos,
    postWorldTips.find((p) => p.side === -1 && p.row === 1).pos,
    postWorldTips.find((p) => p.side === -1 && p.row === 2).pos,
    postWorldTips.find((p) => p.side === 1 && p.row === 2).pos,
    postWorldTips.find((p) => p.side === 1 && p.row === 1).pos,
    postWorldTips.find((p) => p.side === 1 && p.row === 0).pos,
  ];
  for (let i = 0; i < 6; i++) {
    const bridgePos = [-0.06 + i * 0.024, -0.46, 0.166];
    const nutPos = [-0.044 + i * 0.0176, 1.365, 0.123];
    const r = 0.0034 - i * 0.00025;
    addTubeBetween(g, bridgePos, nutPos, r, stringMat, 6);
    addTubeBetween(g, nutPos, stringTargets[i], r, stringMat, 6);
  }

  // 2 strap pins din bronz (baza corpului + călcâiul gâtului)
  addMesh(g, new THREE.CylinderGeometry(0.018, 0.013, 0.028, 14), bronzeMat, [0, -0.972, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.016, 0.012, 0.026, 14), bronzeMat, [0.068, 0.42, -0.05], [0, 0, -Math.PI / 2]);

  g.rotation.set(0, 0, -0.18);
  return g;
}

// =============================================================================
// 7. PĂTUȚ BEBE — lemn de stejar uleiat scandinav, lenjerie din in natural & salvie
// =============================================================================
function buildPatut() {
  const g = new THREE.Group();
  const wood = tagMat(woodMat("light", { roughness: 0.66, clearcoat: 0.18 }), {
    paintRole: "primary",
  });
  const mattressMat = physMat(PALETA.linen, 0.9, 0.02, {
    bumpMap: getFabricBump(),
    bumpScale: 0.01,
    roughnessMap: getFabricRoughness(),
    sheen: 0.35,
  });
  const pillowMat = tagMat(
    physMat(PALETA.sageMuted, 0.88, 0.02, {
      bumpMap: getFabricBump(),
      bumpScale: 0.01,
      roughnessMap: getFabricRoughness(),
      sheen: 0.35,
    }),
    { paintRole: "secondary", nonMetallic: true }
  );
  const blanketMat = tagMat(
    physMat(PALETA.mineralClaySoft, 0.86, 0.02, {
      bumpMap: getFabricBump(),
      bumpScale: 0.012,
      roughnessMap: getFabricRoughness(),
      sheen: 0.4,
    }),
    { paintRole: "secondary", nonMetallic: true }
  );
  const metalForkMat = physMat(PALETA.gunmetal, 0.34, 0.82, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const casterMat = stdMat(PALETA.obsidian, 0.72, 0.15);

  // Somieră din stejar cu 9 șipci transversale + suporturi laterale sub saltea
  addMesh(g, new THREE.BoxGeometry(1.46, 0.032, 0.036), wood, [0, -0.292, 0.415]);
  addMesh(g, new THREE.BoxGeometry(1.46, 0.032, 0.036), wood, [0, -0.292, -0.415]);
  for (let s = -4; s <= 4; s++) {
    addMesh(g, new RoundedBoxGeometry(0.072, 0.022, 0.84, 2, 0.004), wood, [s * 0.16, -0.27, 0]);
  }

  // Saltea din in natural + pernă salvie
  addMesh(g, new RoundedBoxGeometry(1.44, 0.18, 0.86, 4, 0.048), mattressMat, [0, -0.165, 0]);
  addMesh(g, new RoundedBoxGeometry(0.36, 0.115, 0.56, 5, 0.048), pillowMat, [-0.46, -0.035, 0], [0, 0, -0.08]);

  // Pătură ușor curbată organic peste jumătatea inferioară a saltelei (ExtrudeGeometry)
  const blanketShape = new THREE.Shape();
  blanketShape.moveTo(-0.06, -0.055);
  blanketShape.quadraticCurveTo(0.28, 0.024, 0.68, -0.015);
  blanketShape.quadraticCurveTo(0.75, -0.025, 0.75, -0.11);
  blanketShape.lineTo(0.705, -0.11);
  blanketShape.quadraticCurveTo(0.705, -0.055, 0.66, -0.052);
  blanketShape.quadraticCurveTo(0.28, -0.018, -0.06, -0.09);
  blanketShape.closePath();
  const blanketGeo = new THREE.ExtrudeGeometry(blanketShape, {
    depth: 0.82,
    bevelEnabled: true,
    bevelSize: 0.014,
    bevelThickness: 0.016,
    bevelSegments: 3,
    curveSegments: 18,
  });
  blanketGeo.translate(0, 0, -0.41);
  addMesh(g, blanketGeo, blanketMat, [0, -0.025, 0]);
  // Margine îndoită din in natural
  addMesh(g, new RoundedBoxGeometry(0.16, 0.075, 0.84, 4, 0.028), mattressMat, [-0.08, -0.065, 0], [0, 0, 0.05]);

  // Stâlpi scandinavi teșiți (fără sfere!) + furci metalice pe roți
  const corners = [
    [-0.76, -0.46],
    [0.76, -0.46],
    [-0.76, 0.46],
    [0.76, 0.46],
  ];
  for (const [cx, cz] of corners) {
    addMesh(g, new RoundedBoxGeometry(0.082, 1.04, 0.082, 4, 0.022), wood, [cx, 0.01, cz]);
    // Capac teșit scandinav integrat discret
    addMesh(g, new RoundedBoxGeometry(0.074, 0.026, 0.074, 3, 0.01), wood, [cx, 0.532, cz]);
    // Furcă metalică + pivot + roată
    addMesh(g, new THREE.CylinderGeometry(0.016, 0.018, 0.036, 12), metalForkMat, [cx, -0.525, cz]);
    addMesh(g, new RoundedBoxGeometry(0.052, 0.016, 0.048, 2, 0.004), metalForkMat, [cx, -0.542, cz]);
    for (const fz of [-0.02, 0.02]) {
      addMesh(g, new THREE.BoxGeometry(0.026, 0.044, 0.008), metalForkMat, [cx, -0.562, cz + fz]);
    }
    addMesh(g, new THREE.CylinderGeometry(0.036, 0.036, 0.028, 16), casterMat, [cx, -0.578, cz], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.011, 0.011, 0.048, 10), metalForkMat, [cx, -0.578, cz], [Math.PI / 2, 0, 0]);
  }

  for (const ry of [0.46, -0.32]) {
    addMesh(g, new RoundedBoxGeometry(1.56, 0.072, 0.072, 3, 0.016), wood, [0, ry, 0.46]);
    addMesh(g, new RoundedBoxGeometry(1.56, 0.072, 0.072, 3, 0.016), wood, [0, ry, -0.46]);
    addMesh(g, new RoundedBoxGeometry(0.072, 0.072, 0.96, 3, 0.016), wood, [-0.76, ry, 0]);
    addMesh(g, new RoundedBoxGeometry(0.072, 0.072, 0.96, 3, 0.016), wood, [0.76, ry, 0]);
  }

  for (let i = -5; i <= 5; i++) {
    addMesh(g, new THREE.CylinderGeometry(0.016, 0.016, 0.74, 10), wood, [i * 0.125, 0.07, 0.46]);
    addMesh(g, new THREE.CylinderGeometry(0.016, 0.016, 0.74, 10), wood, [i * 0.125, 0.07, -0.46]);
  }
  for (let j = -2; j <= 2; j++) {
    addMesh(g, new THREE.CylinderGeometry(0.016, 0.016, 0.74, 10), wood, [-0.76, 0.07, j * 0.15]);
    addMesh(g, new THREE.CylinderGeometry(0.016, 0.016, 0.74, 10), wood, [0.76, 0.07, j * 0.15]);
  }

  return g;
}

// =============================================================================
// 8. ESPRESSOR CAFEA — estetică La Marzocco / Lelit din inox periat, nuc & manometru
// =============================================================================
function buildEspressor() {
  const g = new THREE.Group();
  const bodyMat = physMat(PALETA.graphite, 0.34, 0.38, { clearcoat: 0.25 });
  const rubberFootMat = stdMat(PALETA.obsidian, 0.92, 0.04);
  const chromeMat = physMat(PALETA.stainless, 0.22, 0.94, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
    clearcoat: 0.42,
  });
  const walnutHandleMat = woodMat("dark", { roughness: 0.56, clearcoat: 0.28 });
  const accentMat = tagMat(
    physMat(PALETA.mineralClay, 0.28, 0.34, {
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    }),
    { paintRole: "primary" }
  );
  const cupMat = tagMat(
    physMat(PALETA.ceramic, 0.24, 0.04, {
      bumpMap: getCeramicGlazeBump(),
      bumpScale: 0.004,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
    }),
    { paintRole: "secondary", nonMetallic: true }
  );
  const cremaMat = stdMat(0x7d4c26, 0.36, 0.05);
  const tankMat = physMat(0xe8eff2, 0.08, 0.06, {
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    clearcoat: 0.9,
  });
  const waterMat = physMat(0x9fb8c2, 0.08, 0.02, {
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  // 4 picioare anti-alunecare din cauciuc + bază grafit + grătar inox scurgere
  for (const [fx, fz] of [
    [-0.38, -0.4],
    [0.38, -0.4],
    [-0.38, 0.5],
    [0.38, 0.5],
  ]) {
    addMesh(g, new THREE.CylinderGeometry(0.052, 0.058, 0.055, 16), rubberFootMat, [fx, -0.72, fz]);
    addMesh(g, new THREE.CylinderGeometry(0.048, 0.048, 0.014, 16), chromeMat, [fx, -0.695, fz]);
  }
  addMesh(g, new RoundedBoxGeometry(0.96, 0.16, 1.12, 4, 0.032), bodyMat, [0, -0.62, 0.05]);
  addMesh(g, new RoundedBoxGeometry(0.84, 0.028, 0.48, 2, 0.008), chromeMat, [0, -0.535, 0.34]);
  for (let i = -4; i <= 4; i++) {
    addMesh(g, new THREE.BoxGeometry(0.018, 0.008, 0.4), bodyMat, [i * 0.085, -0.519, 0.34]);
  }

  // Turn inox periat + panouri laterale & coroană în culoarea principală (paintRole = "primary")
  addMesh(g, new RoundedBoxGeometry(0.86, 1.12, 0.64, 4, 0.036), chromeMat, [0, 0.0, -0.18]);
  addMesh(g, new RoundedBoxGeometry(0.9, 0.88, 0.56, 4, 0.03), accentMat, [0, -0.06, -0.18]);
  addMesh(g, new RoundedBoxGeometry(0.92, 0.38, 0.98, 4, 0.042), accentMat, [0, 0.46, 0.04]);

  // Balustradă perimetrală rectangulară inox pe top (încălzitor cești)
  const railY = 0.725;
  const railCorners = [
    [-0.38, -0.35],
    [0.38, -0.35],
    [-0.38, 0.38],
    [0.38, 0.38],
  ];
  for (const [rx, rz] of railCorners) {
    addMesh(g, new THREE.CylinderGeometry(0.012, 0.012, 0.088, 12), chromeMat, [rx, 0.684, rz]);
  }
  addTubeBetween(g, [-0.38, railY, -0.35], [0.38, railY, -0.35], 0.011, chromeMat, 10);
  addTubeBetween(g, [-0.38, railY, 0.38], [0.38, railY, 0.38], 0.011, chromeMat, 10);
  addTubeBetween(g, [-0.38, railY, -0.35], [-0.38, railY, 0.38], 0.011, chromeMat, 10);
  addTubeBetween(g, [0.38, railY, -0.35], [0.38, railY, 0.38], 0.011, chromeMat, 10);

  // Manometru de precizie 256×256 în ramă cromată
  addMesh(g, new THREE.CylinderGeometry(0.106, 0.106, 0.03, 28), chromeMat, [-0.22, 0.47, 0.53], [Math.PI / 2, 0, 0]);
  addMesh(
    g,
    new THREE.CircleGeometry(0.094, 28),
    stdMat(0xffffff, 0.24, 0.04, { map: getPressureGaugeTexture() }),
    [-0.22, 0.47, 0.548]
  );

  // Comutatoare toggle cromate industriale + rozetă striată abur laterală + indicator
  for (const [tx, tilt] of [
    [0.08, 0.28],
    [0.21, -0.22],
  ]) {
    addMesh(g, new THREE.CylinderGeometry(0.028, 0.032, 0.026, 6), chromeMat, [tx, 0.47, 0.53], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.0085, 0.013, 0.072, 12), chromeMat, [tx, 0.47 + tilt * 0.04, 0.568], [Math.PI / 2 - tilt, 0, 0]);
    addMesh(g, new THREE.SphereGeometry(0.014, 10, 10), chromeMat, [tx, 0.47 + tilt * 0.08, 0.598]);
  }
  addMesh(
    g,
    new THREE.SphereGeometry(0.014, 10, 10),
    stdMat(PALETA.alabaster, 0.2, 0.1, { emissive: 0xffe0a6, emissiveIntensity: 0.6 }),
    [0.34, 0.47, 0.535]
  );

  // Rozetă striată abur pe panoul lateral drept
  const steamKnob = new THREE.Group();
  steamKnob.position.set(0.49, 0.44, 0.22);
  addMesh(steamKnob, new THREE.CylinderGeometry(0.022, 0.022, 0.06, 14), chromeMat, [0, 0, 0], [0, 0, Math.PI / 2]);
  addMesh(steamKnob, new THREE.CylinderGeometry(0.062, 0.056, 0.05, 20), walnutHandleMat, [0.042, 0, 0], [0, 0, Math.PI / 2]);
  addMesh(steamKnob, new THREE.CylinderGeometry(0.026, 0.026, 0.054, 16), chromeMat, [0.044, 0, 0], [0, 0, Math.PI / 2]);
  for (let k = 0; k < 8; k++) {
    const ka = (k * Math.PI * 2) / 8;
    addMesh(
      steamKnob,
      new THREE.BoxGeometry(0.042, 0.012, 0.012),
      walnutHandleMat,
      [0.042, Math.cos(ka) * 0.061, Math.sin(ka) * 0.061],
      [ka, 0, 0]
    );
  }
  g.add(steamKnob);

  // Grup extracție + portafiltru cu guler inox & mâner strunjit LatheGeometry din nuc
  addMesh(g, new THREE.CylinderGeometry(0.158, 0.144, 0.16, 28), chromeMat, [0, 0.2, 0.34]);
  addMesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.088, 10), chromeMat, [-0.048, 0.09, 0.34]);
  addMesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.088, 10), chromeMat, [0.048, 0.09, 0.34]);

  const pfGroup = new THREE.Group();
  pfGroup.position.set(0.05, 0.185, 0.44);
  pfGroup.rotation.set(Math.PI / 2 + 0.18, 0.38, 0);
  // Guler metalic cromat între coș și mâner
  addMesh(pfGroup, new THREE.CylinderGeometry(0.026, 0.032, 0.075, 18), chromeMat, [0, 0.035, 0]);
  // Mâner strunjit ergonomic LatheGeometry din nuc afumat
  const pfProfile = [
    new THREE.Vector2(0.0, 0.07),
    new THREE.Vector2(0.025, 0.07),
    new THREE.Vector2(0.023, 0.13),
    new THREE.Vector2(0.034, 0.25),
    new THREE.Vector2(0.041, 0.35),
    new THREE.Vector2(0.034, 0.41),
    new THREE.Vector2(0.018, 0.43),
    new THREE.Vector2(0.0, 0.432),
  ];
  addMesh(pfGroup, new THREE.LatheGeometry(pfProfile, 24), walnutHandleMat);
  addMesh(pfGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.012, 16), chromeMat, [0, 0.43, 0]);
  g.add(pfGroup);

  // Țeavă de abur cu vârf conic profesional
  const steamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.34, 0.28, 0.24),
    new THREE.Vector3(0.4, 0.06, 0.32),
    new THREE.Vector3(0.36, -0.22, 0.36),
  ]);
  addMesh(g, new THREE.TubeGeometry(steamCurve, 18, 0.013, 10, false), chromeMat);
  addMesh(g, new THREE.CylinderGeometry(0.018, 0.01, 0.048, 14), chromeMat, [0.357, -0.242, 0.362], [0.12, 0, -0.14]);

  // Rezervor posterior transparent + nivel apă
  addMesh(g, new RoundedBoxGeometry(0.68, 0.78, 0.28, 3, 0.028), tankMat, [0, 0.04, -0.58]);
  addMesh(g, new THREE.BoxGeometry(0.62, 0.52, 0.22), waterMat, [0, -0.06, -0.58]);

  // Ceașcă ceramică glazurată & farfurioară cu cremă de espresso
  addMesh(g, new THREE.CylinderGeometry(0.24, 0.18, 0.026, 28), cupMat, [0, -0.5, 0.34]);
  const cupProfile = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.155, 0.1),
    new THREE.Vector2(0.165, 0.24),
    new THREE.Vector2(0.145, 0.24),
    new THREE.Vector2(0.125, 0.04),
    new THREE.Vector2(0.0, 0.04),
  ];
  addMesh(g, new THREE.LatheGeometry(cupProfile, 28), cupMat, [0, -0.49, 0.34]);
  addMesh(g, new THREE.CylinderGeometry(0.142, 0.142, 0.016, 24), cremaMat, [0, -0.29, 0.34]);
  addMesh(g, new THREE.TorusGeometry(0.07, 0.018, 10, 20, Math.PI), cupMat, [0.155, -0.37, 0.34], [0, 0, -Math.PI / 2]);

  return g;
}

// =============================================================================
// 9. SET ANVELOPE — cauciuc vulcanizat mat cu profil chevron & jante aluminiu gunmetal
// =============================================================================
function buildAnvelope() {
  const g = new THREE.Group();
  const rubberMat = stdMat(PALETA.obsidian, 0.9, 0.04, {
    bumpMap: getTireTreadBump(),
    bumpScale: 0.024,
  });
  const alloyMat = tagMat(
    physMat(PALETA.aluminum, 0.28, 0.9, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.004,
      roughnessMap: getBrushedMetalRoughness(),
      clearcoat: 0.3,
    }),
    { paintRole: "primary" }
  );
  const brakeMat = stdMat(PALETA.gunmetal, 0.38, 0.82);
  const hubMat = tagMat(
    physMat(PALETA.bronzeDark, 0.3, 0.85, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );

  const offsets = [
    [-0.07, -0.52, 0.04],
    [0.07, -0.18, -0.03],
    [-0.05, 0.16, 0.05],
    [0.05, 0.5, -0.02],
  ];

  for (const [ox, oy, oz] of offsets) {
    const wheel = new THREE.Group();
    wheel.position.set(ox, oy, oz);
    addMesh(wheel, new THREE.TorusGeometry(0.51, 0.195, 22, 42), rubberMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(wheel, new THREE.TorusGeometry(0.41, 0.02, 10, 36), alloyMat, [0, 0.16, 0], [Math.PI / 2, 0, 0]);
    addMesh(wheel, new THREE.CylinderGeometry(0.39, 0.39, 0.24, 30, 1, true), alloyMat);
    addMesh(wheel, new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), brakeMat, [0, 0.02, 0]);
    addMesh(wheel, new THREE.CylinderGeometry(0.092, 0.092, 0.18, 18), hubMat, [0, 0.06, 0]);
    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI * 2) / 5;
      addMesh(
        wheel,
        new RoundedBoxGeometry(0.03, 0.048, 0.32, 2, 0.008),
        alloyMat,
        [Math.sin(a + 0.12) * 0.21, 0.12, Math.cos(a + 0.12) * 0.21],
        [0, a + 0.08, 0]
      );
      addMesh(
        wheel,
        new RoundedBoxGeometry(0.03, 0.048, 0.32, 2, 0.008),
        alloyMat,
        [Math.sin(a - 0.12) * 0.21, 0.12, Math.cos(a - 0.12) * 0.21],
        [0, a - 0.08, 0]
      );
      addMesh(wheel, new THREE.CylinderGeometry(0.013, 0.013, 0.04, 8), alloyMat, [Math.sin(a) * 0.058, 0.15, Math.cos(a) * 0.058]);
    }
    g.add(wheel);
  }

  return g;
}

// =============================================================================
// 10. RUCSAC MUNTE — pânză cerată verde heritage, piele naturală, catarame bronz
// =============================================================================
function buildRucsac() {
  const g = new THREE.Group();
  const fabricMat = tagMat(
    physMat(PALETA.heritageOlive, 0.86, 0.03, {
      bumpMap: getFabricBump(),
      bumpScale: 0.012,
      roughnessMap: getFabricRoughness(),
      sheen: 0.28,
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const leatherMat = tagMat(
    physMat(PALETA.leatherSaddle, 0.72, 0.04, {
      bumpMap: getLeatherBump(),
      bumpScale: 0.01,
      roughnessMap: getLeatherRoughness(),
      sheen: 0.2,
    }),
    { paintRole: "secondary", nonMetallic: true }
  );
  const strapMat = stdMat(PALETA.graphite, 0.86, 0.05, {
    bumpMap: getFabricBump(),
    bumpScale: 0.01,
    roughnessMap: getFabricRoughness(),
  });
  const buckleMat = physMat(PALETA.bronze, 0.28, 0.88, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const bottleMat = physMat(PALETA.stainless, 0.26, 0.9, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
  });

  // Siluetă conică ergonomică (mai amplă jos, profilată spre umeri)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.46, -0.58);
  bodyShape.quadraticCurveTo(-0.49, 0.0, -0.4, 0.56);
  bodyShape.quadraticCurveTo(0, 0.65, 0.4, 0.56);
  bodyShape.quadraticCurveTo(0.49, 0.0, 0.46, -0.58);
  bodyShape.quadraticCurveTo(0, -0.63, -0.46, -0.58);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.38,
    bevelEnabled: true,
    bevelSize: 0.075,
    bevelThickness: 0.09,
    bevelSegments: 4,
    curveSegments: 20,
  });
  bodyGeo.translate(0, 0, -0.19);
  addMesh(g, bodyGeo, fabricMat);

  // Bază întărită din piele + capac superior profilat
  addMesh(g, new RoundedBoxGeometry(0.95, 0.2, 0.54, 4, 0.08), leatherMat, [0, -0.55, 0]);
  addMesh(g, new RoundedBoxGeometry(0.84, 0.26, 0.55, 5, 0.1), leatherMat, [0, 0.55, 0.04], [0.14, 0, 0]);

  // Buzunar frontal cu fermoar, patch piele frontal tip romb + curele cu catarame bronz
  addMesh(g, new RoundedBoxGeometry(0.66, 0.52, 0.21, 4, 0.068), fabricMat, [0, -0.18, 0.31]);
  addMesh(g, new THREE.BoxGeometry(0.52, 0.018, 0.018), strapMat, [0, 0.02, 0.422]);
  addMesh(g, new THREE.BoxGeometry(0.028, 0.068, 0.018), buckleMat, [0.16, -0.01, 0.432]);
  // Patch piele frontal tip „lash tab” cu 2 fante
  addMesh(g, new RoundedBoxGeometry(0.11, 0.11, 0.018, 2, 0.006), leatherMat, [0, -0.17, 0.422], [0, 0, Math.PI / 4]);
  addMesh(g, new THREE.BoxGeometry(0.014, 0.056, 0.022), strapMat, [-0.024, -0.17, 0.424]);
  addMesh(g, new THREE.BoxGeometry(0.014, 0.056, 0.022), strapMat, [0.024, -0.17, 0.424]);

  for (const sx of [-0.21, 0.21]) {
    addMesh(g, new THREE.BoxGeometry(0.062, 0.72, 0.026), leatherMat, [sx, 0.22, 0.295]);
    // Cataramă bronz cu ramă decupată + ac central
    addMesh(g, new THREE.TorusGeometry(0.046, 0.012, 8, 16), buckleMat, [sx, 0.18, 0.318], [0, 0, Math.PI / 4], [1.1, 1.1, 0.45]);
    addMesh(g, new THREE.BoxGeometry(0.012, 0.064, 0.016), buckleMat, [sx, 0.18, 0.324]);
  }

  // Buzunar lateral & termos inox
  addMesh(g, new THREE.CylinderGeometry(0.118, 0.108, 0.28, 18), strapMat, [0.51, -0.34, 0.02]);
  addMesh(g, new THREE.CylinderGeometry(0.094, 0.094, 0.44, 20), bottleMat, [0.52, -0.16, 0.02]);
  addMesh(g, new THREE.CylinderGeometry(0.068, 0.078, 0.068, 16), strapMat, [0.52, 0.09, 0.02]);

  // Mâner superior + bretele anatomice pe CatmullRomCurve3 + curea sternală cu cataramă
  addMesh(g, new THREE.TorusGeometry(0.115, 0.024, 10, 20, Math.PI), leatherMat, [0, 0.7, -0.12]);
  for (const side of [-1, 1]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.17, 0.54, -0.24),
      new THREE.Vector3(side * 0.26, 0.38, -0.44),
      new THREE.Vector3(side * 0.31, 0.08, -0.5),
      new THREE.Vector3(side * 0.25, -0.24, -0.43),
      new THREE.Vector3(side * 0.38, -0.46, -0.24),
    ]);
    addMesh(g, new THREE.TubeGeometry(strapCurve, 26, 0.046, 10, false), strapMat, [0, 0, 0], [0, 0, 0], [1, 1, 0.68]);
  }
  // Curea sternală orizontală + cataramă bronz (ancorată exact pe bretele)
  const sternumCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.3, 0.12, -0.335),
    new THREE.Vector3(0, 0.12, -0.355),
    new THREE.Vector3(0.3, 0.12, -0.335),
  ]);
  addMesh(g, new THREE.TubeGeometry(sternumCurve, 14, 0.018, 8, false), strapMat);
  addMesh(g, new RoundedBoxGeometry(0.086, 0.052, 0.028, 2, 0.008), buckleMat, [0, 0.12, -0.355]);

  return g;
}

// =============================================================================
// 11. TROTINETĂ ELECTRICĂ — aluminiu satinat, grafit anodizat & accente bronz
// =============================================================================
function buildTrotineta() {
  const g = new THREE.Group();
  const darkMat = tagMat(
    physMat(PALETA.graphite, 0.36, 0.42, { clearcoat: 0.22 }),
    { paintRole: "primary" }
  );
  const gripMat = stdMat(PALETA.obsidian, 0.94, 0.03, {
    bumpMap: getGripTapeBump(),
    bumpScale: 0.014,
  });
  const bronzeMat = tagMat(
    physMat(PALETA.bronze, 0.28, 0.86, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );
  const metalMat = physMat(PALETA.aluminum, 0.26, 0.88, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.004,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const tireMat = stdMat(PALETA.obsidian, 0.88, 0.04, {
    bumpMap: getTireTreadBump(),
    bumpScale: 0.018,
  });
  const lightMat = stdMat(PALETA.alabaster, 0.14, 0.1, { emissive: 0xf5dfb8, emissiveIntensity: 0.55 });
  const tailMat = stdMat(0x8c2a22, 0.22, 0.1, { emissive: 0x9e2b20, emissiveIntensity: 0.55 });
  const dashTex = getScooterDisplayTexture();
  const dashMat = stdMat(0xffffff, 0.14, 0.08, {
    map: dashTex,
    emissiveMap: dashTex,
    emissive: 0xf5efe4,
    emissiveIntensity: 0.45,
  });

  // Platformă cu grip & bandă bronz perimetrală
  addMesh(g, new RoundedBoxGeometry(1.34, 0.098, 0.32, 4, 0.028), darkMat, [0, -0.52, 0]);
  addMesh(g, new RoundedBoxGeometry(1.16, 0.016, 0.24, 2, 0.008), gripMat, [0, -0.468, 0]);
  addMesh(g, new THREE.BoxGeometry(1.26, 0.018, 0.328), bronzeMat, [0, -0.52, 0]);

  for (const rx of [-0.66, 0.66]) {
    addMesh(g, new THREE.TorusGeometry(0.2, 0.06, 16, 34), tireMat, [rx, -0.56, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.144, 0.144, 0.072, 22), darkMat, [rx, -0.56, 0], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.TorusGeometry(0.142, 0.01, 8, 24), bronzeMat, [rx, -0.56, 0.038]);
    addMesh(g, new THREE.TorusGeometry(0.258, 0.022, 10, 22, Math.PI * 0.65), darkMat, [rx, -0.56, 0], [0, 0, Math.PI * 0.22]);
  }

  // Disc frână spate + etrier pe roata din spate
  addMesh(g, new THREE.CylinderGeometry(0.112, 0.112, 0.009, 24), metalMat, [-0.66, -0.56, -0.044], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.068, 0.008, 6, 18), darkMat, [-0.66, -0.56, -0.046]);
  addMesh(g, new RoundedBoxGeometry(0.064, 0.056, 0.036, 2, 0.008), bronzeMat, [-0.575, -0.495, -0.052], [0, 0, -0.45]);
  addMesh(g, new THREE.BoxGeometry(0.028, 0.042, 0.066), tailMat, [-0.88, -0.44, 0]);

  // Articulație pliere + furcă dublă față conectată la coloana de direcție
  addMesh(g, new RoundedBoxGeometry(0.135, 0.155, 0.115, 3, 0.02), bronzeMat, [0.6, -0.38, 0], [0, 0, 0.2]);
  addMesh(g, new RoundedBoxGeometry(0.065, 0.045, 0.135, 2, 0.01), darkMat, [0.625, -0.355, 0], [0, 0, 0.2]);
  for (const fz of [-0.056, 0.056]) {
    addTubeBetween(g, [0.625, -0.355, fz], [0.66, -0.56, fz], 0.016, darkMat, 10);
    addMesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.016, 12), bronzeMat, [0.66, -0.56, fz * 1.12], [Math.PI / 2, 0, 0]);
  }
  addMesh(g, new THREE.CylinderGeometry(0.035, 0.041, 1.32, 18), metalMat, [0.515, 0.16, 0], [0, 0, 0.16]);

  // Cockpit + display Canvas crisp „22 km/h” + ghidon + manetă & cablu frână
  addMesh(g, new RoundedBoxGeometry(0.118, 0.066, 0.155, 3, 0.015), darkMat, [0.41, 0.79, 0], [0, 0, 0.16]);
  addMesh(
    g,
    new THREE.PlaneGeometry(0.112, 0.082),
    dashMat,
    [0.398, 0.826, 0],
    [-Math.PI / 2, 0.16, -Math.PI / 2]
  );
  addMesh(g, new THREE.CylinderGeometry(0.023, 0.023, 0.7, 14), darkMat, [0.41, 0.78, 0], [Math.PI / 2, 0, 0]);
  for (const gz of [-0.28, 0.28]) {
    addMesh(g, new THREE.CylinderGeometry(0.033, 0.033, 0.16, 14), gripMat, [0.41, 0.78, gz], [Math.PI / 2, 0, 0]);
  }
  // Manetă frână pe partea stângă a ghidonului + cablu curbat spre coloană
  addMesh(g, new RoundedBoxGeometry(0.052, 0.022, 0.026, 2, 0.006), darkMat, [0.435, 0.77, 0.185]);
  addTubeBetween(g, [0.455, 0.768, 0.195], [0.485, 0.758, 0.295], 0.008, metalMat, 8);
  const scooterCable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.452, 0.762, 0.18),
    new THREE.Vector3(0.495, 0.65, 0.09),
    new THREE.Vector3(0.48, 0.42, 0.035),
    new THREE.Vector3(0.57, -0.22, 0.032),
  ]);
  addMesh(g, new THREE.TubeGeometry(scooterCable, 22, 0.0065, 8, false), gripMat);

  addMesh(g, new THREE.CylinderGeometry(0.048, 0.04, 0.078, 16), darkMat, [0.47, 0.72, 0], [0, 0, Math.PI / 2]);
  addMesh(g, new THREE.SphereGeometry(0.04, 14, 14), lightMat, [0.508, 0.72, 0]);
  addTubeBetween(g, [-0.15, -0.55, -0.14], [-0.26, -0.76, -0.22], 0.011, darkMat);

  return g;
}

// =============================================================================
// 12. LUSTRĂ MODERNĂ — estetică Flos / Apparatus din bronz periat & sticlă opală
// =============================================================================
function buildLustra() {
  const g = new THREE.Group();
  const bronzeMat = tagMat(
    physMat(PALETA.bronze, 0.26, 0.92, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
      clearcoat: 0.22,
    }),
    { paintRole: "primary" }
  );
  const darkMat = tagMat(physMat(PALETA.obsidian, 0.36, 0.52), {
    paintRole: "secondary",
  });
  const opalGlassMat = physMat(PALETA.alabaster, 0.18, 0.04, {
    emissive: 0xffe4b8,
    emissiveIntensity: 0.42,
    clearcoat: 0.75,
    clearcoatRoughness: 0.14,
  });

  addMesh(g, new THREE.CylinderGeometry(0.23, 0.26, 0.075, 28), darkMat, [0, 0.86, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.02, 0.02, 0.96, 16), bronzeMat, [0, 0.36, 0]);
  addMesh(g, new THREE.SphereGeometry(0.088, 22, 22), bronzeMat, [0, -0.12, 0]);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + 0.3;
    const armGroup = new THREE.Group();
    armGroup.rotation.y = angle;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06, -0.12, 0),
      new THREE.Vector3(0.32, -0.02, 0),
      new THREE.Vector3(0.56, -0.1, 0),
      new THREE.Vector3(0.62, -0.26, 0),
    ]);
    addMesh(armGroup, new THREE.TubeGeometry(curve, 24, 0.015, 10, false), bronzeMat);
    addMesh(armGroup, new THREE.CylinderGeometry(0.056, 0.04, 0.095, 18), darkMat, [0.62, -0.28, 0]);
    addMesh(armGroup, new THREE.TorusGeometry(0.054, 0.009, 8, 18), bronzeMat, [0.62, -0.32, 0], [Math.PI / 2, 0, 0]);
    addMesh(armGroup, new THREE.SphereGeometry(0.235, 28, 28), opalGlassMat, [0.62, -0.52, 0]);
    g.add(armGroup);
  }

  return g;
}

// =============================================================================
// 13. BIBLIOTECĂ LEMN — nuc afumat scandinav, picioare cu saboți bronz & ceramică
// =============================================================================
function buildBiblioteca() {
  const g = new THREE.Group();
  const walnutMat = tagMat(woodMat("dark", { roughness: 0.64, clearcoat: 0.2 }), {
    paintRole: "primary",
  });
  const backMat = woodMat("warm", { roughness: 0.74 });
  const bronzeMat = physMat(PALETA.bronze, 0.28, 0.88, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.003,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const pageCreamMat = stdMat(0xffffff, 0.88, 0.02, { map: getPagesEdgeTexture() });
  const vaseCeramicMat = tagMat(
    physMat(PALETA.ceramic, 0.52, 0.04, {
      bumpMap: getCeramicGlazeBump(),
      bumpScale: 0.005,
      clearcoat: 0.32,
      clearcoatRoughness: 0.28,
    }),
    { paintRole: "secondary", nonMetallic: true }
  );
  const travertineMat = physMat(0xdcd3c3, 0.78, 0.03, {
    bumpMap: getCeramicGlazeBump(),
    bumpScale: 0.007,
  });
  const bookColors = [
    PALETA.burgundyCloth,
    PALETA.heritageOlive,
    PALETA.linen,
    PALETA.graphite,
    PALETA.mineralClay,
    0x394854,
  ];

  // Carcasă din nuc afumat
  addMesh(g, new RoundedBoxGeometry(0.08, 1.56, 0.46, 3, 0.012), walnutMat, [-0.66, 0, 0]);
  addMesh(g, new RoundedBoxGeometry(0.08, 1.56, 0.46, 3, 0.012), walnutMat, [0.66, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(1.36, 1.54, 0.036), backMat, [0, 0, -0.21]);
  addMesh(g, new RoundedBoxGeometry(1.48, 0.074, 0.52, 3, 0.014), walnutMat, [0, 0.78, 0.02]);
  addMesh(g, new RoundedBoxGeometry(1.42, 0.095, 0.48, 3, 0.012), walnutMat, [0, -0.75, 0.01]);

  // 4 picioare conice mid-century din nuc cu saboți din bronz periat
  for (const [lx, lz] of [
    [-0.56, -0.15],
    [0.56, -0.15],
    [-0.56, 0.16],
    [0.56, 0.16],
  ]) {
    const tiltZ = lx < 0 ? -0.1 : 0.1;
    const tiltX = lz < 0 ? 0.08 : -0.08;
    const legGroup = new THREE.Group();
    legGroup.position.set(lx, -0.79, lz);
    legGroup.rotation.set(tiltX, 0, tiltZ);
    addMesh(legGroup, new THREE.CylinderGeometry(0.034, 0.022, 0.22, 16), walnutMat, [0, -0.11, 0]);
    addMesh(legGroup, new THREE.CylinderGeometry(0.023, 0.019, 0.068, 16), bronzeMat, [0, -0.23, 0]);
    g.add(legGroup);
  }

  for (const sy of [-0.26, 0.24]) {
    addMesh(g, new RoundedBoxGeometry(1.36, 0.06, 0.45, 3, 0.01), walnutMat, [0, sy, 0]);
  }

  // Volume verticale cu pagini crem vizibile pe muchie + accent folio bronz
  const rows = [
    { y: -0.5, count: 6, startX: -0.5 },
    { y: 0.0, count: 4, startX: -0.5 },
    { y: 0.5, count: 4, startX: -0.48 },
  ];
  rows.forEach((row, rIdx) => {
    for (let i = 0; i < row.count; i++) {
      const h = 0.29 + ((i + rIdx) % 3) * 0.044;
      const thick = 0.094 + ((i * 2 + rIdx) % 2) * 0.024;
      const mat = physMat(bookColors[(i + rIdx * 2) % bookColors.length], 0.78, 0.04, {
        bumpMap: getFabricBump(),
        bumpScale: 0.005,
        roughnessMap: getFabricRoughness(),
      });
      const tilt = i === row.count - 1 && rIdx === 1 ? -0.16 : 0;
      const bx = row.startX + i * 0.146 + (tilt ? 0.04 : 0);
      const by = row.y + (h - 0.34) * 0.5;
      addMesh(g, new RoundedBoxGeometry(thick, h, 0.32, 2, 0.008), mat, [bx, by, 0.02], [0, 0, tilt]);
      // Bloc pagini crem vizibil ușor la partea superioară a volumului
      addMesh(g, new THREE.BoxGeometry(thick - 0.018, 0.014, 0.295), pageCreamMat, [bx, by + h * 0.5 - 0.002, 0.012], [0, 0, tilt]);
      addMesh(g, new THREE.BoxGeometry(thick + 0.004, 0.015, 0.008), bronzeMat, [bx, by + h * 0.28, 0.18], [0, 0, tilt]);
    }
  });

  // Mini-teanc orizontal de 3 albume de artă pe raftul median dreapta
  const stackBooks = [
    { w: 0.42, h: 0.056, d: 0.31, y: -0.202, ry: 0.04, color: PALETA.graphite },
    { w: 0.38, h: 0.05, d: 0.29, y: -0.148, ry: -0.07, color: PALETA.linen },
    { w: 0.33, h: 0.044, d: 0.26, y: -0.1, ry: 0.09, color: PALETA.mineralClay },
  ];
  for (const sb of stackBooks) {
    const sbMat = physMat(sb.color, 0.76, 0.04, {
      bumpMap: getFabricBump(),
      bumpScale: 0.005,
      roughnessMap: getFabricRoughness(),
    });
    addMesh(g, new RoundedBoxGeometry(sb.w, sb.h, sb.d, 2, 0.006), sbMat, [0.34, sb.y, 0.03], [0, sb.ry, 0]);
    addMesh(g, new THREE.BoxGeometry(sb.w - 0.025, sb.h - 0.014, sb.d - 0.016), pageCreamMat, [0.345, sb.y, 0.035], [0, sb.ry, 0]);
  }

  // Vas sculptural din ceramică glazurată + obiect sculptural din travertin (zero sfere verzi!)
  const vesselProfile = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.068, 0),
    new THREE.Vector2(0.118, 0.09),
    new THREE.Vector2(0.102, 0.2),
    new THREE.Vector2(0.052, 0.28),
    new THREE.Vector2(0.064, 0.33),
    new THREE.Vector2(0.048, 0.33),
    new THREE.Vector2(0.042, 0.26),
  ];
  addMesh(g, new THREE.LatheGeometry(vesselProfile, 28), vaseCeramicMat, [0.4, 0.27, 0.04]);
  // Sferă sculpturală din travertin pe inel fin de bronz
  addMesh(g, new THREE.TorusGeometry(0.052, 0.008, 10, 24), bronzeMat, [0.16, 0.278, 0.06], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.SphereGeometry(0.088, 22, 20), travertineMat, [0.16, 0.362, 0.06]);

  return g;
}

// =============================================================================
// 14. SKATEBOARD — deck continuu ExtrudeGeometry cu kicktail/nose, roți Lathe & trucks
// =============================================================================
function buildSkateboard() {
  const g = new THREE.Group();
  const deckWood = woodMat("light", { roughness: 0.58, clearcoat: 0.35 });
  const gripMat = stdMat(PALETA.obsidian, 0.94, 0.03, {
    bumpMap: getGripTapeBump(),
    bumpScale: 0.016,
  });
  const deckArtMat = tagMat(
    physMat(PALETA.mineralClay, 0.44, 0.06, {
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
    }),
    { photoSurface: true, paintRole: "primary", nonMetallic: true }
  );
  const truckMat = physMat(PALETA.aluminum, 0.26, 0.9, {
    bumpMap: getBrushedMetalBump(),
    bumpScale: 0.004,
    roughnessMap: getBrushedMetalRoughness(),
  });
  const bushingMat = physMat(PALETA.bronzeDark, 0.52, 0.06);
  const wheelMat = tagMat(
    physMat(PALETA.ceramic, 0.44, 0.04, { clearcoat: 0.25 }),
    { paintRole: "secondary", nonMetallic: true }
  );
  const bearingMat = physMat(PALETA.bronze, 0.28, 0.85, {
    roughnessMap: getBrushedMetalRoughness(),
  });
  const boltMat = stdMat(PALETA.obsidian, 0.4, 0.7);

  // Deck continuu ExtrudeGeometry cu kicktail și kicknose reale (profil lateral extrudat)
  const deckProfile = new THREE.Shape();
  deckProfile.moveTo(-0.76, 0.145);
  deckProfile.quadraticCurveTo(-0.62, 0.036, -0.5, 0.036);
  deckProfile.lineTo(0.5, 0.036);
  deckProfile.quadraticCurveTo(0.62, 0.036, 0.76, 0.145);
  deckProfile.lineTo(0.746, 0.172);
  deckProfile.quadraticCurveTo(0.61, 0.066, 0.495, 0.066);
  deckProfile.lineTo(-0.495, 0.066);
  deckProfile.quadraticCurveTo(-0.61, 0.066, -0.746, 0.172);
  deckProfile.closePath();

  const deckGeo = new THREE.ExtrudeGeometry(deckProfile, {
    depth: 0.36,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.042,
    bevelSegments: 4,
    curveSegments: 22,
  });
  deckGeo.translate(0, 0, -0.18);
  addMesh(g, deckGeo, deckWood);

  // Bandă grip continuă pe fața superioară a deck-ului
  const gripProfile = new THREE.Shape();
  gripProfile.moveTo(-0.735, 0.171);
  gripProfile.quadraticCurveTo(-0.605, 0.072, -0.495, 0.072);
  gripProfile.lineTo(0.495, 0.072);
  gripProfile.quadraticCurveTo(0.605, 0.072, 0.735, 0.171);
  gripProfile.lineTo(0.73, 0.181);
  gripProfile.quadraticCurveTo(0.602, 0.082, 0.495, 0.082);
  gripProfile.lineTo(-0.495, 0.082);
  gripProfile.quadraticCurveTo(-0.602, 0.082, -0.73, 0.181);
  gripProfile.closePath();
  const gripGeo = new THREE.ExtrudeGeometry(gripProfile, {
    depth: 0.34,
    bevelEnabled: true,
    bevelSize: 0.004,
    bevelThickness: 0.034,
    bevelSegments: 2,
    curveSegments: 20,
  });
  gripGeo.translate(0, 0, -0.17);
  addMesh(g, gripGeo, gripMat);

  // Suprafață grafică inferioară deck (photoSurface = true)
  addMesh(g, new THREE.PlaneGeometry(0.96, 0.35), deckArtMat, [0, 0.022, 0], [Math.PI / 2, 0, 0]);

  // Roți uretan LatheGeometry cu muchii rotunjite & locaș rulment
  const wheelProfile = [
    new THREE.Vector2(0.038, -0.046),
    new THREE.Vector2(0.088, -0.046),
    new THREE.Vector2(0.11, -0.032),
    new THREE.Vector2(0.114, 0.0),
    new THREE.Vector2(0.11, 0.032),
    new THREE.Vector2(0.088, 0.046),
    new THREE.Vector2(0.038, 0.046),
    new THREE.Vector2(0.038, 0.034),
    new THREE.Vector2(0.018, 0.034),
    new THREE.Vector2(0.018, -0.034),
    new THREE.Vector2(0.038, -0.034),
  ];
  const wheelGeo = new THREE.LatheGeometry(wheelProfile, 28);

  // Truck-uri detaliate cu baseplate, 4 șuruburi, kingpin, bushing-uri & hanger
  for (const tx of [-0.42, 0.42]) {
    const dir = tx > 0 ? 1 : -1;
    // Baseplate + 4 șuruburi (vizibile și pe grip-ul superior)
    addMesh(g, new RoundedBoxGeometry(0.15, 0.026, 0.165, 2, 0.006), truckMat, [tx, 0.012, 0]);
    for (const bx of [-0.046, 0.046]) {
      for (const bz of [-0.052, 0.052]) {
        addMesh(g, new THREE.CylinderGeometry(0.0085, 0.0085, 0.09, 8), boltMat, [tx + bx, 0.048, bz]);
      }
    }
    // Pivot cup înclinat + kingpin + 2 bushing-uri uretan
    addTubeBetween(g, [tx + dir * 0.038, 0.002, 0], [tx, -0.095, 0], 0.019, truckMat, 10);
    addMesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.105, 10), boltMat, [tx - dir * 0.018, -0.045, 0], [0, 0, dir * 0.24]);
    addMesh(g, new THREE.CylinderGeometry(0.032, 0.036, 0.028, 16), bushingMat, [tx - dir * 0.014, -0.024, 0], [0, 0, dir * 0.24]);
    addMesh(g, new THREE.CylinderGeometry(0.028, 0.022, 0.026, 16), bushingMat, [tx - dir * 0.024, -0.068, 0], [0, 0, dir * 0.24]);
    // Hanger profilat + ax roți
    addMesh(g, new THREE.CylinderGeometry(0.028, 0.024, 0.42, 14), truckMat, [tx, -0.095, 0], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.015, 0.015, 0.56, 12), truckMat, [tx, -0.095, 0], [Math.PI / 2, 0, 0]);

    for (const wz of [-0.235, 0.235]) {
      addMesh(g, wheelGeo, wheelMat, [tx, -0.095, wz], [Math.PI / 2, 0, 0]);
      addMesh(g, new THREE.CylinderGeometry(0.037, 0.037, 0.072, 16), bearingMat, [tx, -0.095, wz], [Math.PI / 2, 0, 0]);
      addMesh(g, new THREE.CylinderGeometry(0.016, 0.016, 0.088, 10), boltMat, [tx, -0.095, wz], [Math.PI / 2, 0, 0]);
    }
  }

  g.rotation.set(0.28, -0.35, 0.14);
  return g;
}

// =============================================================================
// 15. PAHARE CRISTAL — tavă adâncită LatheGeometry, carafă centrală & 6 cupe lalea
// =============================================================================
function buildPahare() {
  const g = new THREE.Group();
  const trayMat = tagMat(woodMat("dark", { roughness: 0.58, clearcoat: 0.32 }), {
    paintRole: "primary",
  });
  const crystalMat = physMat(0xf4f7fa, 0.04, 0.18, {
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    reflectivity: 1,
    envMapIntensity: 1.75,
  });
  const rimMat = tagMat(
    physMat(PALETA.bronze, 0.24, 0.92, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.0025,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );

  // Tavă adâncită LatheGeometry cu fund plat și margine ridicată profilată
  const trayProfile = [
    new THREE.Vector2(0.0, -0.57),
    new THREE.Vector2(0.84, -0.57),
    new THREE.Vector2(0.91, -0.54),
    new THREE.Vector2(0.93, -0.472),
    new THREE.Vector2(0.895, -0.464),
    new THREE.Vector2(0.865, -0.476),
    new THREE.Vector2(0.82, -0.522),
    new THREE.Vector2(0.0, -0.522),
  ];
  addMesh(g, new THREE.LatheGeometry(trayProfile, 48), trayMat);
  addMesh(g, new THREE.TorusGeometry(0.902, 0.014, 12, 48), rimMat, [0, -0.468, 0], [Math.PI / 2, 0, 0]);
  for (const sx of [-0.945, 0.945]) {
    addMesh(g, new THREE.TorusGeometry(0.105, 0.015, 10, 20, Math.PI), rimMat, [sx, -0.485, 0], [0, Math.PI / 2, 0]);
  }

  // Carafă centrală din cristal (LatheGeometry) cu guler & dop bronz-cristal
  const carafeProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.21, 0.0),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.255, 0.18),
    new THREE.Vector2(0.21, 0.38),
    new THREE.Vector2(0.088, 0.56),
    new THREE.Vector2(0.072, 0.72),
    new THREE.Vector2(0.098, 0.84),
    new THREE.Vector2(0.088, 0.84),
    new THREE.Vector2(0.062, 0.72),
    new THREE.Vector2(0.076, 0.56),
    new THREE.Vector2(0.225, 0.18),
    new THREE.Vector2(0.185, 0.03),
    new THREE.Vector2(0.0, 0.03),
  ];
  const carafe = new THREE.Group();
  carafe.position.set(0, -0.518, 0);
  addMesh(carafe, new THREE.LatheGeometry(carafeProfile, 34), crystalMat);
  addMesh(carafe, new THREE.TorusGeometry(0.093, 0.0055, 8, 26), rimMat, [0, 0.84, 0], [Math.PI / 2, 0, 0]);
  addMesh(carafe, new THREE.TorusGeometry(0.078, 0.008, 8, 24), rimMat, [0, 0.69, 0], [Math.PI / 2, 0, 0]);
  // Dop sculptural de cristal + bază bronz
  addMesh(carafe, new THREE.CylinderGeometry(0.056, 0.048, 0.075, 20), rimMat, [0, 0.835, 0]);
  addMesh(carafe, new THREE.SphereGeometry(0.074, 22, 20), crystalMat, [0, 0.925, 0]);
  g.add(carafe);

  const glassProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.122, 0.0),
    new THREE.Vector2(0.112, 0.018),
    new THREE.Vector2(0.017, 0.044),
    new THREE.Vector2(0.014, 0.32),
    new THREE.Vector2(0.046, 0.36),
    new THREE.Vector2(0.134, 0.46),
    new THREE.Vector2(0.152, 0.59),
    new THREE.Vector2(0.13, 0.73),
    new THREE.Vector2(0.124, 0.73),
    new THREE.Vector2(0.144, 0.59),
    new THREE.Vector2(0.122, 0.47),
    new THREE.Vector2(0.032, 0.37),
  ];
  const glassGeo = new THREE.LatheGeometry(glassProfile, 28);

  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI * 2) / 6;
    const radius = 0.56;
    const gx = Math.cos(angle) * radius;
    const gz = Math.sin(angle) * radius;
    const glass = new THREE.Group();
    glass.position.set(gx, -0.518, gz);
    addMesh(glass, glassGeo, crystalMat);
    addMesh(glass, new THREE.TorusGeometry(0.127, 0.0045, 8, 28), rimMat, [0, 0.73, 0], [Math.PI / 2, 0, 0]);
    g.add(glass);
  }

  return g;
}

// =============================================================================
// 16. LUMÂNARE PARFUMATĂ — Recipient sticlă satinată, ceară PBR, flacără & capac nuc
// =============================================================================
function buildLumanare() {
  const g = new THREE.Group();

  const glassMat = physMat(0xf5efe6, 0.14, 0.06, {
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  const waxMat = tagMat(
    physMat(0xd99b8c, 0.56, 0.02, {
      roughnessMap: getFabricRoughness(),
      clearcoat: 0.16,
      clearcoatRoughness: 0.45,
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const labelMat = physMat(0xf4eee3, 0.84, 0.02, {
    bumpMap: getFabricBump(),
    bumpScale: 0.004,
  });
  const bronzeMat = tagMat(
    physMat(PALETA.bronze, 0.26, 0.88, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );
  const walnutMat = woodMat("dark", { roughness: 0.56, clearcoat: 0.22 });
  const wickMat = stdMat(0x1b1816, 0.92, 0.04);
  const flameOuterMat = new THREE.MeshStandardMaterial({
    color: 0xffb24c,
    emissive: 0xff8c24,
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0,
    transparent: true,
    opacity: 0.9,
  });
  const flameInnerMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e2,
    emissive: 0xffe4a0,
    emissiveIntensity: 2.1,
    roughness: 0.1,
    metalness: 0,
  });

  // Bază groasă de sticlă + inel de bronz mat la bază
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.4, 0.1, 36), bronzeMat, [0, -0.54, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.41, 0.39, 0.12, 36), labelMat, [0, -0.45, 0]);

  // Masa de ceară parfumată din interior (preia culoarea reală din poza produsului)
  addMesh(g, new THREE.CylinderGeometry(0.395, 0.375, 0.72, 36), waxMat, [0, -0.06, 0]);
  // Menisc ușor adâncit + inel lucios la suprafața cerii
  addMesh(g, new THREE.TorusGeometry(0.35, 0.022, 12, 36), waxMat, [0, 0.295, 0], [Math.PI / 2, 0, 0]);

  // Pereții exteriori ai borcanului de sticlă (peste ceară, fără transmission > 0)
  addMesh(g, new THREE.CylinderGeometry(0.435, 0.41, 0.96, 36, 1, true), glassMat, [0, -0.02, 0]);
  addMesh(g, new THREE.TorusGeometry(0.432, 0.016, 14, 36), glassMat, [0, 0.46, 0], [Math.PI / 2, 0, 0]);

  // Etichetă editorială minimalistă frontală + chenar bronz
  addMesh(
    g,
    new THREE.CylinderGeometry(0.44, 0.43, 0.42, 28, 1, true, -0.68, 1.36),
    labelMat,
    [0, -0.08, 0]
  );
  addMesh(
    g,
    new THREE.CylinderGeometry(0.443, 0.438, 0.016, 24, 1, true, -0.62, 1.24),
    bronzeMat,
    [0, 0.09, 0]
  );
  addMesh(
    g,
    new THREE.CylinderGeometry(0.436, 0.431, 0.016, 24, 1, true, -0.62, 1.24),
    bronzeMat,
    [0, -0.25, 0]
  );

  // Fitil + Flacără sculpturală caldă în 2 straturi
  addMesh(g, new THREE.CylinderGeometry(0.012, 0.014, 0.12, 10), wickMat, [0, 0.35, 0], [0, 0, -0.08]);
  const flameOuter = addMesh(g, new THREE.ConeGeometry(0.068, 0.24, 18), flameOuterMat, [0, 0.52, 0]);
  flameOuter.scale.set(0.9, 1.0, 0.9);
  addMesh(g, new THREE.SphereGeometry(0.064, 16, 14), flameOuterMat, [0, 0.44, 0]);
  addMesh(g, new THREE.SphereGeometry(0.036, 14, 12), flameInnerMat, [0, 0.455, 0]);

  // Capac din lemn de nuc afumat așezat elegant lângă borcan
  addMesh(g, new THREE.CylinderGeometry(0.32, 0.32, 0.065, 32), walnutMat, [0.56, -0.555, 0.16]);
  addMesh(g, new THREE.CylinderGeometry(0.285, 0.285, 0.04, 28), bronzeMat, [0.56, -0.515, 0.16]);

  return g;
}

// =============================================================================
// 17. TELEFON / SMARTPHONE — Șasiu aluminiu periat, OLED photoSurface & triple-cam
// =============================================================================
function buildTelefon() {
  const g = new THREE.Group();
  const bodyMat = tagMat(
    physMat(PALETA.graphite, 0.28, 0.84, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "primary" }
  );
  const accentMat = tagMat(
    physMat(PALETA.bronze, 0.26, 0.88, { roughnessMap: getBrushedMetalRoughness() }),
    { paintRole: "secondary" }
  );
  const screenMat = tagMat(
    physMat(0x16181c, 0.12, 0.08, {
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: 0x202226,
      emissiveIntensity: 0.18,
    }),
    { photoSurface: true, nonMetallic: true }
  );
  const lensMat = physMat(0x111419, 0.08, 0.2, { clearcoat: 1.0, clearcoatRoughness: 0.05 });

  // Corp smartphone ușor înclinat pe suport minimalist
  const phone = new THREE.Group();
  phone.rotation.x = -0.14;
  addMesh(phone, new RoundedBoxGeometry(0.74, 1.48, 0.078, 5, 0.055), bodyMat, [0, 0.06, 0]);
  addMesh(phone, new THREE.PlaneGeometry(0.66, 1.38), screenMat, [0, 0.06, 0.041]);
  // Insulă cameră foto spate cu 3 lentile inelate
  addMesh(phone, new RoundedBoxGeometry(0.32, 0.34, 0.028, 3, 0.04), bodyMat, [-0.14, 0.54, -0.044]);
  for (const [lx, ly] of [[-0.21, 0.62], [-0.21, 0.46], [-0.07, 0.54]]) {
    addMesh(phone, new THREE.CylinderGeometry(0.058, 0.058, 0.022, 22), accentMat, [lx, ly, -0.06], [Math.PI / 2, 0, 0]);
    addMesh(phone, new THREE.CylinderGeometry(0.044, 0.044, 0.026, 20), lensMat, [lx, ly, -0.062], [Math.PI / 2, 0, 0]);
  }
  // Butoane laterale
  addMesh(phone, new RoundedBoxGeometry(0.018, 0.16, 0.028, 2, 0.005), accentMat, [0.376, 0.22, 0]);
  addMesh(phone, new RoundedBoxGeometry(0.018, 0.11, 0.028, 2, 0.005), accentMat, [-0.376, 0.34, 0]);
  addMesh(phone, new RoundedBoxGeometry(0.018, 0.11, 0.028, 2, 0.005), accentMat, [-0.376, 0.18, 0]);
  g.add(phone);

  // Suport discret de birou din nuc
  const walnutMat = woodMat("dark", { roughness: 0.62 });
  addMesh(g, new RoundedBoxGeometry(0.56, 0.06, 0.34, 3, 0.014), walnutMat, [0, -0.69, -0.02]);

  return g;
}

// =============================================================================
// 18. CEAS — Carcasă oțel/bronz, cadran 12 indici, limbi & curea curbată
// =============================================================================
function buildCeas() {
  const g = new THREE.Group();
  const caseMat = tagMat(
    physMat(PALETA.aluminum, 0.22, 0.9, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );
  const strapMat = tagMat(
    physMat(PALETA.walnut, 0.68, 0.04, {
      bumpMap: getLeatherBump(),
      bumpScale: 0.008,
      roughnessMap: getLeatherRoughness(),
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const dialMat = physMat(0xf4efe6, 0.36, 0.06, { clearcoat: 0.6, clearcoatRoughness: 0.15 });
  const handMat = physMat(PALETA.bronze, 0.24, 0.88);

  // Curea cilindrică verticală tip expoziție pe pernuță
  addMesh(g, new THREE.TorusGeometry(0.46, 0.14, 16, 40), strapMat, [0, 0, -0.06], [0, Math.PI / 2, 0]);
  // Carcasă ceas
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.42, 0.15, 36), caseMat, [0, 0.02, 0.42], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.405, 0.032, 14, 36), caseMat, [0, 0.02, 0.495]);
  // Cadran + 12 indici orari + limbi
  addMesh(g, new THREE.CylinderGeometry(0.37, 0.37, 0.02, 36), dialMat, [0, 0.02, 0.49], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    addMesh(
      g,
      new THREE.BoxGeometry(isMajor ? 0.022 : 0.012, isMajor ? 0.07 : 0.045, 0.012),
      handMat,
      [Math.sin(a) * 0.3, 0.02 + Math.cos(a) * 0.3, 0.505],
      [0, 0, -a]
    );
  }
  addMesh(g, new THREE.BoxGeometry(0.024, 0.2, 0.014), stdMat(0x1a1715, 0.4, 0.5), [0.06, 0.08, 0.512], [0, 0, -0.85]);
  addMesh(g, new THREE.BoxGeometry(0.018, 0.27, 0.014), stdMat(0x1a1715, 0.4, 0.5), [-0.07, 0.1, 0.516], [0, 0, 0.65]);
  addMesh(g, new THREE.CylinderGeometry(0.028, 0.028, 0.02, 16), handMat, [0, 0.02, 0.518], [Math.PI / 2, 0, 0]);
  // Coroană laterală
  addMesh(g, new THREE.CylinderGeometry(0.055, 0.055, 0.08, 18), caseMat, [0.45, 0.02, 0.42], [0, 0, Math.PI / 2]);

  return g;
}

// =============================================================================
// 19. SCAUN — Scaun scandinav Mid-Century (stejar & tapițerie PBR)
// =============================================================================
function buildScaun() {
  const g = new THREE.Group();
  const wood = woodMat("light", { roughness: 0.58, clearcoat: 0.18 });
  const fabric = tagMat(
    physMat(PALETA.heritageOlive, 0.84, 0.02, {
      bumpMap: getFabricBump(),
      bumpScale: 0.012,
      roughnessMap: getFabricRoughness(),
      sheen: 0.45,
      sheenRoughness: 0.72,
    }),
    { paintRole: "primary", nonMetallic: true }
  );

  // 4 picioare ușor evazate
  addTubeBetween(g, [-0.42, -0.78, 0.36], [-0.34, -0.06, 0.28], 0.036, wood, 14);
  addTubeBetween(g, [0.42, -0.78, 0.36], [0.34, -0.06, 0.28], 0.036, wood, 14);
  addTubeBetween(g, [-0.44, -0.78, -0.38], [-0.34, 0.72, -0.34], 0.036, wood, 14);
  addTubeBetween(g, [0.44, -0.78, -0.38], [0.34, 0.72, -0.34], 0.036, wood, 14);
  // Traverse de rigidizare
  addTubeBetween(g, [-0.38, -0.44, 0.32], [0.38, -0.44, 0.32], 0.022, wood, 10);
  addTubeBetween(g, [-0.39, -0.44, -0.34], [0.39, -0.44, -0.34], 0.022, wood, 10);
  addTubeBetween(g, [-0.38, -0.44, 0.32], [-0.39, -0.44, -0.34], 0.022, wood, 10);
  addTubeBetween(g, [0.38, -0.44, 0.32], [0.39, -0.44, -0.34], 0.022, wood, 10);
  // Șezut tapițat + spătar curbat
  addMesh(g, new RoundedBoxGeometry(0.84, 0.11, 0.78, 4, 0.045), fabric, [0, -0.02, -0.01]);
  addMesh(g, new RoundedBoxGeometry(0.8, 0.44, 0.09, 4, 0.038), fabric, [0, 0.56, -0.33], [-0.1, 0, 0]);

  return g;
}

// =============================================================================
// 20. APARAT FOTO — Corp magneziu & piele texturată + obiectiv multi-inel
// =============================================================================
function buildCameraFoto() {
  const g = new THREE.Group();
  const leatherMat = tagMat(
    physMat(PALETA.obsidian, 0.68, 0.05, {
      bumpMap: getLeatherBump(),
      bumpScale: 0.01,
      roughnessMap: getLeatherRoughness(),
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const metalMat = tagMat(
    physMat(PALETA.aluminum, 0.24, 0.88, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );
  const darkMetal = physMat(0x1f1e1d, 0.34, 0.8);
  const glassLens = physMat(0x152232, 0.06, 0.22, { clearcoat: 1.0, clearcoatRoughness: 0.04 });
  const ringAccent = physMat(PALETA.bronze, 0.24, 0.9);

  // Corp principal + placă superioară din aluminiu + prismă vizor
  addMesh(g, new RoundedBoxGeometry(1.36, 0.78, 0.48, 4, 0.05), leatherMat, [0, -0.04, 0]);
  addMesh(g, new RoundedBoxGeometry(1.38, 0.2, 0.5, 4, 0.04), metalMat, [0, 0.34, 0]);
  addMesh(g, new RoundedBoxGeometry(0.46, 0.24, 0.42, 3, 0.04), metalMat, [-0.04, 0.52, -0.02]);
  // Grip dreapta
  addMesh(g, new THREE.CylinderGeometry(0.16, 0.16, 0.76, 20), leatherMat, [0.56, -0.02, 0.14]);
  // Rotite & declanșator
  addMesh(g, new THREE.CylinderGeometry(0.11, 0.11, 0.08, 22), metalMat, [0.46, 0.46, 0.02]);
  addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.06, 18), ringAccent, [0.56, 0.46, 0.14]);
  // Obiectiv multi-inel
  addMesh(g, new THREE.CylinderGeometry(0.36, 0.38, 0.26, 36), darkMetal, [-0.06, -0.02, 0.35], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.32, 0.34, 0.26, 36), darkMetal, [-0.06, -0.02, 0.58], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.33, 0.014, 12, 36), ringAccent, [-0.06, -0.02, 0.64]);
  addMesh(g, new THREE.CylinderGeometry(0.26, 0.26, 0.04, 32), glassLens, [-0.06, -0.02, 0.71], [Math.PI / 2, 0, 0]);

  return g;
}

// =============================================================================
// 21. PLANTĂ ÎN GHIVECI — Ceramică texturată, sol & coroană botanică
// =============================================================================
function buildPlanta() {
  const g = new THREE.Group();
  const potMat = tagMat(
    physMat(PALETA.mineralClay, 0.76, 0.03, {
      bumpMap: getFabricBump(),
      bumpScale: 0.008,
      roughnessMap: getFabricRoughness(),
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const soilMat = stdMat(0x3a2b20, 0.96, 0.02);
  const stemMat = stdMat(0x3f5b3a, 0.72, 0.02);
  const leafDark = physMat(0x2f543b, 0.52, 0.02, { clearcoat: 0.24, clearcoatRoughness: 0.42 });
  const leafLight = physMat(0x4a7352, 0.48, 0.02, { clearcoat: 0.28, clearcoatRoughness: 0.38 });

  // Farfurioară + ghiveci ceramic conic
  addMesh(g, new THREE.CylinderGeometry(0.4, 0.34, 0.07, 32), potMat, [0, -0.68, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.46, 0.32, 0.64, 32), potMat, [0, -0.34, 0]);
  addMesh(g, new THREE.TorusGeometry(0.45, 0.034, 14, 32), potMat, [0, -0.02, 0], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.42, 0.05, 28), soilMat, [0, -0.04, 0]);

  // Tulpini + 10 frunze sculptate dispuse în rozetă organică
  const leaves = [
    { angle: 0.0, h: 0.68, r: 0.34, tilt: 0.52, s: 1.05, light: false },
    { angle: 1.05, h: 0.76, r: 0.3, tilt: 0.44, s: 1.12, light: true },
    { angle: 2.15, h: 0.64, r: 0.36, tilt: 0.58, s: 1.0, light: false },
    { angle: 3.2, h: 0.72, r: 0.32, tilt: 0.48, s: 1.08, light: true },
    { angle: 4.3, h: 0.62, r: 0.35, tilt: 0.55, s: 0.96, light: false },
    { angle: 5.35, h: 0.7, r: 0.31, tilt: 0.46, s: 1.02, light: true },
    { angle: 0.5, h: 0.48, r: 0.44, tilt: 0.78, s: 0.88, light: false },
    { angle: 2.6, h: 0.45, r: 0.45, tilt: 0.8, s: 0.86, light: true },
    { angle: 4.7, h: 0.46, r: 0.44, tilt: 0.76, s: 0.88, light: false },
    { angle: 1.5, h: 0.86, r: 0.12, tilt: 0.22, s: 0.92, light: true },
  ];
  for (const lf of leaves) {
    const tipX = Math.cos(lf.angle) * lf.r;
    const tipZ = Math.sin(lf.angle) * lf.r;
    addTubeBetween(g, [0, -0.02, 0], [tipX * 0.78, lf.h - 0.1, tipZ * 0.78], 0.018, stemMat, 8);
    const leaf = addMesh(
      g,
      new THREE.SphereGeometry(0.22 * lf.s, 14, 10),
      lf.light ? leafLight : leafDark,
      [tipX, lf.h, tipZ],
      [Math.sin(lf.angle) * lf.tilt, -lf.angle, -Math.cos(lf.angle) * lf.tilt]
    );
    leaf.scale.set(1.35, 0.16, 0.78);
  }

  return g;
}

// =============================================================================
// 22. CĂȘTI AUDIO STUDIO — Bandă piele, glisiere inox, cupe ovale PBR
// =============================================================================
function buildCasti() {
  const g = new THREE.Group();
  const shellMat = tagMat(
    physMat(PALETA.graphite, 0.32, 0.24, { clearcoat: 0.48, clearcoatRoughness: 0.22 }),
    { paintRole: "primary" }
  );
  const metalMat = tagMat(
    physMat(PALETA.bronze, 0.26, 0.88, { roughnessMap: getBrushedMetalRoughness() }),
    { paintRole: "secondary" }
  );
  const padMat = physMat(0x23201e, 0.74, 0.02, {
    bumpMap: getLeatherBump(),
    bumpScale: 0.008,
    roughnessMap: getLeatherRoughness(),
  });

  // Bandă arcuită superioară
  addMesh(g, new THREE.TorusGeometry(0.56, 0.068, 16, 40, Math.PI), padMat, [0, 0.14, 0]);
  addMesh(g, new THREE.TorusGeometry(0.58, 0.026, 12, 40, Math.PI), metalMat, [0, 0.15, 0]);

  // Cele două cupe + glisiere + pernițe
  for (const side of [-1, 1]) {
    addMesh(g, new THREE.CylinderGeometry(0.024, 0.024, 0.26, 14), metalMat, [side * 0.56, 0.02, 0]);
    const cup = addMesh(
      g,
      new THREE.CylinderGeometry(0.24, 0.26, 0.14, 28),
      shellMat,
      [side * 0.52, -0.22, 0],
      [0, 0, Math.PI / 2]
    );
    cup.scale.set(1.22, 1, 0.94);
    const pad = addMesh(
      g,
      new THREE.TorusGeometry(0.22, 0.068, 14, 28),
      padMat,
      [side * 0.43, -0.22, 0],
      [0, Math.PI / 2, 0]
    );
    pad.scale.set(0.94, 1.22, 1);
    addMesh(
      g,
      new THREE.CylinderGeometry(0.14, 0.14, 0.02, 24),
      metalMat,
      [side * 0.595, -0.22, 0],
      [0, 0, Math.PI / 2]
    );
  }

  return g;
}

// =============================================================================
// 23. ÎNCĂLȚĂMINTE / SNEAKERS — Pereche sculpturală cu talpă profilată & șireturi
// =============================================================================
function buildIncaltaminte() {
  const g = new THREE.Group();
  const upperMat = tagMat(
    physMat(PALETA.alabaster, 0.58, 0.04, {
      bumpMap: getLeatherBump(),
      bumpScale: 0.008,
      roughnessMap: getLeatherRoughness(),
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const accentMat = tagMat(
    physMat(PALETA.bronze, 0.44, 0.18),
    { paintRole: "secondary", nonMetallic: true }
  );
  const soleMat = physMat(0xf1ece3, 0.76, 0.02);
  const laceMat = stdMat(0xf8f5ef, 0.88, 0.02);

  function buildOneShoe(mirrorX) {
    const s = new THREE.Group();
    // Talpă profilată
    addMesh(s, new RoundedBoxGeometry(0.42, 0.13, 1.18, 4, 0.045), soleMat, [0, -0.34, 0]);
    // Corp principal + bot rotunjit
    addMesh(s, new RoundedBoxGeometry(0.38, 0.26, 0.72, 4, 0.07), upperMat, [0, -0.17, -0.14]);
    const toe = addMesh(s, new THREE.SphereGeometry(0.195, 20, 14), upperMat, [0, -0.22, 0.36]);
    toe.scale.set(0.96, 0.66, 1.25);
    // Călcâi contrastant + guler
    addMesh(s, new RoundedBoxGeometry(0.39, 0.2, 0.22, 3, 0.05), accentMat, [0, -0.16, -0.44]);
    addMesh(s, new THREE.TorusGeometry(0.15, 0.042, 12, 22), upperMat, [0, -0.02, -0.26], [Math.PI / 2, 0, 0]);
    // Limbă + 4 șireturi transversale
    addMesh(s, new RoundedBoxGeometry(0.24, 0.22, 0.06, 3, 0.02), upperMat, [0, -0.02, -0.02], [0.46, 0, 0]);
    for (let i = 0; i < 4; i++) {
      addMesh(
        s,
        new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8),
        laceMat,
        [0, -0.05 - i * 0.032, 0.04 + i * 0.072],
        [0, 0, Math.PI / 2]
      );
    }
    s.position.set(mirrorX * 0.3, 0, mirrorX > 0 ? 0.08 : -0.06);
    s.rotation.y = mirrorX * -0.14;
    return s;
  }

  g.add(buildOneShoe(-1));
  g.add(buildOneShoe(1));
  return g;
}

// =============================================================================
// FALLBACK — Obiect de Galerie Photo-Relief 2.5D PBR (cu imagine) sau Cutie Atelier
// =============================================================================
function buildGenericObiect(eticheta = "Vanzare", produs = null) {
  const g = new THREE.Group();
  const primaryColor =
    eticheta === "Donatie"
      ? PALETA.heritageOlive
      : eticheta === "Schimb"
        ? PALETA.bronzeDark
        : PALETA.mineralClay;

  const hasPhoto =
    typeof produs?.imagine === "string" && produs.imagine.trim().length > 0;

  if (hasPhoto) {
    const walnutMat = woodMat("dark", { roughness: 0.62, clearcoat: 0.24 });
    const frameMat = tagMat(
      physMat(primaryColor, 0.36, 0.14, {
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
      }),
      { paintRole: "primary" }
    );
    const bronzeMat = tagMat(
      physMat(PALETA.bronze, 0.26, 0.9, {
        bumpMap: getBrushedMetalBump(),
        bumpScale: 0.003,
        roughnessMap: getBrushedMetalRoughness(),
      }),
      { paintRole: "secondary" }
    );
    const photoMat = tagMat(
      physMat(PALETA.alabaster, 0.34, 0.04, {
        bumpMap: getFabricBump(),
        bumpScale: 0.006,
        clearcoat: 0.46,
        clearcoatRoughness: 0.18,
      }),
      {
        photoSurface: true,
        photoBump: true,
        photoBumpScale: 0.028,
        nonMetallic: true,
      }
    );

    // Soclu subțire arhitectural din nuc afumat & bandă bronz mat
    addMesh(g, new RoundedBoxGeometry(1.22, 0.082, 0.46, 4, 0.016), walnutMat, [0, -0.72, 0.02]);
    addMesh(g, new THREE.BoxGeometry(1.16, 0.016, 0.01), bronzeMat, [0, -0.72, 0.252]);

    // Slot dinamic pentru Sculptura 3D decupată după silueta pozei (fallback: placa Photo-Relief 2.5D)
    const sculptureSlot = new THREE.Group();
    sculptureSlot.userData = {
      photoSculptureSlot: true,
      pedestalTopY: -0.678,
    };

    // 2 pini de sprijin din bronz + picior spate de șevalet din nuc (doar pt. fallback-ul placă)
    for (const px of [-0.36, 0.36]) {
      addMesh(sculptureSlot, new THREE.CylinderGeometry(0.016, 0.018, 0.1, 14), bronzeMat, [px, -0.64, 0.12]);
      addMesh(sculptureSlot, new THREE.CylinderGeometry(0.014, 0.014, 0.09, 12), bronzeMat, [px, -0.61, 0.155], [Math.PI / 2, 0, 0]);
    }
    addTubeBetween(sculptureSlot, [0, -0.68, -0.16], [0, 0.14, -0.06], 0.022, walnutMat, 10);
    addMesh(sculptureSlot, new THREE.CylinderGeometry(0.024, 0.024, 0.048, 14), bronzeMat, [0, 0.14, -0.06], [0, 0, Math.PI / 2]);

    // Placă sculpturală provizorie (înlocuită automat de imageMatcher cu volumul 3D pe conturul obiectului)
    const plaque = new THREE.Group();
    plaque.position.set(0, 0.04, 0.04);
    plaque.rotation.x = -0.11;
    // Ramă exterioară șanfrenată în culoarea dominantă extrasă din fotografie
    addMesh(plaque, new RoundedBoxGeometry(1.36, 1.36, 0.096, 5, 0.026), frameMat, [0, 0, 0]);
    // Contur interior fin din bronz mat
    addMesh(plaque, new RoundedBoxGeometry(1.24, 1.24, 0.1, 3, 0.012), bronzeMat, [0, 0, 0.002]);
    // Față frontală Photo-Relief 2.5D (primește photoTexture + bumpTexture din imageMatcher)
    addMesh(plaque, new THREE.PlaneGeometry(1.18, 1.18), photoMat, [0, 0, 0.055]);
    // Spate finisat în nuc cu medalion bronz de atelier
    addMesh(plaque, new RoundedBoxGeometry(1.2, 1.2, 0.012, 2, 0.004), walnutMat, [0, 0, -0.048]);
    addMesh(plaque, new THREE.CylinderGeometry(0.088, 0.088, 0.012, 24), bronzeMat, [0, 0.24, -0.055], [Math.PI / 2, 0, 0]);
    sculptureSlot.add(plaque);
    g.add(sculptureSlot);

    return g;
  }

  // Fallback fără imagine: cutie de atelier îmbrăcată în in natural & sigiliu bronz mat
  const boxMat = physMat(PALETA.linen, 0.82, 0.03, {
    bumpMap: getFabricBump(),
    bumpScale: 0.009,
    roughnessMap: getFabricRoughness(),
  });
  const ribbonMat = tagMat(
    physMat(primaryColor, 0.72, 0.06, {
      bumpMap: getFabricBump(),
      bumpScale: 0.006,
      roughnessMap: getFabricRoughness(),
      sheen: 0.32,
    }),
    { paintRole: "primary", nonMetallic: true }
  );
  const sealMat = tagMat(
    physMat(PALETA.bronze, 0.28, 0.88, {
      bumpMap: getBrushedMetalBump(),
      bumpScale: 0.003,
      roughnessMap: getBrushedMetalRoughness(),
    }),
    { paintRole: "secondary" }
  );

  addMesh(g, new RoundedBoxGeometry(1.12, 0.88, 1.12, 4, 0.032), boxMat, [0, -0.06, 0]);
  addMesh(g, new RoundedBoxGeometry(1.17, 0.22, 1.17, 4, 0.032), boxMat, [0, 0.42, 0]);
  addMesh(g, new RoundedBoxGeometry(1.19, 0.96, 0.14, 2, 0.01), ribbonMat, [0, 0.02, 0]);
  addMesh(g, new RoundedBoxGeometry(0.14, 0.96, 1.19, 2, 0.01), ribbonMat, [0, 0.02, 0]);
  addMesh(g, new THREE.TorusGeometry(0.16, 0.036, 14, 28), ribbonMat, [-0.13, 0.61, 0], [0.4, 0.3, 0.2]);
  addMesh(g, new THREE.TorusGeometry(0.16, 0.036, 14, 28), ribbonMat, [0.13, 0.61, 0], [0.4, -0.3, -0.2]);
  addMesh(g, new THREE.CylinderGeometry(0.115, 0.115, 0.036, 24), sealMat, [0, 0.06, 0.58], [Math.PI / 2, 0, 0]);

  return g;
}

export const MODEL_LABELS = {
  bicicleta: "Bicicletă 3D",
  carte: "Culegere 3D",
  monitor: "Monitor LCD 3D",
  oale: "Set oale inox 3D",
  aspirator: "Aspirator vertical 3D",
  chitara: "Chitară acustică 3D",
  patut: "Pătuț bebe 3D",
  espressor: "Espressor cafea 3D",
  anvelope: "Set anvelope 3D",
  rucsac: "Rucsac munte 3D",
  trotineta: "Trotinetă electrică 3D",
  lustra: "Lustră modernă 3D",
  biblioteca: "Bibliotecă lemn 3D",
  skateboard: "Skateboard 3D",
  pahare: "Pahare cristal 3D",
  lumanare: "Lumânare parfumată 3D",
  telefon: "Smartphone 3D",
  ceas: "Ceas de mână 3D",
  scaun: "Scaun design 3D",
  camera: "Aparat foto 3D",
  planta: "Plantă în ghiveci 3D",
  casti: "Căști audio 3D",
  incaltaminte: "Încălțăminte 3D",
  generic: "Obiect Târg Local 3D",
};

export function detecteazaTipModel3D(produs) {
  const text = `${produs?.titlu ?? ""} ${produs?.descriere ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (/lumanar|candel|ceara\s*parfum|parfumat/.test(text)) return "lumanare";
  if (/biciclet|mtb|cursier|velo\b|bmx|pegas|mountain\s*bike/.test(text)) return "bicicleta";
  if (/trotinet|e-?scooter|scooter/.test(text)) return "trotineta";
  if (/skate|longboard|penny\s*board|cruiser/.test(text)) return "skateboard";
  if (/chitar|ukulele|acustic|mandolin/.test(text)) return "chitara";
  if (/telefon|smartphone|iphone|samsung|pixel|xiaomi|mobil\b/.test(text)) return "telefon";
  if (/ceas|smartwatch|watch|casio|seiko|rolex/.test(text)) return "ceas";
  if (/scaun|fotoliu|taburet/.test(text)) return "scaun";
  if (/aparat\s*foto|camera\s*foto|dslr|mirrorless|canon|nikon|fujifilm|obiectiv\s*foto/.test(text)) return "camera";
  if (/planta|ghiveci|floare|bonsai|cactus|ficus|monstera|orhidee/.test(text)) return "planta";
  if (/casti|headphone|airpods|earbuds|audio\s*studio/.test(text)) return "casti";
  if (/adidasi|pantofi|ghete|bocanci|sneaker|tenisi|cizme|incaltamint/.test(text)) return "incaltaminte";
  if (/monitor|laptop|ecran|display|tv\b|televizor|macbook|imac/.test(text)) return "monitor";
  if (/espressor|expresor|cafea|cafetier|moka|barista/.test(text)) return "espressor";
  if (/oale|oala|cratic|cratit|tiga|inox|ceaun|ibric/.test(text)) return "oale";
  if (/aspirator|dyson|vacuum/.test(text)) return "aspirator";
  if (/patut|bebe|leagan/.test(text)) return "patut";
  if (/anvelop|cauciuc|roti\b|jante|pneu/.test(text)) return "anvelope";
  if (/rucsac|ghiozdan|geanta|troler|valiz|sac\s*munte/.test(text)) return "rucsac";
  if (/lustr|lampa|veioz|bec\b|aplica|pendul|candelabr|lampadar/.test(text)) return "lustra";
  if (/bibliotec|dulap|raft|etajer|comoda|noptier|scrin|mobil/.test(text)) return "biblioteca";
  if (/pahar|cristal|ceasc|caraf|vesel|farfuri|boluri|vase\b/.test(text)) return "pahare";
  if (/culeger|carte|carti|manual|roman|album|encicloped|dictionar|atlas|volum/.test(text)) return "carte";
  return "generic";
}

export function normalizeazaObiect3D(object, targetSize = 2.0) {
  const wrapper = new THREE.Group();
  wrapper.add(object);
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetSize / maxDim;
  object.scale.multiplyScalar(scale);
  object.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  return wrapper;
}

export function createProductMesh3D(produs, targetSize = 2.0) {
  const tip = detecteazaTipModel3D(produs);
  let raw;
  switch (tip) {
    case "bicicleta":
      raw = buildBicicleta();
      break;
    case "carte":
      raw = buildCarte();
      break;
    case "monitor":
      raw = buildMonitor();
      break;
    case "oale":
      raw = buildOale();
      break;
    case "aspirator":
      raw = buildAspirator();
      break;
    case "chitara":
      raw = buildChitara();
      break;
    case "patut":
      raw = buildPatut();
      break;
    case "espressor":
      raw = buildEspressor();
      break;
    case "anvelope":
      raw = buildAnvelope();
      break;
    case "rucsac":
      raw = buildRucsac();
      break;
    case "trotineta":
      raw = buildTrotineta();
      break;
    case "lustra":
      raw = buildLustra();
      break;
    case "biblioteca":
      raw = buildBiblioteca();
      break;
    case "skateboard":
      raw = buildSkateboard();
      break;
    case "pahare":
      raw = buildPahare();
      break;
    case "lumanare":
      raw = buildLumanare();
      break;
    case "telefon":
      raw = buildTelefon();
      break;
    case "ceas":
      raw = buildCeas();
      break;
    case "scaun":
      raw = buildScaun();
      break;
    case "camera":
      raw = buildCameraFoto();
      break;
    case "planta":
      raw = buildPlanta();
      break;
    case "casti":
      raw = buildCasti();
      break;
    case "incaltaminte":
      raw = buildIncaltaminte();
      break;
    default:
      raw = buildGenericObiect(produs?.eticheta, produs);
      break;
  }
  const normalized = normalizeazaObiect3D(raw, targetSize);
  normalized.userData.modelType = tip;
  applyImageMatchToObject(normalized, produs);
  return normalized;
}

const DISPOSE_TEXTURE_KEYS = [
  "map",
  "bumpMap",
  "roughnessMap",
  "metalnessMap",
  "normalMap",
  "alphaMap",
  "aoMap",
  "emissiveMap",
  "clearcoatRoughnessMap",
];

export function disposeObject3D(root) {
  if (!root) return;
  root.userData = root.userData || {};
  root.userData.disposed = true;

  const geometries = new Set();
  const materials = new Set();
  root.traverse((node) => {
    node.userData = node.userData || {};
    node.userData.disposed = true;
    if (node.isInstancedMesh) node.dispose();
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) {
      if (Array.isArray(node.material)) {
        node.material.forEach((m) => materials.add(m));
      } else {
        materials.add(node.material);
      }
    }
  });
  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => {
    for (const key of DISPOSE_TEXTURE_KEYS) {
      const tex = mat[key];
      if (tex && !tex.userData?.shared) {
        tex.dispose();
      }
    }
    mat.dispose();
  });
}
