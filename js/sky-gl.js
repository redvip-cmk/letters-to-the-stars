/* Letters to the Stars – sky-gl.js
   WebGL sky: gradient, Milky Way (fbm nebula + dust lanes), colour clouds, dust stars (baked once),
   plus live layers: twinkling stars with diffraction spikes and mouse parallax, aurora curtains,
   moon in its real phase, vignette and dithering. Falls back to CSS if WebGL is unavailable. */
window.SkyGL = (() => {
  const cv = document.getElementById('gl');
  let gl = null;
  try { gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false }); } catch (e) {}
  if (!gl) { document.body.classList.add('nogl'); return null; }

  const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const COMMON = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uBuf; uniform vec2 uSize; uniform float uScale;
float h21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n)); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++){ v += a * noise(p); p = m * p + 3.1; a *= .5; } return v; }
vec2 cssCoord(){ return vec2(gl_FragCoord.x, uBuf.y - gl_FragCoord.y) / uScale; }
`;

  // ---------- baked once per resize ----------
  const FS_STATIC = COMMON + `
void main(){
  vec2 css = cssCoord(); vec2 s = css / uSize.y; float yy = css.y / uSize.y;
  vec3 col = mix(vec3(.010, .012, .040), vec3(.035, .045, .130), smoothstep(0., .6, yy));
  col = mix(col, vec3(.11, .09, .24), smoothstep(.5, .88, yy));
  col = mix(col, vec3(.34, .18, .36), smoothstep(.74, .98, yy) * .75);
  col += vec3(.30, .16, .36) * exp(-length((css - vec2(uSize.x * .5, uSize.y * .9)) / uSize.x) * 3.2) * .22;

  float asp = uSize.x / uSize.y;
  vec2 dir = normalize(vec2(1., -.62)); vec2 nrm = vec2(-dir.y, dir.x);
  vec2 q = s - vec2(asp * .5, .42);
  float along = dot(q, dir), across = dot(q, nrm);
  float warp = fbm(s * 2.2 + 11.) - .5;
  float a2 = across + warp * .10;
  float band = exp(-a2 * a2 / .022);
  float core = exp(-a2 * a2 / .004);
  float neb = fbm(s * 3.5 + warp * 2.);
  float fine = fbm(s * 9. + 4.);
  vec3 mw = mix(vec3(.22, .16, .42), vec3(.66, .44, .64), neb);
  mw = mix(mw, vec3(.9, .78, .72), core * .5);
  float bright = band * (.25 + .75 * neb) * (.6 + .4 * fine) * (.8 + .2 * sin(along * 3.));
  float dust = smoothstep(.48, .72, fbm(s * 6. + vec2(2., 7.))) * exp(-pow((across + warp * .06) / .05, 2.));
  col += mw * bright * .55 * (1. - dust * .85);

  col += vec3(.30, .08, .32) * smoothstep(.52, .85, fbm(s * 1.4 + vec2(5.2, 1.3))) * .22;
  col += vec3(.04, .14, .32) * smoothstep(.50, .82, fbm(s * 1.9 + vec2(1.7, 8.4))) * .28;

  vec3 st = vec3(0.);
  float dens = .10 + band * .55;
  for (int L = 0; L < 2; L++){
    float fl = float(L), cell = L == 0 ? 5. : 11.;
    vec2 g = css / cell, id = floor(g), f = fract(g);
    if (h21(id + fl * 17.) < dens){
      vec2 pos = h22(id + fl * 31.) * .8 + .1;
      float d = length((f - pos) * cell);
      float br = pow(h21(id + fl * 5. + .3), 3.) * (L == 0 ? .55 : .95);
      st += mix(vec3(.75, .82, 1.), vec3(1., .88, .78), h21(id + 7.7)) * br * exp(-d * d / .45);
    }
  }
  col += st * smoothstep(.97, .72, yy);
  gl_FragColor = vec4(col, clamp(band, 0., 1.));
}`;

  // ---------- every frame ----------
  const FS_MAIN = COMMON + `
