/**
 * Fluvio Orb Widget: voice and chat in one panel, with a glowing orb in the site's own colour.
 * Client websites load fluvio-universal-widget-v2.js, which shows this widget once one was saved for the agent. Same webhook contract.
 *
 * Usage:
 * <script src="https://fluvioai.github.io/Fluvio-web-widget/fluvio-orb-widget.js" data-project-id="your_project_id" async></script>
 *
 * The look and the wording come from the Web Widget page of the FluvioAI dashboard. What is saved there wins over the
 * attributes below, which are the fallback for an agent with nothing saved, or when the dashboard can't be reached.
 *   data-webhook   the agent's web call and chat address. Default: FluvioAI's own.
 *   data-settings  where the saved settings are read. "off" uses the attributes alone.
 *
 * Look (all optional):
 *   data-color   brand colour, #rgb or #rrggbb. Text and icon colours are chosen so they stay readable.
 *   data-theme   auto (default: follows the page background) | light | dark
 *   data-font    a font the page already loads. Default: the page's own font.
 *   data-radius  corner size in pixels, 0 to 28. Default 22.
 *
 * For a page that shows its own agent, such as an avatar:
 *   data-ui      "off" draws nothing. The page starts and ends the call with window.FluvioCall.start() and .end(), and
 *                hears about it from the 'fluvio-call' event on window. event.detail is { state, stream, message }:
 *                ready (FluvioCall is there) | connecting | live | error | ended (always comes last, also after an error).
 *                On live, stream is the agent's voice and the PAGE must play it: here it is silent. After a dropped
 *                connection comes back, live can come again with a new stream.
 */

