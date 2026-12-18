// Shared: smooth scrolling unless the visitor prefers reduced motion
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const scrollBehavior = () => (reduceMotion.matches ? "auto" : "smooth");
const clamp01 = (n) => Math.min(1, Math.max(0, n));
const root = document.documentElement;

// ---------- Glass nav: a liquid-glass lens slides to the current section ----------
const glassbar = document.querySelector(".glassbar");
const lens = glassbar.querySelector(".glass-lens");
const navLinks = [...glassbar.querySelectorAll(".glass-links a")];
const navSections = navLinks.map((link) => document.querySelector(link.hash));
let currentLink = navLinks[0];

// Only Chromium bends light through an SVG backdrop filter; elsewhere the lens is plain frosted glass
if (navigator.userAgentData?.brands?.some((b) => b.brand === "Chromium")) root.classList.add("has-warp");

const placeLens = () => {
  lens.style.setProperty("--lens-x", `${currentLink.offsetLeft}px`);
  lens.style.setProperty("--lens-w", `${currentLink.offsetWidth}px`);
};

const setCurrentLink = (link) => {
  currentLink = link;
  navLinks.forEach((a) => (a === link ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
  placeLens();
};

const navObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) setCurrentLink(navLinks[navSections.indexOf(entry.target)]);
  });
}, { rootMargin: "-45% 0px -50% 0px" });
navSections.forEach((section) => navObserver.observe(section));
new ResizeObserver(placeLens).observe(glassbar);
document.fonts?.ready.then(placeLens);

// Press: the glass squishes, then springs over to the link you picked
navLinks.forEach((link) => {
  link.addEventListener("pointerdown", () => lens.classList.add("is-pressed"));
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const section = document.querySelector(link.hash);
    section.scrollIntoView({ behavior: scrollBehavior() });
    history.pushState(null, "", link.hash);
    if (!section.hasAttribute("tabindex")) section.setAttribute("tabindex", "-1");
    section.focus({ preventScroll: true });
    setCurrentLink(link);
  });
});
document.addEventListener("pointerup", () => lens.classList.remove("is-pressed"));
document.addEventListener("pointercancel", () => lens.classList.remove("is-pressed"));

glassbar.querySelector(".glass-logo").addEventListener("click", (event) => {
  event.preventDefault();
  navLinks[0].click();
});

// ---------- Scroll: navy fades to white, and the deck of work cards deals itself out ----------
const hero = document.getElementById("home");
const about = document.getElementById("about");
const work = document.getElementById("work");
const deckPin = work.querySelector(".deck-pin");
const deckCards = [...work.querySelectorAll(".stack-item")];
const DECK_END = deckCards.length - 1 + 0.35; // the last card rests a moment before the page moves on
work.style.setProperty("--cards", DECK_END);
deckCards.forEach((card, i) => card.style.setProperty("--z", deckCards.length - i));

const shortScreen = window.matchMedia("(max-height: 619px)");
const setDeck = () => work.classList.toggle("is-deck", !reduceMotion.matches && !shortScreen.matches);
setDeck();
let scrollFrame = 0;

const onScroll = () => {
  scrollFrame = 0;
  const y = window.scrollY;

  // White by the time About reaches the upper third of the screen
  const start = hero.offsetHeight * 0.45;
  const end = Math.max(start + 1, about.offsetTop - window.innerHeight * 0.35);
  const fade = clamp01((y - start) / (end - start));
  root.style.setProperty("--fade", fade.toFixed(3));
  root.classList.toggle("is-light", fade > 0.5);
  glassbar.classList.toggle("is-scrolled", y > 8);

  // Deck position: 0 = first card in front, 1 = second… Each card rests flat before and after it moves
  if (!work.classList.contains("is-deck")) return;
  const raw = clamp01((y - work.offsetTop) / (work.offsetHeight - deckPin.offsetHeight)) * DECK_END;
  const at = Math.min(deckCards.length - 1, Math.floor(raw) + clamp01((raw % 1 - 0.15) / 0.7));
  deckCards.forEach((card, i) => {
    const lift = clamp01(at - i);
    card.style.setProperty("--depth", Math.max(0, i - at).toFixed(4));
    card.style.setProperty("--lift", lift.toFixed(4));
    card.classList.toggle("is-lifting", lift > 0);
    card.classList.toggle("is-gone", lift === 1);
  });
};

const queueScroll = () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(onScroll);
};
window.addEventListener("scroll", queueScroll, { passive: true });
window.addEventListener("resize", queueScroll);
[reduceMotion, shortScreen].forEach((query) => query.addEventListener("change", () => {
  setDeck();
  queueScroll();
}));
onScroll();

