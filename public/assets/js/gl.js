/*
 * Growzho WebGL — a dependency-free re-creation of the original site's ShaderGradient
 * (grain on, slow): black glowing into the red palette, with a brushed-silver sheen from the card.
 *
 *   GZGL.plane(el)        the drifting gradient (used once: the contact panel)
 *
 * No third-party code or network requests (the original loaded an HDR map from a CDN).
 * Pauses when off-screen or the tab is hidden; draws one still frame for reduced motion.
 * 3D simplex noise: Ashima Arts / Stefan Gustavson (MIT licence).
 */
(function () {
  'use strict';

  var NOISE = [
    'vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}',
    'vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}',
    'vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}',
    'vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}',
    'float snoise(vec3 v){',
    ' const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);',
    ' vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);',
    ' vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);',
    ' vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;',
    ' i=mod289(i);',
    ' vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));',
    ' float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;',
    ' vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);',
    ' vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);',
    ' vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);',
    ' vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));',
    ' vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;',
    ' vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);',
    ' vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));',
    ' p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;',
    ' vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;',
    ' return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));',
    '}'
  ].join('\n');

  // black from the card, red from the palette (ember / oxide); the shader adds a brushed-silver sheen
  var INK = [0.035, 0.035, 0.035], EMBER = [0.949, 0.188, 0.020], OXIDE = [0.549, 0.165, 0.078], RUST = [0.749, 0.173, 0.043];

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function compile(gl, type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { var e = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(e); }
    return s;
  }
  function program(gl, vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  function uniforms(gl, p, names) { var u = {}; names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); }); return u; }

  // shared lifecycle: visibility, resize, loop
  function runner(el, canvas, gl, dprCap, draw, onResize) {
    var visible = true, raf = 0, start = performance.now(), last = 0, dead = false;
    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      var w = Math.max(1, Math.round(el.clientWidth * dpr)), h = Math.max(1, Math.round(el.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); if (onResize) onResize(w, h); }
    }
    function frame(now) {
      raf = 0; if (dead) return;
      size();
      last = reduce ? 12 : (now - start) / 1000;
      draw(last);
      if (!reduce && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); }, { rootMargin: '100px' }).observe(el);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });
    window.addEventListener('resize', kick, { passive: true });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); dead = true; el.classList.add('gl-lost'); document.documentElement.classList.add('no-webgl'); });
    kick();
    return { kick: kick };
  }

  function makeCanvas(el) {
    var c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    el.appendChild(c);
    var opts = { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' };
    var gl = c.getContext('webgl', opts) || c.getContext('experimental-webgl', opts);
    if (!gl) { c.remove(); return null; }
    return { c: c, gl: gl };
  }

  /* ---------------- flat flowing gradient ---------------- */
  function plane(el) {
    var made = makeCanvas(el); if (!made) return null;
    var c = made.c, gl = made.gl;
    var VS = 'attribute vec2 aP; void main(){ gl_Position = vec4(aP, 0.0, 1.0); }';
    var FS = [
      'precision highp float;',
      'uniform vec2 uRes; uniform float uT; uniform vec2 uM; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;',
      NOISE,
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
      'void main(){',
      ' vec2 uv = gl_FragCoord.xy / uRes; vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);',
      ' float t = uT * 0.036;',   // ~40% of the original speed: it drifts rather than flows
      ' p += uM * 0.06;',
      ' float n1 = snoise(vec3(p * 0.9, t));',
      ' float n2 = snoise(vec3(p * 1.8 + n1 * 0.7, t * 1.4 + 3.0));',
      ' float f = 0.5 + 0.5 * (0.65 * n1 + 0.35 * n2) - (uv.y - 0.25) * 0.55 + (uv.x - 0.5) * 0.15;',
      ' vec3 col = mix(uC1, uC3, smoothstep(0.25, 0.55, f));',
      ' col = mix(col, uC2, smoothstep(0.52, 0.86, f));',
      ' col += vec3(1.0, 0.86, 0.80) * pow(smoothstep(0.84, 1.1, f), 2.0) * 0.28;',
      ' float band = pow(max(0.0, 1.0 - abs(f - 0.42) * 7.0), 4.0);',
      ' col = mix(col, vec3(0.82, 0.82, 0.80), band * 0.32);',
      ' col += (hash(gl_FragCoord.xy + fract(uT) * 91.0) - 0.5) * 0.08;',
      ' gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');
    var p;
    try { p = program(gl, VS, FS); } catch (err) { c.remove(); return null; }
    gl.useProgram(p);
    var u = uniforms(gl, p, ['uRes', 'uT', 'uM', 'uC1', 'uC2', 'uC3']);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(p, 'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(u.uC1, INK); gl.uniform3fv(u.uC2, EMBER); gl.uniform3fv(u.uC3, OXIDE);
    var mx = 0, my = 0, tx = 0, ty = 0;
    if (!reduce) el.parentElement.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5;
    }, { passive: true });
    el.classList.add('gl-on');
    return runner(el, c, gl, 1, function (t) {
      mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
      gl.uniform2f(u.uRes, c.width, c.height); gl.uniform1f(u.uT, t); gl.uniform2f(u.uM, mx, -my);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  }

  window.GZGL = { plane: plane };
})();