uniform sampler2D uTex; uniform float uTime, uAur, uPhase, uMoonR, uGalR; uniform vec2 uMouse, uMoon, uGal;
vec3 starLayer(vec2 p, float cell, float dens, float seed, float t){
  vec2 g = p / cell, id = floor(g), f = fract(g);
  float r = h21(id + seed);
  if (r > dens) return vec3(0.);
  vec2 pos = h22(id + seed * 1.37) * .7 + .15;
  vec2 d = (f - pos) * cell;
  float b = h21(id + seed * 2.71); b = b * b;
  float tw = (.55 + .45 * sin(t * (.6 + b * 2.5) + r * 60.)) * (.85 + .15 * sin(t * 7.3 + r * 90.));
  float dd = dot(d, d);
  float core = exp(-dd / (.5 + b * 1.8));
  float halo = exp(-sqrt(dd) / (1.6 + b * 4.)) * .22 * b;
  float sp = 0.;
  if (b > .55){ float L = 3. + b * 6.;
    sp = (exp(-abs(d.x) * 1.4) * exp(-abs(d.y) / L) + exp(-abs(d.y) * 1.4) * exp(-abs(d.x) / L)) * .5 * b; }
  vec3 tint = mix(mix(vec3(.72, .82, 1.), vec3(1., .84, .68), h21(id + seed * 4.1)), vec3(1.), .4);
  tint = mix(tint, .62 + .38 * cos(t * 2.3 + r * 40. + vec3(0., 2.1, 4.2)), b * .55); // prismatic twinkle
  return tint * (core * (.5 + b * 1.3) + halo + sp) * tw;
}
vec3 aurora(vec2 s, float t){
  vec3 acc = vec3(0.); float asp = uSize.x / uSize.y;
  for (int i = 0; i < 3; i++){
    float fi = float(i), x = s.x * 1.1 + fi * .83;
    float base = .30 + fi * .045 + .07 * sin(x * 1.7 + t * .07 + fi * 2.) + .05 * (fbm(vec2(x * 2.2, t * .03 + fi * 5.)) - .5);
    float d = s.y - base;
    float rays = .35 + .65 * fbm(vec2(x * 22. + fi * 9., t * .12));
    float up = exp(min(d, 0.) * 5.5) * step(d, 0.);
    float edge = exp(-abs(d) * 55.);
    vec3 c = mix(vec3(.15, 1., .62), vec3(.55, .35, 1.), clamp(-d * 3.5, 0., 1.));
    c = mix(c, vec3(1., .35, .6), clamp(-d * 6. - 1., 0., 1.) * .5);
    float env = smoothstep(0., .35, s.x / asp) * smoothstep(1., .65, s.x / asp);
    acc += c * (up * .55 * rays + edge * .9) * env * (.7 - fi * .15);
  }
  return acc;
}
void main(){
  vec4 tx = texture2D(uTex, gl_FragCoord.xy / uBuf);
  vec3 col = tx.rgb; float band = tx.a;
  vec2 css = cssCoord(); float yy = css.y / uSize.y; vec2 s = css / uSize.y;
  // breathing Milky Way: slow drifting light inside the band
  float n1 = noise(s * 4. + vec2(uTime * .021, -uTime * .013)), n2 = noise(s * 10. - vec2(uTime * .03, uTime * .012));
  col += vec3(.50, .32, .72) * band * (n1 * .6 + n2 * .4 - .3) * .16;
  col += vec3(.30, .50, .95) * band * pow(n2, 4.) * .14;
  // a distant spiral galaxy, turning very slowly
  vec2 gq = (css - uGal) / uGalR; float ca = cos(.5), sa = sin(.5);
  gq = mat2(ca, -sa, sa, ca) * gq; gq.y /= .42;
  float gr = length(gq), th = atan(gq.y, gq.x);
  if (gr < 2.2){
    float arms = .5 + .5 * cos(2. * th - log(gr + .05) * 4.5 + uTime * .04);
    float gal = exp(-gr * 2.4) * (.25 + .75 * arms * arms) * (.75 + .5 * noise(gq * 9. + 3.)) + exp(-gr * gr * 45.) * 1.4;
    col += mix(vec3(.55, .62, 1.), vec3(1., .86, .72), exp(-gr * 4.)) * gal * .30 * smoothstep(2.2, .8, gr);
  }
  vec3 st = starLayer(css + uMouse * 3., 34., .42, 1.3, uTime)
          + starLayer(css + uMouse * 7., 80., .5, 7.9, uTime) * 1.3
          + starLayer(css + uMouse * 13., 170., .55, 3.7, uTime) * 1.6;
  col += st * smoothstep(.95, .7, yy);
  if (uAur > .005) col += aurora(css / uSize.y, uTime) * uAur * smoothstep(.9, .55, yy);

  vec2 mq = (css - uMoon) / uMoonR; float md = length(mq);
  float illum = .5 - .5 * cos(uPhase);
  col += vec3(.55, .62, .9) * exp(-max(md - 1., 0.) * 1.6) * .16 * illum * step(1., md);
  col += vec3(.7, .75, 1.) * exp(-max(md - 1., 0.) * 7.) * .12 * illum;
  if (md < 1.){
    float z = sqrt(1. - md * md);
    vec3 n = vec3(mq.x, -mq.y, z), L = vec3(sin(uPhase), 0., -cos(uPhase));
    float lit = smoothstep(-.04, .10, dot(n, L));
    float tex = .82 + .18 * fbm(mq * 3. + 5.) - .16 * smoothstep(.5, .72, fbm(mq * 2.2 + 1.7));
    vec3 mc = vec3(1., .96, .86) * tex * (.75 + .25 * z);
    col = mix(col, mix(col * .4 + vec3(.025, .03, .05), mc, lit), smoothstep(1., .96, md));
  }
  vec2 vq = css / uSize - .5; col *= 1. - dot(vq, vq) * .55;
  col += (h21(gl_FragCoord.xy + fract(uTime * 7.) * 91.) - .5) * (2.5 / 255.);
  gl_FragColor = vec4(col, 1.);
}`;

  function shader(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(fs) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }

  let P1, P2, tex = null, fbo = null, W = 0, H = 0, scale = 1;
  try {
    P1 = program(FS_STATIC); P2 = program(FS_MAIN);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  } catch (e) { console.warn('[SkyGL] disabled:', e); document.body.classList.add('nogl'); return null; }

  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); document.body.classList.add('nogl'); });

  const common = P => { gl.uniform2f(P.u.uBuf, cv.width, cv.height); gl.uniform2f(P.u.uSize, W, H); gl.uniform1f(P.u.uScale, scale); };

  return {
    resize(w, h, s) {
      W = w; H = h; scale = s;
      cv.width = Math.round(w * s); cv.height = Math.round(h * s);
      if (tex) gl.deleteTexture(tex); if (fbo) gl.deleteFramebuffer(fbo);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST));
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(P1.p); common(P1); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    draw(t, mx, my, aur, phase, moon, gal) {
      if (!tex) return;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(P2.p); common(P2);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(P2.u.uTex, 0);
      gl.uniform1f(P2.u.uTime, t); gl.uniform1f(P2.u.uAur, aur); gl.uniform1f(P2.u.uPhase, phase);
      gl.uniform2f(P2.u.uMouse, mx, my); gl.uniform2f(P2.u.uMoon, moon.x, moon.y); gl.uniform1f(P2.u.uMoonR, moon.r);
      gl.uniform2f(P2.u.uGal, gal.x, gal.y); gl.uniform1f(P2.u.uGalR, gal.r);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
})();