// Tabbing to a card that's buried or already dealt brings it to the front
deckCards.forEach((card, i) => card.addEventListener("focusin", (event) => {
  if (!work.classList.contains("is-deck") || !event.target.matches(":focus-visible")) return;
  const travel = work.offsetHeight - deckPin.offsetHeight;
  // Next frame, so it wins over the browser's own scroll-to-focus
  requestAnimationFrame(() => window.scrollTo({ top: Math.ceil(work.offsetTop + (i / DECK_END) * travel), behavior: "auto" }));
}));

// ---------- Tuk-tuk mini-game (in the crochet frame) ----------
const game = document.querySelector(".game");
const canvas = game.querySelector(".game-canvas");
const ctx = canvas.getContext("2d");
const startBtn = game.querySelector(".game-start");
const titleEl = game.querySelector(".game-title");
const hintEl = game.querySelector(".game-hint");
const scoreNow = game.querySelector(".game-now");
const scoreBest = game.querySelector(".game-best");
const statusEl = game.querySelector("[data-game-status]");

const loadImage = (src) => {
  const img = new Image();
  img.src = src;
  img.decode?.().then(() => draw(), () => {});
  return img;
};
const art = {
  body: loadImage("assets/tuktuk/body.webp"),
  rear: loadImage("assets/tuktuk/wheel-rear.webp"),
  front: loadImage("assets/tuktuk/wheel-front.webp"),
  chicken: loadImage("assets/game-chicken.webp"),
};
const ready = (img) => img.complete && img.naturalWidth > 0;

// All sizes are in units of the canvas height (H), so the game scales with the frame
const GROUND = 0.8; // road surface
const TUK_W = 0.34;
const TUK_H = TUK_W * (961 / 1373);
const TUK_X = 0.1;
const CHICK = 0.17;
const GRAVITY = 3.4;
const JUMP = 1.3;

let W = 0;
let H = 0;
let best = Number(localStorage.getItem("tuktuk-best")) || 0;
let state = "ready";
let lastTime = 0;
let loop = 0;
let tukY = 0; // height above the road
let vy = 0;
let speed = 0;
let travelled = 0;
let score = 0;
let spin = 0;
let obstacles = [];
let nextGap = 0;

if (best) scoreBest.textContent = best;
if (window.matchMedia("(hover: none)").matches) hintEl.textContent = "tap to jump";

const resize = () => {
  const box = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round(box.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  W = box.width;
  H = box.height;
  draw();
};
new ResizeObserver(resize).observe(canvas);

const cloud = (x, y, s) => {
  ctx.beginPath();
  ctx.ellipse(x, y, s, s * 0.45, 0, 0, Math.PI * 2);
  ctx.ellipse(x - s * 0.55, y + s * 0.1, s * 0.6, s * 0.32, 0, 0, Math.PI * 2);
  ctx.ellipse(x + s * 0.6, y + s * 0.12, s * 0.55, s * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
};

// Wraps a scrolling position so scenery repeats forever
const wrap = (x, span) => ((x % span) + span) % span;

const draw = () => {
  if (!W) return;
  const road = GROUND * H;

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, road);
  sky.addColorStop(0, "#9CC3EE");
  sky.addColorStop(1, "#E4F0FB");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, road);

  // Clouds drift slower than the road (parallax)
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  [[0.15, 0.18, 0.07], [0.55, 0.12, 0.09], [0.85, 0.26, 0.06], [1.2, 0.2, 0.08]].forEach(([cx, cy, s]) => {
    cloud(wrap(cx * W - travelled * 0.12 * H, W * 1.4) - W * 0.2, cy * H, s * H);
  });

  // Far hills
  ctx.fillStyle = "#8FCB7E";
  ctx.beginPath();
  ctx.moveTo(0, road);
  for (let x = 0; x <= W; x += 8) {
    const t = (x + travelled * 0.3 * H) / H;
    ctx.lineTo(x, road - H * (0.08 + 0.04 * Math.sin(t * 3.1) + 0.03 * Math.sin(t * 7.3)));
  }
  ctx.lineTo(W, road);
  ctx.fill();

  // Road + moving centre dashes
  ctx.fillStyle = "#5A5F73";
  ctx.fillRect(0, road, W, H - road);
  ctx.fillStyle = "#4CAF50";
  ctx.fillRect(0, road - H * 0.012, W, H * 0.02);
  ctx.fillStyle = "#F6F1E6";
  const dash = H * 0.12;
  const dashY = road + (H - road) * 0.5 - H * 0.008;
  for (let x = -wrap(travelled * H, dash * 2); x < W; x += dash * 2) ctx.fillRect(x, dashY, dash, H * 0.016);

  // Chickens
  obstacles.forEach((o) => {
    const size = CHICK * H;
    const bob = state === "playing" && !reduceMotion.matches ? Math.sin(o.x * 40) * H * 0.006 : 0;
    if (ready(art.chicken)) ctx.drawImage(art.chicken, o.x * H, road - size + bob + H * 0.01, size, size);
  });

  // Tuk-tuk: wheels under the body, rolling by distance driven
  const w = TUK_W * H;
  const h = TUK_H * H;
  const x = TUK_X * W;
  const top = road - h * 0.94 - tukY * H + H * 0.005;
  const wheel = w * 0.1777;
  [[art.rear, 0.1253, 0.6868], [art.front, 0.7662, 0.6785]].forEach(([img, wx, wy]) => {
    if (!ready(img)) return;
    ctx.save();
    ctx.translate(x + w * wx + wheel / 2, top + h * wy + wheel / 2);
    ctx.rotate(spin);
    ctx.drawImage(img, -wheel / 2, -wheel / 2, wheel, wheel);
    ctx.restore();
  });
  if (ready(art.body)) ctx.drawImage(art.body, x, top, w, h);
};

