/**
 * NOCTIS — Site Configuration
 * Tune section heights, scroll chapter ranges, frame paths/counts,
 * dismantle callout coordinates, and fleet lineup data here.
 */
window.NOCTIS_CONFIG = {
  brand: "NOCTIS",

  layout: {
    mobileBreakpoint: 768,
    maxDevicePixelRatio: 2,
    heroHeightVh: 600,
    dismantleHeightVh: 350,
  },

  preloader: {
    initialHeroFrames: 40,
    concurrency: 6,
    exitFlashMs: 220,
  },

  scrolly: {
    lerp: 0.15,
    heroFadeBlackStart: 0.95,
  },

  cursor: {
    lerp: 0.18,
    clickFlashMs: 120,
  },

  grain: {
    tileSize: 128,
    fps: 8,
  },

  frames: {
    hero: {
      count: 571,
      desktopDir: "assets/frames/hero",
      mobileDir: "assets/frames/hero-mobile",
      prefix: "frame_",
      pad: 4,
      ext: ".webp",
    },
    dismantle: {
      count: 192,
      desktopDir: "assets/frames/dismantle",
      mobileDir: "assets/frames/dismantle-mobile",
      prefix: "frame_",
      pad: 4,
      ext: ".webp",
    },
  },

  hero: {
    hud: {
      speedStart: 0,
      speedEnd: 168,
      speedUnit: "KTS",
      distanceStart: 0.0,
      distanceEnd: 4.2,
      distanceUnit: "KM",
    },
    // Scroll progress windows [0..1] for each text chapter
    chapters: [
      { id: 0, start: 0.0, enterEnd: 0.0, fadeOutStart: 0.085, end: 0.125, interactive: false },
      { id: 1, start: 0.22, enterEnd: 0.27, fadeOutStart: 0.355, end: 0.40, interactive: false },
      { id: 2, start: 0.50, enterEnd: 0.55, fadeOutStart: 0.635, end: 0.68, interactive: false },
      { id: 3, start: 0.80, enterEnd: 0.85, fadeOutStart: 1.0, end: 1.0, interactive: true },
    ],
    // Reduced-motion static chapter frame indices (0%, 35%, 65%, 100%)
    reducedProgressStops: [0, 0.35, 0.65, 1],
  },

  dismantle: {
    calloutRevealStart: 0.70,
    calloutStagger: 0.05,
    calloutFadeSpan: 0.06,
    // Coordinates are percentages [0..100] of the rendered 16:9 aircraft image rect
    callouts: [
      {
        id: "body",
        label: "BODY",
        text: "Carbon composite monocoque",
        dot: { x: 49, y: 27 },
        anchor: { x: 64, y: 15 },
        align: "left",
      },
      {
        id: "light",
        label: "LIGHT",
        text: "Single-line xenon nose signature",
        dot: { x: 65, y: 52 },
        anchor: { x: 76, y: 31 },
        align: "left",
      },
      {
        id: "drive",
        label: "DRIVE",
        text: "Dual axial-flux motors, 14.2 MW",
        dot: { x: 22, y: 63 },
        anchor: { x: 7, y: 76 },
        align: "left",
      },
      {
        id: "battery",
        label: "BATTERY",
        text: "11.4 MWh structural wing-box pack",
        dot: { x: 52, y: 67 },
        anchor: { x: 63, y: 81 },
        align: "left",
      },
    ],
  },

  lineup: {
    defaultOpenId: "n-1",
    hoverDebounceMs: 80,
    placeholderImage: "assets/frames/dismantle/frame_0001.webp",
    models: [
      {
        id: "n-1",
        num: "01",
        name: "N-1",
        tagline: "The flagship electric airliner.",
        image: "assets/fleet/n-1.webp",
        alt: "NOCTIS N-1 matte obsidian graphite electric executive airliner in side profile",
        specs: [
          { label: "RANGE", value: "6,400 KM" },
          { label: "CRUISE", value: "0.88 MACH" },
          { label: "POWER", value: "14.2 MW" },
        ],
        swatches: [
          { name: "Obsidian Graphite", hex: "#14171D" },
          { name: "Asphalt Black", hex: "#07080A" },
          { name: "Fog Titanium", hex: "#6F7580" },
          { name: "Satin Bone", hex: "#EDEAE4" },
        ],
      },
      {
        id: "s",
        num: "02",
        name: "S",
        tagline: "Long-range silence, zero compromise.",
        image: "assets/fleet/s.webp",
        alt: "NOCTIS S satin bone white long-range corporate electric jet in side profile",
        specs: [
          { label: "RANGE", value: "8,200 KM" },
          { label: "CRUISE", value: "0.90 MACH" },
          { label: "POWER", value: "16.0 MW" },
        ],
        swatches: [
          { name: "Satin Bone", hex: "#EDEAE4" },
          { name: "Graphite", hex: "#121418" },
          { name: "Xenon Mist", hex: "#B9CBE2" },
          { name: "Raw Alloy", hex: "#8A8F98" },
        ],
      },
      {
        id: "x",
        num: "03",
        name: "X",
        tagline: "Higher reach, short-field precision.",
        image: "assets/fleet/x.webp",
        alt: "NOCTIS X midnight blue high-wing electric tilt-rotor aircraft in side profile",
        specs: [
          { label: "RANGE", value: "1,850 KM" },
          { label: "CRUISE", value: "0.58 MACH" },
          { label: "POWER", value: "8.4 MW" },
        ],
        swatches: [
          { name: "Midnight Blue", hex: "#101E33" },
          { name: "Asphalt Black", hex: "#07080A" },
          { name: "Graphite", hex: "#2A2F38" },
          { name: "Satin Bone", hex: "#EDEAE4" },
        ],
      },
      {
        id: "r",
        num: "04",
        name: "R",
        tagline: "Built for supersonic night flight.",
        image: "assets/fleet/r.webp",
        alt: "NOCTIS R satin black twin-seat supersonic delta-wing demonstrator with red accents",
        specs: [
          { label: "RANGE", value: "3,400 KM" },
          { label: "CRUISE", value: "1.60 MACH" },
          { label: "POWER", value: "24.0 MW" },
        ],
        swatches: [
          { name: "Stealth Black", hex: "#0E1014" },
          { name: "Taillight Red", hex: "#E1251B" },
          { name: "Carbon Smoke", hex: "#272B33" },
          { name: "Xenon Silver", hex: "#CFE3FF" },
        ],
      },
      {
        id: "one",
        num: "05",
        name: "ONE",
        tagline: "The future, early.",
        image: "assets/fleet/one.webp",
        alt: "NOCTIS ONE liquid silver blended-wing-body hypersonic concept aircraft in side profile",
        specs: [
          { label: "RANGE", value: "CONCEPT" },
          { label: "CRUISE", value: "HYPERSONIC" },
          { label: "POWER", value: "CLASSIFIED" },
        ],
        swatches: [
          { name: "Liquid Silver", hex: "#C8CDD6" },
          { name: "Obsidian", hex: "#121418" },
          { name: "Xenon Chrome", hex: "#CFE3FF" },
          { name: "Bone", hex: "#EDEAE4" },
        ],
      },
    ],
  },
};
