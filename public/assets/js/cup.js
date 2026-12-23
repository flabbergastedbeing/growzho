/*
 * Hairline cup and saucer: a companion to the About camera, drawn with the same engine (window.HL),
 * the same line weights and the same palette. Shown in the "Café & restaurant" sector.
 *
 * A cup of coffee (a leaf of latte art on top) on a saucer, with three wisps of steam. The pointer's x turns the
 * cup on its saucer, so the handle swings round from the right toward the viewer and back; it springs back to
 * rest when the pointer leaves. The cup and saucer are round, so only the handle (and its draw order) changes.
 */
(function () {
var HL = window.HL;
if (!HL) return;
const { Cam, circ, clamp, fit, hull, mk, open, poly, pointer, proj, rad, register, ringAt, run, spring, stepS, disposer } = HL;

// profile, in world units (z up). The bowl curves out from its foot to the rim.
const FOOT = 7.2, FZ0 = 4.2, FZ1 = 5.4;              // cup foot ring
const RB = 8.2, ZB = 5.4, RT = 15.4, ZT = 21.5;       // bowl: radius at the bottom and at the rim
const LIP = 0.9, COFFEE = 18.6;                        // rim thickness, coffee level
const rAt = (z) => { const t = clamp((z - ZB) / (ZT - ZB), 0, 1); return RB + (RT - RB) * (1 - (1 - t) * (1 - t)); };
const SR = 27, SZ = 3.4, SW = 11.6, SFZ = 1.2;        // saucer: rim radius and height, well radius, foot height
const H0 = -22, BACK = 68, FWD = 32, TUBE = 1.35;     // handle: rest angle (deg), how far it swings back / toward us, thickness

function mount({ stage, svg }) {
  const bag = disposer();
  const C = Cam(45, 0.5, 3.35);
  const reach = [];
  for (const a of [0, 90, 180, 270]) { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); reach.push([SR * c, SR * s, 0], [SR * c, SR * s, SZ], [RT * c, RT * s, ZT + 13]); }
  fit(C, reach, 200, 164);
  const P = proj(C), S = Math.sin(C.az), K = Math.cos(C.az);
  const front = (q) => q.nu * S + q.nv * K >= -1e-6;
  const ring = (r, n = 64) => circ(r, n);
  const at = (r, z, n) => ringAt(P, ring(r, n), z);
  const arcFront = (r, z) => open(ringAt(P, run(ring(r), front), z));

  const g = mk("g", {}, svg);

  // saucer: foot, then the sloped body up to the rim, its rim, the dish and the well the cup sits in
  mk("path", { class: "sil", d: poly(hull(at(SW - 1.2, 0).concat(at(SW - 1.2, SFZ), at(SW, SFZ), at(SR, SZ), at(SR, SZ - 0.9)))) }, g);
  mk("path", { class: "nf lo", d: arcFront(SW - 1.2, SFZ) + arcFront(SR, SZ - 0.9) }, g);
  mk("path", { class: "nf", d: poly(at(SR, SZ)) }, g);                       // rim
  mk("path", { class: "nf lo", d: poly(at(SR - 2.4, SZ - 0.5)) }, g);        // where the rim turns down into the dish
  mk("path", { class: "nf lo", d: poly(at(SW + 0.6, SFZ + 0.5)) }, g);       // the well

  const back = mk("g", {}, g);                                              // the handle, when it's behind the cup
  // cup: foot, bowl, rim
  const zs = []; for (let z = ZB; z <= ZT + 1e-6; z += (ZT - ZB) / 12) zs.push(z);
  mk("path", { class: "sil", d: poly(hull(at(FOOT, FZ0).concat(at(FOOT, FZ1), ...zs.map((z) => at(rAt(z), z))))) }, g);
  mk("path", { class: "nf lo", d: arcFront(FOOT, FZ1) + arcFront(rAt(ZB + 0.8), ZB + 0.8) + arcFront(rAt(ZT - 3.2), ZT - 3.2) }, g);
  mk("path", { class: "nf hi", d: poly(at(RT, ZT)) }, g);                   // outer rim
  // inside: the far inner wall down to the coffee, the coffee surface, a leaf of latte art
  const inner = RT - LIP, cx = P(0, 0, ZT), ra = inner * C.S, rb = inner * C.S * C.k;
  const belowRim = (p) => { const u = (p[0] - cx[0]) / ra; return Math.abs(u) < 1 && p[1] > cx[1] + rb * Math.sqrt(1 - u * u) - 0.4; };
  const coffee = at(rAt(COFFEE) - LIP, COFFEE, 96);
  const seen = []; let cur = [];
  coffee.forEach((p) => { if (belowRim(p)) { if (cur.length) seen.push(cur); cur = []; } else cur.push(p); });
  if (cur.length) seen.push(cur);
  mk("path", { class: "nf", d: poly(at(inner, ZT)) }, g);                   // inner rim
  mk("path", { class: "nf lo", d: seen.filter((s) => s.length > 1).map(open).join("") }, g);
  const leaf = [];
  for (let k = 0; k <= 24; k++) { const t = k / 24 * Math.PI * 2; leaf.push(P(6.2 * Math.cos(t) + 1, 4.2 * Math.sin(t) * Math.sin(t / 2 + 0.6) - 0.8, COFFEE)); }
  const vein = [P(-5, 0, COFFEE), P(7.4, 0.4, COFFEE)];
  const fern = [-2.4, 0.2, 2.8].map((x) => open([P(x, -2.6, COFFEE), P(x + 1.6, 0.1, COFFEE), P(x, 2.8, COFFEE)])).join("");
  mk("path", { class: "nf lo", d: poly(leaf) + open(vein) + fern }, g);

  // steam: three soft wisps rising from the cup
  const wisp = (x, y, h, ph) => {
    const pts = [];
    for (let k = 0; k <= 20; k++) {                                         // sways left-right on screen: along (1, -1) in world x, y
      const t = k / 20, a = 1.5 * Math.sin(t * 6 + ph) * (0.4 + t);
      pts.push(P(x + a * 0.707, y - a * 0.707, ZT + 6 + t * h));
    }
    return open(pts);
  };
  mk("path", { class: "nf lo", d: wisp(-6, -2, 10, 0) + wisp(-1.5, -6, 13, 1.9) + wisp(3.5, -9, 9, 3.6) }, g);

  const front_ = mk("g", {}, g);                                            // the handle, when it's in front

  // the handle: a round-section loop; its outline is the projected centre line offset by the tube's screen radius
  const handle = mk("path", { class: "sil" }, front_), crease = mk("path", { class: "nf lo" }, front_);
  const bez = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
  function drawHandle(h) {
    const c = Math.cos(rad(h)), s = Math.sin(rad(h));
    const A = [rAt(18.8) - 0.4, 18.8], B = [rAt(8.6) - 0.4, 8.6], C1 = [rAt(18.8) + 9.5, 21.2], C2 = [rAt(8.6) + 9.2, 6.2];
    const mid = [];
    for (let k = 0; k <= 28; k++) {
      const t = k / 28, d = bez(A[0], C1[0], C2[0], B[0], t), w = bez(A[1], C1[1], C2[1], B[1], t);
      mid.push(P(d * c, d * s, w));
    }
    const R = TUBE * C.S, L = [], Rr = [];
    for (let i = 0; i < mid.length; i++) {
      const a = mid[Math.max(0, i - 1)], b = mid[Math.min(mid.length - 1, i + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
      L.push([mid[i][0] + nx * R, mid[i][1] + ny * R]); Rr.push([mid[i][0] - nx * R, mid[i][1] - ny * R]);
    }
    const cap = (p, q, o) => { const out = []; for (let k = 1; k < 8; k++) { const a = Math.atan2(q[1] - p[1], q[0] - p[0]) + o * Math.PI * k / 8; out.push([p[0] + R * Math.cos(a), p[1] + R * Math.sin(a)]); } return out; };
    const m0 = mid[0], m1 = mid[mid.length - 1];
    Rr.reverse();
    handle.setAttribute("d", poly(L.concat(cap(m1, L[L.length - 1], -1), Rr, cap(m0, Rr[Rr.length - 1], -1))));
    crease.setAttribute("d", open(mid.slice(3, -3)));                       // a soft highlight along the top of the loop
    const near = c * S + s * K > 0.62;                                      // pointing well toward the viewer: in front; else behind the bowl, so its ends tuck in
    const host = near ? front_ : back;
    if (handle.parentNode !== host) { host.appendChild(handle); host.appendChild(crease); }
  }

  const yaw = spring(H0, { eps: 0.05, k: 70, c: 16 });
  let last = NaN;
  const B = register(stage, (dt) => {
    const moving = stepS(yaw, dt);
    if (yaw.x !== last) { last = yaw.x; drawHandle(yaw.x); }
    return moving;
  });
  bag.add(B.unregister);
  bag.add(pointer(stage, {
    move: (p) => { const f = clamp((p[0] - 200) / 160, -1, 1); yaw.t = H0 + (f < 0 ? BACK : FWD) * f; B.wake(); },
    leave: () => { yaw.t = H0; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  return { set: () => {}, destroy: bag.dispose };
}

window.GZ_CUP = {
  name: "cup",
  means: "A cup of coffee on a saucer; the handle turns round as the pointer moves across, and settles back when it leaves.",
  tour: [[330, 150], [90, 150], null],
  mount,
};
})();