// Hit boxes are trimmed so a near miss feels fair
const hits = (o) => {
  const tx = (TUK_X * W) / H;
  const tukBox = { l: tx + TUK_W * 0.12, r: tx + TUK_W * 0.88, b: tukY + 0.02 };
  const cl = o.x + CHICK * 0.2;
  const cr = o.x + CHICK * 0.8;
  return tukBox.r > cl && tukBox.l < cr && tukBox.b < CHICK * 0.75;
};

const spawn = () => {
  obstacles.push({ x: W / H + 0.05 });
  // Room to land between chickens grows a little with speed
  nextGap = speed * (0.95 + Math.random() * 1.1) + 0.55;
};

const step = (time) => {
  const dt = Math.min(0.033, (time - lastTime) / 1000 || 0);
  lastTime = time;

  speed = Math.min(1.9, speed + dt * 0.03);
  const move = speed * dt;
  travelled += move;
  spin += (move * H) / ((TUK_W * H * 0.1777) / 2);
  score = Math.floor(travelled * 10);
  scoreNow.textContent = score;

  vy -= GRAVITY * dt;
  tukY = Math.max(0, tukY + vy * dt);
  if (tukY === 0) vy = 0;

  obstacles.forEach((o) => (o.x -= move));
  obstacles = obstacles.filter((o) => o.x > -CHICK);
  nextGap -= move;
  if (nextGap <= 0) spawn();

  draw();
  if (obstacles.some(hits)) return crash();
  loop = requestAnimationFrame(step);
};

const setState = (next) => {
  state = next;
  game.dataset.state = next;
};

const start = () => {
  tukY = 0;
  vy = 0;
  speed = 0.85;
  travelled = 0;
  obstacles = [];
  nextGap = 1.2;
  setState("playing");
  game.focus({ preventScroll: true });
  lastTime = performance.now();
  cancelAnimationFrame(loop);
  loop = requestAnimationFrame(step);
};

const showScreen = (title, sub, button) => {
  titleEl.innerHTML = `${title}<span>${sub}</span>`;
  startBtn.textContent = button;
};

const crash = () => {
  cancelAnimationFrame(loop);
  if (score > best) {
    best = score;
    localStorage.setItem("tuktuk-best", best);
    scoreBest.textContent = best;
  }
  setState("over");
  showScreen("BUK!", `score ${score} · best ${best}`, "PLAY AGAIN");
  statusEl.textContent = `Crashed into a chicken. Score ${score}, best ${best}.`;
  startBtn.focus({ preventScroll: true });
};

const pause = () => {
  if (state !== "playing") return;
  cancelAnimationFrame(loop);
  setState("paused");
  showScreen("PAUSED", `score ${score}`, "RESUME");
};

const resume = () => {
  setState("playing");
  game.focus({ preventScroll: true });
  lastTime = performance.now();
  loop = requestAnimationFrame(step);
};

const jump = () => {
  if (state === "playing" && tukY === 0) vy = JUMP;
};

game.tabIndex = -1;
startBtn.addEventListener("click", () => (state === "paused" ? resume() : start()));
canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  jump();
});
document.addEventListener("keydown", (event) => {
  if (state !== "playing") return;
  if (event.key === " " || event.key === "ArrowUp" || event.key === "w") {
    event.preventDefault(); // don't scroll the page while playing
    jump();
  }
  if (event.key === "Escape" || event.key === "p") pause();
});

// Pause when the game scrolls out of view or the tab is hidden
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) pause();
}, { threshold: 0.3 }).observe(game);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});

// ---------- About: pop the passport stamps in once as the trail scrolls into view ----------
const stampTrail = document.querySelector(".stamp-trail");
if (stampTrail && !reduceMotion.matches) {
  stampTrail.classList.add("will-pop");
  new IntersectionObserver((entries, observer) => {
    if (!entries[0].isIntersecting) return;
    stampTrail.classList.add("is-in");
    observer.disconnect();
  }, { threshold: 0.4 }).observe(stampTrail);
}
