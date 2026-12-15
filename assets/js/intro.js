/*
 * First-visit intro: "ditch the spreadsheet".
 *
 * The screen fills up as a commission spreadsheet (VLOOKUPs, #REF!, "ask
 * Dave"), gets selected and deleted, collapses into one green line, and the
 * hero headline opens out of that line before settling into its place on the
 * page.
 *
 * Whether it plays is decided by the inline script in <head>, before first
 * paint, by adding `intro` and `intro-pre` to <html>: first visit only (a
 * localStorage flag), never with reduced motion on, never on a #hash link.
 * This file only plays it. If it bails or is skipped, the page is simply shown.
 *
 *   ?intro=1          play it again, even if already seen
 *   ?intro=0          never play it
 *   ?intro=1&at=1900  hold on the frame at 1900ms (for screenshots)
 *
 * The headline text is read from the real <h1>, including however it wraps at
 * this width, so changing the copy or its breakpoints needs no change here.
 * Any click, key, scroll or resize skips straight to the page.
 */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("intro-pre")) return;
  window.__rastroIntro = true; // tells the <head> failsafe we are running

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const stage = $("#intro");
  const h1 = $(".hero-copy h1");
  if (!stage || !h1 || !h1.animate) {
    root.classList.remove("intro-pre");
    return;
  }
  try {
    localStorage.setItem("rastro-intro", "1");
  } catch (e) {}

  const HOLD_AT = +new URLSearchParams(location.search).get("at") || 0;
  const GRID = 40; // the site's background grid
  const OUT = "cubic-bezier(.16,1,.3,1)";
  const IN = "cubic-bezier(.6,0,.9,.3)";
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const px = (v) => v + "px";

  // ---- clock ---------------------------------------------------------------
  // One timeline for the DOM animations and the canvas, so holding a frame
  // (?at=) and skipping both behave.
  let t = 0, raf = 0, over = false;
  const queue = [], anims = [];
  const at = (ms, fn) => {
    let i = queue.length;
    while (i > 0 && queue[i - 1].ms > ms) i--;
    queue.splice(i, 0, { ms, fn });
  };
  const anim = (node, frames, opts) => {
    const a = node.animate(frames, Object.assign({ fill: "both" }, opts));
    a.t0 = t;
    anims.push(a);
    return a;
  };
  function step(dt) {
    t += dt;
    while (!over && queue.length && queue[0].ms <= t) queue.shift().fn();
    if (!over) draw();
  }
  function run() {
    if (HOLD_AT) {
      while (!over && t < HOLD_AT) step(1000 / 60);
      anims.forEach((a) => { a.pause(); a.currentTime = t - a.t0; });
      return;
    }
    let last = performance.now();
    const loop = (now) => {
      if (over) return;
      step(Math.min(64, now - last));
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  // ---- stage ---------------------------------------------------------------
  let W = 0, H = 0, ctx = null, shaker = null, wave = null, hit = null, green = [34, 197, 94];
  const original = h1.innerHTML;

  // Ripple through the grid's intersections plus a small screen kick, both
  // fired when the headline opens.
  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (wave) {
      const age = t - wave.t0, LIFE = 1200, WIDTH = 150;
      if (age > LIFE) wave = null;
      else
        for (let gy = 0; gy <= H; gy += GRID)
          for (let gx = 0; gx <= W; gx += GRID) {
            const dx = gx - wave.x, dy = gy - wave.y, d = Math.hypot(dx, dy) || 1;
            const k = 1 - Math.abs(d - age * 1.25) / WIDTH;
            if (k <= 0) continue;
            const f = k * k * (1 - age / LIFE) * 1.1;
            ctx.fillStyle = `rgba(${green[0]},${green[1]},${green[2]},${Math.min(1, f * 0.85)})`;
            ctx.beginPath();
            ctx.arc(gx + 0.5 + (dx / d) * f * 9, gy + 0.5 + (dy / d) * f * 9, 0.9 + f * 1.5, 0, 6.2832);
            ctx.fill();
          }
    }
    let x = 0, y = 0;
    if (hit) {
      const a = t - hit.t0, env = hit.amp * Math.exp(-a / 105);
      if (a > 800) hit = null;
      else { y = env * Math.cos(a / 23); x = env * 0.35 * Math.sin(a / 16); }
    }
    shaker.style.transform = Math.abs(x) + Math.abs(y) > 0.15 ? `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)` : "";
  }

  function finish() {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    anims.forEach((a) => a.cancel());
    anims.length = 0; queue.length = 0;
    stage.textContent = "";
    h1.innerHTML = original;
    h1.style.visibility = "";
    root.classList.remove("intro-pre"); // `intro` stays, so the CSS load-in doesn't replay
    SKIP_ON.forEach((ev) => removeEventListener(ev, skip, true));
    removeEventListener("resize", onResize);
  }
  const SKIP_ON = ["pointerdown", "keydown", "wheel", "touchmove"];
  const skip = () => finish();
  let startW = innerWidth;
  // Phones fire resize when the address bar hides, so only a width change counts.
  const onResize = () => { if (innerWidth !== startW) finish(); };

  function play() {
    if (over) return;
    if (scrollY > 2) return finish();
    W = innerWidth; H = innerHeight; startW = W;
    const cssVar = (n) => getComputedStyle(root).getPropertyValue(n).trim();
    const hex = cssVar("--green").replace("#", "");
    if (hex.length === 6) green = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

    // -- the headline's words and the lines it really wraps to at this width
    const words = [];
    let html = "";
    h1.childNodes.forEach((n) => {
      if (n.nodeName === "BR") { html += "<br>"; return; }
      const isGreen = n.nodeName === "EM";
      n.textContent.split(/\s+/).filter(Boolean).forEach((txt) => {
        words.push({ text: txt, green: isGreen });
        html += isGreen ? `<em class="intro-hw">${txt}</em> ` : `<span class="intro-hw">${txt}</span> `;
      });
    });
    if (!words.length) return finish();
    h1.innerHTML = html;
    const lines = [];
    let top = null;
    h1.querySelectorAll(".intro-hw").forEach((e, i) => {
      const y = e.getBoundingClientRect().top;
      if (top === null || Math.abs(y - top) > 4) { lines.push([]); top = y; }
      words[i].line = lines.length - 1;
      words[i].idx = lines[lines.length - 1].length;
      lines[lines.length - 1].push(words[i]);
    });

    // -- stage: canvas for the ripple, a layer for the spreadsheet, the big headline
    const cover = $(".intro-cover", stage) || stage.appendChild(el("div", "intro-cover"));
    shaker = el("div", "intro-shaker");
    const cv = el("canvas", "intro-fx"), layer = el("div", "intro-layer"), big = el("div", "intro-big");
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = px(W); cv.style.height = px(H);
    ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    shaker.append(cv, layer, big);
    stage.append(shaker);

    const hs = getComputedStyle(h1), realFont = parseFloat(hs.fontSize);
    big.style.fontFamily = hs.fontFamily;
    big.style.fontWeight = hs.fontWeight;
    big.style.lineHeight = parseFloat(hs.lineHeight) / realFont || 1.15;
    big.style.letterSpacing = (parseFloat(hs.letterSpacing) || 0) / realFont + "em";
    lines.forEach((ln) => {
      const l = el("span", "intro-ln");
      ln.forEach((w, i) => {
        if (i) l.append(" ");
        w.el = el("span", "intro-w" + (w.green ? " is-green" : ""));
        w.inner = el("span", "intro-wi", w.text);
        w.el.append(w.inner);
        l.append(w.el);
      });
      big.append(l);
    });
    // As large as fits, centred a little above the middle.
    big.style.fontSize = "100px";
    const w100 = big.getBoundingClientRect().width;
    const lh = parseFloat(big.style.lineHeight);
    const bigFont = Math.min((100 * Math.min(W * 0.86, 1280)) / w100, H * 0.19, (H * 0.5) / (lines.length * lh));
    big.style.fontSize = px(bigFont);
    const b0 = big.getBoundingClientRect();
    const bigX = (W - b0.width) / 2, bigY = (H - b0.height) / 2 - H * 0.04;
    big.style.left = px(bigX); big.style.top = px(bigY);

    // Lines before `split` open upward out of the green line, the rest downward.
    const lineEls = big.querySelectorAll(".intro-ln"), split = Math.ceil(lines.length / 2);
    words.forEach((w) => {
      w.above = w.line < split;
      w.el.classList.add(w.above ? "mask-bot" : "mask-top");
      w.inner.style.transform = `translateY(${w.above ? 112 : -112}%)`;
    });
    const B = big.getBoundingClientRect(), cx = B.left + B.width / 2;
    const cy = lineEls[split] ? lineEls[split].getBoundingClientRect().top : B.bottom;

    // -- the spreadsheet. Phones get narrower columns and a slim row-number gutter.
    const small = W < 560, CW = small ? 104 : 120, CH = 40, X0 = small ? 40 : CW;
    const cols = Math.ceil((W - X0) / CW) + 1, rows = Math.ceil(H / CH);
    const colX = (c) => (c ? X0 + (c - 1) * CW : 0), colW = (c) => (c ? CW : X0);
    const sheet = el("div", "intro-sheet"), rules = el("div", "intro-rules");
    rules.style.backgroundSize = `${CW}px ${CH}px`;
    rules.style.backgroundPosition = `${X0}px 0`;
    if (small) sheet.style.fontSize = "11px";
    sheet.append(rules);
    layer.append(sheet);
    const NAMES = ["J. Rivera", "T. Marsh", "A. Okafor", "D. Nguyen", "S. Patel", "M. Lopez", "K. Brandt", "R. Hale", "C. Ortiz", "B. Whitlock"];
    const FORMULAS = ["=VLOOKUP(B7,Reps!A:F,4,0)", '=SUMIF(D:D,"sold",F:F)', "=IF(G12>40,H12*.22,H12*.18)", "=B9*0.2-C9", "=INDEX(Tiers!C:C,MATCH(E4,…", "=F3+F4-F5", "=IFERROR(H8/H9,0)"];
    const NOTES = ["cancelled?", "ask Dave", "override??", "recheck", "paid twice", "backend TBD", "housing?", "v7 FINAL", "clawback", "who sold this"];
    const ERRORS = ["#REF!", "#N/A", "#VALUE!", "#DIV/0!", "#NAME?"];
    const money = () => "$" + (rnd(40, 9200) | 0).toLocaleString("en-US") + ".00";
    const cells = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        let txt, cls = "intro-cell";
        if (r === 0) { if (!c) continue; txt = String.fromCharCode(64 + c); cls += " is-hdr"; }
        else if (c === 0) { txt = String(r); cls += " is-hdr"; }
        else {
          if (Math.random() > 0.8) continue;
          const kind = (c - 1) % 5;
          if (kind === 0) { txt = pick(NAMES); cls += " is-name"; }
          else if (kind === 1 || kind === 3) { const neg = Math.random() < 0.18; txt = (neg ? "-" : "") + money(); cls += " is-num" + (neg ? " is-neg" : ""); }
          else if (kind === 2) txt = pick(FORMULAS);
          else txt = pick(NOTES);
        }
        const d = el("div", cls, txt);
        d.style.left = px(colX(c)); d.style.top = px(r * CH); d.style.width = px(colW(c));
        if (!c && small) d.style.padding = "0";
        sheet.append(d);
        cells.push({ el: d, x: colX(c) + colW(c) / 2, y: r * CH + CH / 2, data: r > 0 && c > 0 });
      }
    const file = el("div", "intro-file", "commissions_v7_FINAL (2).xlsx");
    const sel = el("div", "intro-sel");
    sheet.append(file, sel);

    // -- timeline (ms)
    const SELECT = 1500, DELETE = 1800, OPEN = 2240, DOCK = OPEN + 980, TRAVEL = 760;

    // it fills in, faster and faster…
    anim(rules, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 60 });
    anim(file, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 160 });
    const order = cells.slice().sort(() => Math.random() - 0.5);
    order.forEach((c, i) =>
      anim(c.el, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 70,
        delay: c.data ? 120 + 880 * Math.pow(i / order.length, 0.75) : rnd(60, 220),
      }));
    // …then it starts breaking
    order.filter((c) => c.data).slice(0, Math.round(order.length * 0.17)).forEach((c) =>
      at(rnd(880, 1420), () => {
        c.el.textContent = pick(ERRORS);
        c.el.classList.add("is-err");
        anim(c.el, [{ opacity: 1, transform: "translateX(-3px)" }, { opacity: 1, transform: "translateX(3px)" }, { opacity: 1, transform: "none" }], { duration: 150 });
      }));

    const all = { left: px(X0), top: px(CH), width: px(W - X0 + 2), height: px(H - CH + 2) };
    const beam = { left: px(B.left), top: px(cy - 1), width: px(B.width), height: px(2) };
    // select all
    at(SELECT, () =>
      anim(sel, [{ opacity: 1, left: px(X0), top: px(CH), width: px(CW), height: px(CH) }, { opacity: 1, ...all }], { duration: 240, easing: "cubic-bezier(.3,0,.2,1)" }));
    // delete: everything collapses into one line
    at(DELETE, () => {
      const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
      cells.forEach((c) => {
        const dx = cx - c.x, dy = cy - c.y;
        anim(c.el, [
          { opacity: 1, transform: "translate(0,0) scale(1)" },
          { opacity: 1, offset: 0.7 },
          { opacity: 0, transform: `translate(${dx}px,${dy}px) scale(.05)` },
        ], { duration: 400, delay: (1 - Math.hypot(dx, dy) / far) * 40, easing: IN });
      });
      anim(sel, [{ opacity: 1, ...all }, { opacity: 1, ...beam }], { duration: 440, easing: IN });
      anim(rules, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
      anim(file, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 });
    });
    // the headline opens out of the line
    at(OPEN, () => {
      hit = { t0: t, amp: 6 };
      wave = { t0: t, x: cx, y: cy };
      sel.classList.add("is-beam");
      words.forEach((w) =>
        anim(w.inner, [{ transform: `translateY(${w.above ? 112 : -112}%)` }, { transform: "translateY(0)" }], { duration: 680, delay: 50 + w.idx * 60, easing: OUT }));
      anim(sel, [{ opacity: 1, ...beam, transform: "scaleX(1)" }, { opacity: 1, ...beam, transform: "scaleX(0)" }], { duration: 480, delay: 430, easing: "cubic-bezier(.7,0,.2,1)" });
    });
    // hand off: the headline travels to its place while the page comes in behind it
    at(DOCK, () => {
      const to = h1.getBoundingClientRect(); // measured now, in case the hero reflowed
      const dock = `translate(${to.left - bigX}px,${to.top - bigY}px) scale(${parseFloat(getComputedStyle(h1).fontSize) / bigFont})`;
      anim(big, [{ transform: "none" }, { transform: dock }], { duration: TRAVEL, easing: "cubic-bezier(.7,0,.2,1)" });
      anim(cover, [{ opacity: 1 }, { opacity: 0 }], { duration: 520, delay: 180, easing: "ease" });
      const up = (node, delay, y) =>
        node && anim(node, [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: "translateY(0)" }], { duration: 700, delay: 380 + delay, easing: OUT });
      up($("body > nav"), 0, -10);
      up($(".hero-eyebrow"), 60, 14);
      up($(".hero-sub"), 140, 14);
      up($(".hero-cta"), 220, 14);
      const visual = $(".hero-visual");
      if (visual) anim(visual, [{ opacity: 0, transform: "translateY(28px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 1000, delay: 480, easing: OUT });
    });
    at(DOCK + TRAVEL + 30, () => {
      h1.style.visibility = "visible";
      big.style.visibility = "hidden";
      stage.style.pointerEvents = "none"; // the page underneath is usable from here
    });
    at(DOCK + TRAVEL + 1100, finish);

    if (!HOLD_AT) {
      SKIP_ON.forEach((ev) => addEventListener(ev, skip, { capture: true, passive: true }));
      addEventListener("resize", onResize);
    }
    run();
  }

  // Lay out with the real fonts so the hand-off lands exactly, but don't hold
  // the page hostage to a slow font download.
  const safely = () => { try { play(); } catch (e) { finish(); } };
  const fonts = document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load('600 48px "Sora"'), document.fonts.load('400 12px "IBM Plex Mono"')])
    : Promise.resolve();
  Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))]).then(safely, safely);
})();