(function() {
  'use strict';

  // Read synchronously: document.currentScript is null after any async work
  const currentScript = document.currentScript || document.querySelector('script[src*="fluvio-orb-widget"]');
  const attr = (name, fallback = '') => currentScript?.getAttribute('data-' + name) || fallback;

  // Both are public: every page with a widget shows them
  const WEBHOOK = 'https://hook.us2.make.com/8inld3fbsnclj96ucur12awsbyjmsxb5';
  const SETTINGS = 'https://fluvioai-dashboard.onrender.com/widget/look/';

  const config = {
    webhook:        attr('webhook', WEBHOOK),
    settings:       attr('settings', SETTINGS),
    projectId:      attr('project-id'),
    color:          normalizeHex(attr('color')) || '#347d9b',
    theme:          attr('theme', 'auto'),
    font:           /^[\w\s,'"-]+$/.test(attr('font')) ? attr('font') : 'inherit',
    radius:         Math.min(28, Math.max(0, parseInt(attr('radius', '22'), 10) || 0)),
    position:       attr('position', 'bottom-right'),
    title:          attr('title', 'AI Assistant'),
    subtitle:       attr('subtitle', 'Voice & Chat Support'),
    headline:       attr('headline', 'How can we help?'),
    fabText:        attr('fab-text', 'Talk to us'),
    fabStyle:       attr('fab-style', 'pill'), // 'pill' | 'circle'
    mode:           attr('mode', 'dual'),      // 'dual' | 'voice' | 'chat'
    defaultMode:    attr('default-mode', 'voice'),
    companyName:    attr('company-name'),
    companyNumber:  attr('company-number'),
    companyHours:   attr('company-hours'),
    companyAddress: attr('company-address'),
    agentName:      attr('agent-name').trim(),
    agentTitle:     attr('agent-title'),
    greeting:       attr('greeting'),
    chatGreeting:   attr('chat-greeting'),
  };
  const headless = attr('ui') === 'off';
  const handed = currentScript?.fluvioLook; // the saved look, when fluvio-universal-widget-v2.js already read it and hands the page over
  let hasVoice, hasChat; // set in init(), once the saved settings are in

  // One Fluvio widget per page, whichever version loads first
  if (window.FluvioWidgetLoaded && !handed) {
    console.warn('Fluvio Widget already loaded');
    return;
  }
  window.FluvioWidgetLoaded = true;
  if (handed) currentScript.fluvioTaken = true; // tells the other file not to draw its own

  function isValidWebhookUrl(url) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  // ── C1/C2: HTML escaping — never interpolate dynamic data into innerHTML ────
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ── Colour ──────────────────────────────────────────────────────────────────
  function normalizeHex(value) {
    const m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(String(value).trim());
    if (!m) return '';
    const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return '#' + h.toLowerCase();
  }
  const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const css = (rgb, alpha = 1) => `rgba(${rgb.map((v) => Math.round(v * 255)).join(',')},${alpha})`;
  const mix = (a, b, t) => { const x = toRgb(a), y = toRgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  function luminance(hex) {
    const [r, g, b] = toRgb(hex).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) {
    const x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function toHsl(hex) {
    const [r, g, b] = toRgb(hex), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (!d) return [0, 0, l];
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
  }
  function fromHsl(h, s, l) {
    h = (h + 360) % 360; s = Math.min(1, s); l = Math.max(0, Math.min(1, l));
    const a = s * Math.min(l, 1 - l);
    return [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); });
  }

  // Four shades of the one brand colour: deep, brand, light, highlight. No other hue is added.
  function orbShades(hex) {
    const [h, s, l0] = toHsl(hex);
    const yellow = h > 35 && h < 75; // darker yellow turns olive, so lean towards amber
    const l = Math.max(0.3, Math.min(0.55, l0));
    return {
      deep:  fromHsl(h + (yellow ? -16 : -4), s, l - (yellow ? 0.06 : 0.14)),
      brand: fromHsl(h, s, l + 0.03),
      light: fromHsl(h + 5, s, l + 0.17),
      glint: fromHsl(h + 5, s * 0.8, 0.93),
    };
  }

  function pageIsDark() {
    if (config.theme === 'dark' || config.theme === 'light') return config.theme === 'dark';
    for (const el of [document.body, document.documentElement]) {
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (m && m.length >= 3 && (m.length === 3 || Number(m[3]) > 0.5)) {
        return luminance(toHex(m.slice(0, 3).map((v) => Math.min(1, v / 255)))) < 0.2;
      }
    }
    return false;
  }

  let shades;

  function themeVars() {
    const dark = pageIsDark();
    const surface = dark ? '#14181d' : '#ffffff', text = dark ? '#f2f5f7' : '#14181c';
    const white = contrast(config.color, '#ffffff'), black = contrast(config.color, '#111417');
    let accent = config.color; // for icons and outlines drawn straight on the panel
    for (let i = 0; i < 20 && contrast(accent, surface) < 3; i++) accent = mix(accent, text, 0.08);
    return {
      '--fl-brand': config.color, '--fl-on-brand': white >= 4.5 || white > black ? '#ffffff' : '#111417',
      '--fl-accent': accent, '--fl-surface': surface, '--fl-text': text, '--fl-muted': mix(text, surface, 0.36),
      '--fl-field': mix(surface, text, dark ? 0.08 : 0.05), '--fl-line': mix(surface, text, dark ? 0.14 : 0.09),
      '--fl-glow': css(shades.brand, dark ? 0.6 : 0.5), '--fl-glow-soft': css(shades.brand, dark ? 0.3 : 0.24),
      '--fl-radius': config.radius + 'px', '--fl-inner': Math.round(config.radius * 0.64) + 'px',
    };
  }

  // ── Icons ───────────────────────────────────────────────────────────────────
  const icon = (paths) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const ICONS = {
    close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
    send:  icon('<path d="M12 19V5M5 12l7-7 7 7"/>'),
    mic:   icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    muted: icon('<path d="M15 9.5V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.6 2.5M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.6 2.8M12 18v3M4 4l16 16"/>'),
    back:  icon('<path d="M15 6l-6 6 6 6"/>'),
  };

  // ── Styles ──────────────────────────────────────────────────────────────────
  function injectStyles() {
    const still = `radial-gradient(circle at 70% 78%, ${css(shades.light)}, transparent 62%), radial-gradient(circle at 74% 16%, ${css(shades.glint, 0.8)}, transparent 34%), linear-gradient(145deg, ${css(shades.deep)} 12%, ${css(shades.brand)} 62%)`;
    const style = document.createElement('style');
    style.id = 'fluvio-orb-styles';
    style.textContent = `
      #fluvio-fab, #fluvio-panel, #fluvio-panel div, #fluvio-panel span, #fluvio-panel a {
        box-sizing: border-box; letter-spacing: normal; text-transform: none; text-shadow: none; font-style: normal;
      }
      #fluvio-fab, #fluvio-panel {
        font-family: ${config.font}; font-size: 15px; line-height: 1.45; font-weight: 400; text-align: left; -webkit-font-smoothing: antialiased;
      }
      #fluvio-fab svg, #fluvio-panel svg { display: block; flex: none; width: 20px; height: 20px; }
      #fluvio-panel [hidden] { display: none !important; }

      /* ── Orb ── */
      .fluvio-orb { position: relative; flex: none; width: var(--d); height: var(--d); border-radius: 50%; background: ${still}; box-shadow: 0 calc(var(--d) * .12) calc(var(--d) * .36) calc(var(--d) * -.04) var(--fl-glow), 0 0 calc(var(--d) * .5) var(--fl-glow-soft); }
      .fluvio-orb canvas { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; display: block; }

      /* ── Launcher ── */
      #fluvio-fab {
        all: unset; position: fixed; z-index: 2147483000; display: flex; align-items: center; gap: 11px; height: 56px; padding: 0 22px 0 11px; border-radius: 99px; cursor: pointer; white-space: nowrap;
        font-family: ${config.font}; font-size: 16px; font-weight: 600; background: var(--fl-surface); color: var(--fl-text); --d: 34px;
        box-shadow: 0 0 0 1px var(--fl-line), 0 14px 36px -10px var(--fl-glow), 0 8px 20px -10px rgba(0,0,0,.35);
        transition: transform .25s cubic-bezier(.22,1,.36,1), opacity .2s ease, visibility 0s;
      }
      #fluvio-fab:hover { transform: translateY(-2px); }
      #fluvio-fab.fluvio-fab--circle { width: 60px; height: 60px; padding: 0; justify-content: center; --d: 42px; }
      .fluvio-fab-text { max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
      #fluvio-fab[aria-expanded="true"] { opacity: 0; visibility: hidden; transform: scale(.9); }

      /* ── Panel ── */
      #fluvio-panel {
        position: fixed; z-index: 2147483000; display: flex; flex-direction: column; width: 372px; height: min(560px, calc(100vh - 40px)); height: min(560px, calc(100dvh - 40px));
        background: var(--fl-surface); color: var(--fl-text); border-radius: var(--fl-radius); overflow: hidden; outline: none;
        box-shadow: 0 0 0 1px var(--fl-line), 0 30px 70px -18px rgba(0,0,0,.45);
        opacity: 0; visibility: hidden; transform: translateY(18px) scale(.97); transition: opacity .22s ease, transform .32s cubic-bezier(.22,1,.36,1), visibility 0s .32s;
      }
      #fluvio-panel[data-open] { opacity: 1; visibility: visible; transform: none; transition-delay: 0s; }
      :is(#fluvio-fab, #fluvio-panel).fluvio-at-bottom-right { right: 20px; bottom: 20px; transform-origin: 100% 100%; }
      :is(#fluvio-fab, #fluvio-panel).fluvio-at-bottom-left  { left: 20px; bottom: 20px; transform-origin: 0 100%; }
      :is(#fluvio-fab, #fluvio-panel).fluvio-at-top-right    { right: 20px; top: 20px; transform-origin: 100% 0; }
      :is(#fluvio-fab, #fluvio-panel).fluvio-at-top-left     { left: 20px; top: 20px; transform-origin: 0 0; }
      :is(#fluvio-fab, #fluvio-panel).fluvio-at-center       { left: 0; right: 0; bottom: 20px; margin: 0 auto; transform-origin: 50% 100%; }
      #fluvio-fab.fluvio-at-center { width: fit-content; }

      #fluvio-header { display: flex; align-items: center; gap: 10px; padding: 14px 12px 6px 20px; flex: none; }
      #fluvio-header.has-back { padding-left: 8px; }
      #fluvio-header-text { flex: 1; min-width: 0; line-height: 1.3; }
      #fluvio-header-text div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #fluvio-title { font-weight: 600; font-size: 15px; }
      #fluvio-subtitle { font-size: 13px; color: var(--fl-muted); }
      #fluvio-panel .fluvio-icon-btn { all: unset; box-sizing: border-box; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; cursor: pointer; color: var(--fl-muted); flex: none; }
      #fluvio-panel .fluvio-icon-btn:hover { background: var(--fl-field); color: var(--fl-text); }

      #fluvio-voice { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 8px 20px; }
      #fluvio-orb { --d: clamp(76px, 25vh, 148px); --level: 0; margin-bottom: clamp(20px, 6vh, 42px); transform: scale(calc(1 + var(--level) * .09)); }
      #fluvio-status { font-size: 24px; line-height: 1.2; font-weight: 600; text-align: center; letter-spacing: -.015em !important; text-wrap: balance; overflow-wrap: anywhere; max-width: 100%; }
      #fluvio-note { min-height: 22px; margin-top: 6px; color: var(--fl-muted); text-align: center; font-variant-numeric: tabular-nums; }

      #fluvio-actions { flex: none; padding: 0 20px; display: flex; gap: 10px; }
      #fluvio-panel .fluvio-btn { all: unset; box-sizing: border-box; flex: 1; min-height: 50px; padding: 0 16px; border-radius: var(--fl-inner); cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 9px; font-family: ${config.font}; font-size: 16px; font-weight: 600; background: var(--fl-field); color: var(--fl-text); transition: filter .15s ease; }
      #fluvio-panel .fluvio-btn:hover { filter: brightness(1.07); }
      #fluvio-panel #fluvio-call-button { background: var(--fl-brand); color: var(--fl-on-brand); }
      #fluvio-panel #fluvio-call-button.end { background: #c9302c; color: #fff; }
      #fluvio-panel #fluvio-call-button[disabled] { opacity: .5; cursor: default; filter: none; }

      #fluvio-chat-messages { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 12px 20px; display: flex; flex-direction: column; gap: 8px; }
      #fluvio-chat-messages > :first-child { margin-top: auto; }
      #fluvio-panel .fluvio-message { max-width: 84%; padding: 10px 14px; border-radius: calc(var(--fl-inner) + 3px); background: var(--fl-field); align-self: flex-start; white-space: pre-wrap; overflow-wrap: anywhere; }
      #fluvio-panel .fluvio-message.user { background: var(--fl-brand); color: var(--fl-on-brand); align-self: flex-end; }
      .fluvio-typing { display: flex; gap: 5px; align-items: center; min-height: 22px; }
      .fluvio-typing span { width: 6px; height: 6px; border-radius: 50%; background: var(--fl-muted); animation: fluvio-typing 1.2s infinite ease-in-out; }
      .fluvio-typing span:nth-child(2) { animation-delay: .15s; } .fluvio-typing span:nth-child(3) { animation-delay: .3s; }
      @keyframes fluvio-typing { 0%, 70%, 100% { opacity: .35; transform: none; } 35% { opacity: 1; transform: translateY(-3px); } }

      #fluvio-composer { flex: none; display: flex; align-items: flex-end; margin: 10px 20px 0; border-radius: var(--fl-inner); background: var(--fl-field); }
      #fluvio-composer:focus-within { box-shadow: 0 0 0 2px var(--fl-accent); }
      #fluvio-panel #fluvio-chat-input { all: unset; box-sizing: border-box; flex: 1; min-width: 0; height: 50px; max-height: 120px; padding: 14px 0 12px 16px; font-family: ${config.font}; font-size: 16px; line-height: 24px; color: var(--fl-text); white-space: pre-wrap; overflow-wrap: anywhere; overflow-y: hidden; text-align: left; }
      #fluvio-panel #fluvio-chat-input::placeholder { color: var(--fl-muted); opacity: 1; }
      #fluvio-panel #fluvio-chat-send { width: 46px; height: 50px; color: var(--fl-accent); border-radius: var(--fl-inner); }
      #fluvio-panel #fluvio-chat-send[disabled] { opacity: .4; cursor: default; }

      #fluvio-footer { flex: none; padding: 10px 20px 13px; text-align: center; font-size: 12.5px; }
      #fluvio-panel #fluvio-branding { color: var(--fl-muted); text-decoration: none; font-size: 12.5px; }
      #fluvio-panel #fluvio-branding:hover { color: var(--fl-text); }
      #fluvio-fab:focus-visible, #fluvio-panel button:focus-visible, #fluvio-panel a:focus-visible { outline: 2px solid var(--fl-accent) !important; outline-offset: 2px; }

      @media (max-width: 480px) {
        #fluvio-panel[class] { left: 10px; right: 10px; width: auto; }
        #fluvio-panel[class*="bottom"], #fluvio-panel.fluvio-at-center { bottom: 10px; }
        #fluvio-panel[class*="top"] { top: 10px; }
      }
      @media (max-height: 430px) { #fluvio-orb { --d: 64px; margin-bottom: 14px; } #fluvio-status { font-size: 19px; } #fluvio-footer { display: none; } #fluvio-composer { margin-bottom: 12px; } }
      @media (prefers-reduced-motion: reduce) {
        #fluvio-fab, #fluvio-panel { transition: opacity .15s ease; transform: none !important; }
        .fluvio-typing span { animation: none; } #fluvio-orb { transform: none; }
      }
    `;
    document.head.appendChild(style);
  }

  // ── Orb drawing (WebGL; the CSS gradient stays visible where WebGL is missing) ──
  const ORB_SHADER = `precision highp float;uniform vec2 R;uniform float T,L;uniform vec3 A,B,C,D;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec2 u=(gl_FragCoord.xy*2.-R)/min(R.x,R.y);float r=length(u),px=3./min(R.x,R.y),e=1.-smoothstep(1.-px,1.,r);if(e<=0.){gl_FragColor=vec4(0);return;}
float z=sqrt(max(0.,1.-r*r));vec2 p=u*(1.05-.35*z)*1.25;
for(int i=1;i<4;i++){float k=float(i);p+=vec2(.55/k*sin(k*1.35*p.y+T*.5+k*1.7),.55/k*cos(k*1.25*p.x-T*.42+k*2.3))*(1.+L*.35);}
float a=.5+.5*sin(p.x*1.5+p.y*.9),b=.5+.5*sin(p.y*1.7-p.x*.6+1.4+T*.2);
vec3 c=mix(A,B,smoothstep(.05,.7,a));c=mix(c,C,smoothstep(.45,1.,b)*.85);c=mix(c,D,smoothstep(.5,1.15,a*b)*(.75+.25*L));
c=mix(c,A,smoothstep(.55,1.1,r)*smoothstep(.45,-.9,u.y+u.x*.3)*.35);
float rim=pow(1.-z,3.);c=mix(c,D,rim*.6*smoothstep(-.5,1.,u.y-u.x*.45));
c+=(h(gl_FragCoord.xy)-.5)/160.;gl_FragColor=vec4(c*e,e);}`;

  function createOrb(holder) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let gl = null, uniforms = null, canvas = null, frame = 0, clock = Math.random() * 40, last = 0;
    let level = 0, target = 0, state = 'idle';

    function start() {
      canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.round(148 * Math.min(2, window.devicePixelRatio || 1));
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
      if (!gl) return false;
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, ORB_SHADER]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl = null; return false; }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      uniforms = {}; for (const name of 'RTLABCD') uniforms[name] = gl.getUniformLocation(program, name);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniforms.R, canvas.width, canvas.height);
      [['A', shades.deep], ['B', shades.brand], ['C', shades.light], ['D', shades.glint]].forEach(([k, v]) => gl.uniform3fv(uniforms[k], v));
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; canvas.remove(); });
      holder.appendChild(canvas);
      return true;
    }

    function draw(now) {
      frame = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
      // Without a live audio level, the voice is suggested by a gentle uneven pulse
      const goal = state === 'talking' ? (target || 0.45 + 0.35 * Math.sin(now / 130) * Math.sin(now / 310)) : state === 'listening' ? 0.12 : 0;
      level += (goal - level) * (1 - Math.exp(-dt / (goal > level ? 0.06 : 0.18)));
      clock += dt * (0.55 + level * 2.2);
      holder.style.setProperty('--level', level.toFixed(3));
      if (gl) { gl.uniform1f(uniforms.T, clock); gl.uniform1f(uniforms.L, level); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      if (!calm && running) frame = requestAnimationFrame(draw);
    }

    let running = false, tried = false;
    return {
      // Animates only while it can be seen
      show() { if (!tried) { tried = true; try { start(); } catch (e) { gl = null; } } running = true; if (!frame) frame = requestAnimationFrame(draw); },
      hide() { running = false; if (frame) cancelAnimationFrame(frame); frame = 0; },
      state(next) { state = next; target = 0; holder.dataset.state = next; },
      level(rms) { target = Math.min(1, rms * 7); },
    };
  }

  // ── Page elements ───────────────────────────────────────────────────────────
  const POSITIONS = ['bottom-right', 'bottom-left', 'top-right', 'top-left', 'center'];

  function createWidget() {
    const place = 'fluvio-at-' + (POSITIONS.includes(config.position) ? config.position : 'bottom-right');
    const fab = document.createElement('button');
    fab.id = 'fluvio-fab';
    fab.type = 'button';
    fab.className = place + (config.fabStyle === 'circle' ? ' fluvio-fab--circle' : '');
    fab.innerHTML = `<span class="fluvio-orb"></span>${config.fabStyle === 'circle' ? '' : `<span class="fluvio-fab-text">${esc(config.fabText)}</span>`}`;
    fab.setAttribute('aria-label', config.fabStyle === 'circle' ? 'Open AI assistant' : config.fabText);
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'fluvio-panel');

    const panel = document.createElement('div');
    panel.id = 'fluvio-panel';
    panel.className = place;
    panel.tabIndex = -1;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', config.title);
    panel.innerHTML = `
      <div id="fluvio-header">
        <button type="button" id="fluvio-back" class="fluvio-icon-btn" aria-label="Back to start" hidden>${ICONS.back}</button>
        <div id="fluvio-header-text"><div id="fluvio-title">${esc(config.title)}</div><div id="fluvio-subtitle">${esc(config.subtitle)}</div></div>
        <button type="button" id="fluvio-close" class="fluvio-icon-btn" aria-label="Close">${ICONS.close}</button>
      </div>
      <div id="fluvio-voice">
        <div id="fluvio-orb" class="fluvio-orb" aria-hidden="true"></div>
        <div id="fluvio-status" role="status">${esc(config.headline)}</div>
        <div id="fluvio-note"></div>
      </div>
      <div id="fluvio-chat-messages" role="log" aria-live="polite" aria-label="Chat messages" tabindex="0" hidden></div>
      <div id="fluvio-actions">
        <button type="button" id="fluvio-mute" class="fluvio-btn" aria-pressed="false" hidden></button>
        <button type="button" id="fluvio-call-button" class="fluvio-btn" disabled></button>
      </div>
      <div id="fluvio-composer">
        <textarea id="fluvio-chat-input" rows="1" aria-label="Type a message"></textarea>
        <button type="button" id="fluvio-chat-send" class="fluvio-icon-btn" aria-label="Send message">${ICONS.send}</button>
      </div>
      <div id="fluvio-footer"><a href="https://fluvio.ai" target="_blank" rel="noopener noreferrer" id="fluvio-branding">Powered by FluvioAI</a></div>
    `;
    if (!headless) document.body.append(fab, panel);
    const get = (id) => panel.querySelector('#fluvio-' + id);
    return {
      fab, panel, orb: get('orb'), header: get('header'), back: get('back'), close: get('close'), voice: get('voice'), status: get('status'), note: get('note'),
      messages: get('chat-messages'), actions: get('actions'), mute: get('mute'), callButton: get('call-button'), composer: get('composer'), input: get('chat-input'), send: get('chat-send'),
    };
  }

  // ── Retell SDK, from esm.sh. CSP requirement: script-src https://esm.sh ──────
  // FIX (voice "Error occurred", Oct 2026): the bare specifier
  //   https://esm.sh/retell-client-js-sdk@2.0.8
  // does NOT bundle peer deps. It emits a floating caret range for livekit-client
  // (^2.5.1), which esm.sh re-resolves to the newest 2.x on every cold cache —
  // silently swapping the WebRTC transport underneath a 2024 SDK. That is how a
  // working widget broke with no deploy and no Make.com change.
  // ?deps= pins the resolved version. Bump deliberately, and test a real call.
  const RETELL_SDK_URL = 'https://esm.sh/retell-client-js-sdk@3.0.2?deps=livekit-client@2.5.1';

  async function loadRetellSDK() {
    const mod = await Promise.race([
      import(RETELL_SDK_URL),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Retell SDK load timed out')), 15000)),
    ]);
    if (!mod || !mod.RetellWebClient) throw new Error('RetellWebClient not found in SDK module');
    console.info('[Fluvio Widget] Retell SDK loaded:', RETELL_SDK_URL);
    return mod.RetellWebClient;
  }

  // ── Behaviour ───────────────────────────────────────────────────────────────
  function initializeWidget(el) {
    const orb = createOrb(el.orb);
    const speaker = config.agentName || 'Assistant';
    const talkLabel = config.agentName ? `Talk to ${config.agentName}` : 'Start talking';
    let client = null;
    let voiceReady = 'loading'; // 'loading' | 'ready' | 'unavailable'
    let call = 'idle';          // 'idle' | 'connecting' | 'live'
    let attempt = 0;            // raised to cancel a call that is still connecting
    let view = 'voice';
    let muted = false;
    let currentChatId = null;
    let greeted = false;
    let sending = false;
    let timer = null;

    let voice = null;           // the agent's voice, for the page that plays it (data-ui="off")
    let voiceWait = null;

    const isOpen = () => el.panel.hasAttribute('data-open');

    // ── For a page that shows its own agent ──
    function tell(state, more) {
      if (headless) window.dispatchEvent(new CustomEvent('fluvio-call', { detail: { state, stream: null, message: '', ...more } }));
    }

    // Retell plays the agent through an <audio> element it never hands out, so it is looked up inside the pinned SDK:
    // check this again when RETELL_SDK_URL changes. It is muted, not removed: Chrome gives a remote voice to Web Audio
    // only while an element plays it. The page gets a copy, so stopping that one leaves the call alone.
    function takeVoice() {
      const transport = client.transport;
      const people = [...(transport?.room?.remoteParticipants?.values() || [])].flatMap((p) => [...p.trackPublications.values()]);
      const elements = transport?.audioEl ? [transport.audioEl] : people.filter((p) => p.trackName === 'agent_audio').flatMap((p) => p.track?.attachedElements || []);
      for (const element of elements) element.muted = true;
      return elements.at(-1)?.srcObject?.getAudioTracks()[0]?.clone() || null;
    }

    function dropVoice() {
      clearTimeout(voiceWait);
      voice?.getTracks().forEach((track) => track.stop());
      voice = null;
    }

    function shareVoice() {
      const track = takeVoice(); // also before the call counts as live, so the SDK is never heard
      if (!track) return;
      if (call !== 'live') { track.stop(); return; }
      dropVoice();
      voice = new MediaStream([track]);
      tell('live', { stream: voice });
    }

    function fail(message) {
      if (call !== 'idle') tell('error', { message });
      hangUp(message, 'Please try again.');
    }

    function applyTheme() {
      const vars = themeVars();
      for (const node of [el.fab, el.panel]) for (const name in vars) node.style.setProperty(name, vars[name]);
    }

    // Everything on screen follows from `view`, `call`, `voiceReady` and `muted`
    function render() {
      const chatting = view === 'chat';
      el.voice.hidden = chatting;
      el.messages.hidden = !chatting;
      el.back.hidden = !(chatting && hasVoice);
      el.header.classList.toggle('has-back', !el.back.hidden);
      el.composer.hidden = !hasChat || (!chatting && call !== 'idle');
      el.actions.hidden = chatting;
      el.input.placeholder = chatting || !hasVoice ? 'Type a message' : 'Or type a message';
      el.callButton.className = 'fluvio-btn' + (call === 'idle' ? '' : ' end');
      el.callButton.disabled = call === 'idle' && voiceReady !== 'ready';
      el.callButton.innerHTML = call === 'idle' ? `${ICONS.mic}<span>${esc(talkLabel)}</span>` : `<span>${call === 'live' ? 'End call' : 'Cancel'}</span>`;
      el.mute.hidden = call !== 'live';
      el.mute.setAttribute('aria-pressed', String(muted));
      el.mute.innerHTML = `${muted ? ICONS.muted : ICONS.mic}<span>${muted ? 'Unmute' : 'Mute'}</span>`;
      isOpen() && !chatting ? orb.show() : orb.hide();
    }

    const say = (status, note = '') => { el.status.textContent = status; el.note.textContent = note; };
    const idleNote = () => voiceReady === 'unavailable' ? 'Voice isn’t available right now.' + (hasChat ? ' You can still type.' : '') : '';

    function startTimer() {
      const began = Date.now();
      const tick = () => { const s = Math.floor((Date.now() - began) / 1000); el.note.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
      clearInterval(timer); tick(); timer = setInterval(tick, 1000);
    }

    // The one way back to the start screen, whoever ended the call
    function resetCall(status, note) {
      const was = call;
      dropVoice();
      attempt++;
      clearInterval(timer); timer = null;
      call = 'idle'; muted = false;
      orb.state('idle');
      say(status || config.headline, note === undefined ? idleNote() : note);
      render();
      if (was !== 'idle') tell('ended');
    }

    function hangUp(status, note) {
      const wasActive = call !== 'idle';
      resetCall(status, note);
      if (wasActive && client) { try { client.stopCall(); } catch (e) { console.warn('Fluvio Widget: stopCall error', e); } }
    }

    // M3: Fetch with AbortController timeout
    function fetchWithTimeout(url, options, timeoutMs = 15000) {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeoutMs);
      return fetch(url, { ...options, signal: controller.signal })
        .finally(() => clearTimeout(id));
    }

    function dynamicVariables() {
      return {
        ...(config.companyName   && { company_name:    config.companyName }),
        ...(config.companyNumber && { company_number:  config.companyNumber }),
        ...(config.companyHours  && { company_hours:   config.companyHours }),
        ...(config.agentName     && { AI_agent:        config.agentName }),
        ...(config.agentTitle    && { AI_agent_title:  config.agentTitle }),
        ...(config.companyAddress&& { company_address: config.companyAddress }),
        ...(config.greeting      && { greeting:        config.greeting }),
      };
    }

    // ── Chat ──
    async function startChatSession() {
      try {
        const response = await fetchWithTimeout(config.webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            project_id: config.projectId,
            mode: 'chat',
            action: 'create_session',
            dynamic_variables: dynamicVariables()
          })
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);

        const data = await response.json();
        // M4: Validate expected shape
        if (!data || typeof data.chat_id !== 'string') throw new Error('No chat ID received from webhook');
        currentChatId = data.chat_id;
        return currentChatId;
      } catch (error) {
        console.error('Failed to start chat session:', error);
        throw error;
      }
    }

    async function sendChatMessage(message) {
      try {
        const response = await fetchWithTimeout(config.webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            project_id: config.projectId,
            mode: 'chat',
            action: 'send_message',
            chat_id: currentChatId,
            message: message
          })
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);

        const data = await response.json();
        // M4: Validate messages array before iterating
        return Array.isArray(data.messages) ? data.messages : [];
      } catch (error) {
        console.error('Failed to send chat message:', error);
        throw error;
      }
    }

    // Bubbles are built with textContent, never innerHTML
    function addMessage(content, role) {
      const bubble = document.createElement('div');
      bubble.className = `fluvio-message ${role}`;
      bubble.textContent = content;
      el.messages.appendChild(bubble);
      el.messages.scrollTop = el.messages.scrollHeight;
      return bubble;
    }

    function addTyping() {
      const bubble = addMessage('', 'agent');
      bubble.classList.add('fluvio-typing');
      bubble.setAttribute('aria-label', `${speaker} is typing`);
      bubble.append(...[0, 1, 2].map(() => document.createElement('span')));
      el.messages.scrollTop = el.messages.scrollHeight;
      return bubble;
    }

    function openChat() {
      view = 'chat';
      if (!greeted) {
        greeted = true;
        addMessage((config.chatGreeting || config.greeting || 'Hello! How can I help you today?').trim(), 'agent');
      }
      render();
    }

    function sizeInput() {
      el.input.style.height = '50px';
      const height = Math.min(120, Math.max(50, el.input.scrollHeight));
      el.input.style.height = height + 'px';
      el.input.style.overflowY = height >= 120 ? 'auto' : 'hidden';
    }

    async function handleSend() {
      const message = el.input.value.trim();
      if (!message || sending) return;
      openChat();
      addMessage(message, 'user');
      el.input.value = '';
      sizeInput();
      sending = true;
      el.send.disabled = true;
      const typing = addTyping();
      try {
        if (!currentChatId) await startChatSession();
        const replies = (await sendChatMessage(message)).filter((m) => m && m.role === 'agent' && m.content);
        typing.remove();
        if (replies.length) replies.forEach((m) => addMessage(String(m.content), 'agent'));
        else addMessage('Sorry, I didn’t get a reply. Please try again.', 'agent');
      } catch (error) {
        typing.remove();
        addMessage('Sorry, chat isn’t working right now. Please try again in a moment.', 'agent');
      } finally {
        sending = false;
        el.send.disabled = false;
      }
    }

    // ── Voice ──
    async function startCall() {
      const mine = ++attempt;
      const cancelled = () => mine !== attempt;
      call = 'connecting';
      tell('connecting');
      say('Connecting…');
      render();
      try {
        const response = await fetchWithTimeout(config.webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project_id: config.projectId, mode: 'voice', dynamic_variables: dynamicVariables() })
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        const responseText = await response.text();
        if (cancelled()) return;
        let webhookData;
        try { webhookData = JSON.parse(responseText) || {}; } catch { webhookData = { access_token: responseText.trim() }; }
        const accessToken = webhookData.access_token;
        // M4: Sanity-check the token: reject HTML error pages or obviously invalid values
        if (typeof accessToken !== 'string' || !accessToken || accessToken.includes('<') || accessToken.length > 1000) {
          throw new Error('Invalid access token received from webhook');
        }

        const callOptions = {
          accessToken: accessToken,
          sampleRate: 24000,
        };

        if (webhookData.call_inbound && webhookData.call_inbound.dynamic_variables) {
          callOptions.retell_llm_dynamic_variables = webhookData.call_inbound.dynamic_variables;
        }

        // Retell's /v3/create-web-call can issue a WHIP "gateway" token instead of a
        // LiveKit one. The two are indistinguishable, so the webhook must pass
        // through Retell's `transport` and `call_id`; an SDK that guesses LiveKit
        // fails with "invalid API key". Absent `transport` keeps the LiveKit default.
        if (webhookData.transport === 'gateway' || webhookData.transport === 'livekit') {
          callOptions.transport = webhookData.transport;
        }
        if (webhookData.call_id) callOptions.callId = webhookData.call_id;
        if (callOptions.transport === 'gateway' && !callOptions.callId) {
          throw new Error('Webhook returned transport "gateway" without call_id');
        }
        if (callOptions.transport === 'gateway') {
          // Gateway calls send no agent_start/stop_talking events; the orb is
          // driven from the agent's audio level instead (see the 'audio' handler).
          callOptions.emitRawAudioSamples = true;
          if (Array.isArray(webhookData.ice_servers) &&
              webhookData.ice_servers.every(function (s) { return s && s.urls; })) {
            callOptions.iceServers = webhookData.ice_servers;
          }
        }
        console.info('[Fluvio Widget] startCall transport:', callOptions.transport || 'livekit (default)');
        await client.startCall(callOptions);
        if (cancelled() && call === 'idle') client.stopCall();
      } catch (error) {
        console.error('Call failed:', error);
        if (cancelled()) return;
        const blocked = error?.name === 'NotAllowedError';
        tell('error', { message: blocked ? 'Microphone is blocked' : 'Couldn’t connect' });
        hangUp(blocked ? 'Microphone is blocked' : 'Couldn’t connect', blocked ? 'Allow the microphone in your browser, then try again.' : 'Please try again.');
      }
    }

    let orbTalking = null;
    function agentTalking(on) {
      if (call !== 'live' || (orbTalking === on)) return;
      orbTalking = on;
      orb.state(on ? 'talking' : 'listening');
      el.status.textContent = on ? `${speaker} is speaking` : 'Listening…';
    }

    function bindClient() {
      client.on('call_started', () => {
        if (call !== 'connecting') { try { client.stopCall(); } catch (e) {} return; } // cancelled meanwhile
        call = 'live';
        orbTalking = null;
        agentTalking(false);
        startTimer();
        render();
        if (headless) {
          voiceWait = setTimeout(() => fail('The agent didn’t answer'), 20000);
          shareVoice();
        }
      });
      // The SDK attaches its element right after this event
      client.on('call_ready', () => { if (headless) queueMicrotask(shareVoice); });
      client.on('call_ended', () => { if (call !== 'idle') resetCall(); });
      client.on('agent_start_talking', () => agentTalking(true));
      client.on('agent_stop_talking', () => agentTalking(false));

      // Gateway calls send no start/stop events, so talking is read from the agent's sound:
      // starts at once, stops after 600 ms of quiet so it doesn't flicker between words.
      let quietSince = 0;
      client.on('audio', (samples) => {
        if (call !== 'live') return;
        let sum = 0;
        for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
        const rms = Math.sqrt(sum / samples.length), now = performance.now();
        if (rms > 0.01) { quietSince = 0; agentTalking(true); }
        else if (!quietSince) quietSince = now;
        else if (now - quietSince > 600) agentTalking(false);
        if (orbTalking) orb.level(Math.max(rms, 0.012));
      });
      client.on('error', (error) => {
        console.error('[Fluvio Widget] Retell call error:', { code: error?.code, message: error?.message ?? String(error), status: error?.status, detail: error });
        fail('The call was interrupted');
      });
    }

    // ── Panel ──
    function openPanel() {
      if (isOpen()) return;
      applyTheme();
      el.panel.setAttribute('data-open', '');
      el.fab.setAttribute('aria-expanded', 'true');
      if (!hasVoice || (hasChat && config.defaultMode === 'chat')) openChat(); else { view = 'voice'; render(); }
      el.panel.focus({ preventScroll: true });
    }

    function closePanel() {
      if (!isOpen()) return;
      hangUp();
      el.panel.removeAttribute('data-open');
      el.fab.setAttribute('aria-expanded', 'false');
      render();
      el.fab.focus({ preventScroll: true });
    }

    el.fab.addEventListener('click', () => { isOpen() ? closePanel() : openPanel(); });
    el.close.addEventListener('click', closePanel);
    el.back.addEventListener('click', () => { view = 'voice'; render(); el.panel.focus({ preventScroll: true }); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) closePanel(); });
    el.callButton.addEventListener('click', () => { if (!el.callButton.disabled) call === 'idle' ? startCall() : hangUp(); });
    el.mute.addEventListener('click', () => {
      muted = !muted;
      try { muted ? client.mute() : client.unmute(); } catch (e) { muted = !muted; console.warn('Fluvio Widget: mute failed', e); }
      render();
    });
    el.send.addEventListener('click', handleSend);
    el.input.addEventListener('input', sizeInput);
    el.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); handleSend(); }
    });
    window.addEventListener('pagehide', () => hangUp());

    applyTheme();
    render();

    if (hasVoice) {
      loadRetellSDK().then((RetellWebClient) => {
        client = new RetellWebClient();
        bindClient();
        voiceReady = 'ready';
        if (headless) {
          window.FluvioCall = Object.freeze({ start() { if (call === 'idle') startCall(); }, end() { hangUp(); } });
          tell('ready');
        }
      }).catch((error) => {
        console.warn('Fluvio Widget: Voice SDK unavailable, voice calls disabled.', error.message);
        voiceReady = 'unavailable';
        tell('error', { message: 'Voice calls couldn’t load' });
      }).then(() => { if (call === 'idle') el.note.textContent = idleNote(); render(); });
    }
  }

  // ── Saved settings ──────────────────────────────────────────────────────────
  // Checked like anything else from the network: a value that isn't usable is left as it was.
  function applyLook(look) {
    if (!look || typeof look !== 'object') return;
    const oneOf = (name, options) => { if (options.includes(look[name])) config[name] = look[name]; };
    config.color = normalizeHex(look.color) || config.color;
    oneOf('theme', ['auto', 'light', 'dark']);
    oneOf('position', POSITIONS);
    oneOf('fabStyle', ['pill', 'circle']);
    // A website that was set up for one of the two keeps it: the other one may never have been set up for its agent.
    if (!handed || !['voice', 'chat'].includes(attr('mode'))) oneOf('mode', ['dual', 'voice', 'chat']);
    if (Number.isFinite(look.radius)) config.radius = Math.min(28, Math.max(0, Math.round(look.radius)));
    for (const name of ['title', 'subtitle', 'headline', 'fabText', 'chatGreeting', 'agentName']) {
      if (name === 'chatGreeting' && !look[name]) continue; // left empty: the website's own one, or the usual one
      if (typeof look[name] === 'string') config[name] = look[name].trim().slice(0, 300);
    }
  }

  // Waits briefly for the saved settings rather than flash the wrong colour. The last ones read are kept in the
  // visitor's browser, so on later pages the wait is shorter and an outage doesn't change the look.
  // The browser's own cache is skipped, so a colour just saved on the dashboard shows on the next refresh.
  async function loadLook() {
    if (handed) { applyLook(handed); return; }
    if (config.settings === 'off' || !isValidWebhookUrl(config.settings)) return;
    const key = 'fluvio-look-' + config.projectId;
    let kept = null;
    try { kept = JSON.parse(localStorage.getItem(key)); } catch { /* storage is blocked or unreadable */ }
    const fresh = (async () => {
      const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 15000);
      try {
        const response = await fetch(config.settings + encodeURIComponent(config.projectId), { signal: abort.signal, credentials: 'omit', cache: 'no-cache' });
        if (!response.ok) return null;
        const look = await response.json();
        try { localStorage.setItem(key, JSON.stringify(look)); } catch { /* as above */ }
        return look;
      } catch { return null; } finally { clearTimeout(timer); }
    })();
    const soon = await Promise.race([fresh, new Promise((resolve) => setTimeout(resolve, kept ? 1500 : 2500, null))]);
    applyLook(soon || kept);
  }

  async function init() {
    if (!isValidWebhookUrl(config.webhook)) { console.error('Fluvio Widget: data-webhook must be a valid https:// URL'); return; }
    if (!config.projectId) { console.error('Fluvio Widget: data-project-id is required'); return; }
    try {
      await loadLook();
      hasVoice = headless || config.mode !== 'chat';
      hasChat = config.mode !== 'voice';
      shades = orbShades(config.color);
      injectStyles();
      initializeWidget(createWidget());
    } catch (error) {
      console.error('Fluvio Widget: initialization failed', error);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

})();
