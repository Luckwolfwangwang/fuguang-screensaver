'use strict';

/**
 * The two mascots, drawn as inline SVG so every part can be animated with CSS.
 * 飚速布: white helmet, rabbit ears, brown leather goggles, yellow racing suit
 *        and a dotted bandana - the "speed" look.
 * 鲨牙布: a bangboo wearing a shark costume, giant open mouth with teeth and
 *        two yellow ring eyes - the "shark" look.
 * Motion lives in scene.css: jelly squash-and-stretch, ear wobble, tail wag.
 */

const RACER = `
<svg class="bb-svg" viewBox="0 0 420 560" role="img" aria-label="飚速布">
  <defs>
    <linearGradient id="rShell" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.55" stop-color="#eff4fa"/>
      <stop offset="1" stop-color="#c6d1e0"/>
    </linearGradient>
    <linearGradient id="rSuit" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#ffdc66"/>
      <stop offset="0.5" stop-color="#f3c63e"/>
      <stop offset="1" stop-color="#cd941f"/>
    </linearGradient>
    <linearGradient id="rLeather" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#b98a5c"/>
      <stop offset="1" stop-color="#6d4629"/>
    </linearGradient>
    <linearGradient id="rLens" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#39424f"/>
      <stop offset="0.45" stop-color="#141821"/>
      <stop offset="1" stop-color="#3f4a5c"/>
    </linearGradient>
    <linearGradient id="rFace" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#191d25"/>
      <stop offset="1" stop-color="#07090d"/>
    </linearGradient>
    <linearGradient id="rBand" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#363b4c"/>
      <stop offset="1" stop-color="#161920"/>
    </linearGradient>
    <filter id="rGlow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="rFloor" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
  </defs>

  <ellipse class="bb-shadow" cx="210" cy="528" rx="112" ry="17" fill="#000" opacity="0.4" filter="url(#rFloor)"/>

  <g class="bb-jelly">
    <!-- rabbit ears -->
    <g class="ear ear-l">
      <path d="M166 150 C148 108 146 52 172 30 C198 10 218 46 214 96 C212 120 208 136 202 152 Z"
            fill="url(#rShell)" stroke="#c9d4e2" stroke-width="2"/>
      <path class="ear-inner" d="M176 140 C166 104 168 62 184 44 C196 32 204 52 202 84 C201 106 196 126 190 142 Z" fill="#dfe7f1" opacity="0.7"/>
    </g>
    <g class="ear ear-r">
      <path d="M232 148 C234 104 244 44 270 28 C296 12 312 46 304 96 C300 122 292 140 284 154 Z"
            fill="url(#rShell)" stroke="#c9d4e2" stroke-width="2"/>
      <path class="ear-band" d="M240 104 C258 92 284 88 300 98 L296 126 C280 116 258 118 240 130 Z" fill="#232733"/>
      <path class="ear-band-stitch" d="M246 112 C262 102 282 100 295 106" stroke="#596272" stroke-width="2" stroke-dasharray="3 4" fill="none"/>
    </g>

    <!-- legs peek out under the suit -->
    <g class="racer-feet">
      <rect x="166" y="498" width="40" height="28" rx="14" fill="#dda428"/>
      <rect x="214" y="498" width="40" height="28" rx="14" fill="#dda428"/>
    </g>

    <!-- racing suit body -->
    <path class="suit" d="M210 256 C144 256 106 316 106 390 C106 464 146 516 210 516 C274 516 314 464 314 390 C314 316 276 256 210 256 Z"
          fill="url(#rSuit)"/>
    <path class="suit-shade" d="M210 256 C274 256 314 316 314 390 C314 454 284 504 236 514 C280 488 298 442 298 392 C298 322 264 274 210 260 Z"
          fill="#c98f1c" opacity="0.28"/>

    <!-- arms -->
    <path class="arm arm-l" d="M116 342 C96 348 88 374 94 396 C100 414 118 418 134 408 C128 386 122 364 116 342 Z"
          fill="url(#rSuit)" stroke="#c99322" stroke-width="2"/>
    <g class="arm arm-r">
      <path d="M304 338 C324 344 332 370 326 392 C320 410 302 414 286 404 C292 382 298 360 304 338 Z"
            fill="url(#rSuit)" stroke="#c99322" stroke-width="2"/>
      <path class="sleeve" d="M316 386 C330 382 344 388 346 400 C348 412 338 420 326 416 C318 410 314 398 316 386 Z" fill="#1b1e26"/>
    </g>

    <!-- bandana -->
    <path class="bandana" d="M128 300 L292 300 L266 414 Q210 438 154 414 Z" fill="url(#rBand)"/>
    <g class="bandana-dots" fill="#eef3f9" opacity="0.95">
      <g transform="translate(174 340) scale(1.05)">
        <ellipse cx="-6.5" cy="-19" rx="3.6" ry="10.5" transform="rotate(-16)"/>
        <ellipse cx="6.5" cy="-19" rx="3.6" ry="10.5" transform="rotate(16)"/>
        <circle cx="0" cy="0" r="11"/>
      </g>
      <g transform="translate(230 360) scale(0.88)">
        <ellipse cx="-6.5" cy="-19" rx="3.6" ry="10.5" transform="rotate(-16)"/>
        <ellipse cx="6.5" cy="-19" rx="3.6" ry="10.5" transform="rotate(16)"/>
        <circle cx="0" cy="0" r="11"/>
      </g>
      <g transform="translate(196 394) scale(0.68)">
        <ellipse cx="-6.5" cy="-19" rx="3.6" ry="10.5" transform="rotate(-16)"/>
        <ellipse cx="6.5" cy="-19" rx="3.6" ry="10.5" transform="rotate(16)"/>
        <circle cx="0" cy="0" r="11"/>
      </g>
    </g>

    <!-- belly pocket -->
    <g class="pocket">
      <path d="M172 436 L250 436 L244 484 Q211 496 178 484 Z" fill="#f0bd35" stroke="#a9791a" stroke-width="2.6" stroke-dasharray="4 5" opacity="0.95"/>
      <circle cx="211" cy="452" r="5" fill="#8f6b12"/>
      <path d="M182 446 L240 446" stroke="#ffffff" stroke-width="2" opacity="0.35" stroke-linecap="round"/>
    </g>

    <!-- helmet -->
    <path class="helmet" d="M210 116 C286 116 326 174 326 258 L326 304 L94 304 L94 258 C94 174 134 116 210 116 Z" fill="url(#rShell)"/>
    <path class="helmet-shade" d="M94 258 L94 304 L326 304 L326 258 C326 292 300 314 262 318 L158 318 C120 314 94 292 94 258 Z" fill="#b9c6d7" opacity="0.35"/>

    <!-- face -->
    <rect class="face-seal" x="141" y="205" width="138" height="132" rx="54" fill="#b3c1d2"/>
    <rect class="face" x="146" y="210" width="128" height="122" rx="50" fill="url(#rFace)"/>
    <g class="eyes">
      <ellipse class="eye eye-l" cx="180" cy="266" rx="14" ry="25" fill="#ffffff"/>
      <ellipse class="eye eye-r" cx="240" cy="266" rx="14" ry="25" fill="#ffffff"/>
    </g>

    <!-- leather trim around the face + chin strap -->
    <path class="trim" d="M134 296 L134 254 C134 214 160 192 210 192 C260 192 286 214 286 254 L286 296"
          stroke="url(#rLeather)" stroke-width="9" stroke-linecap="round" fill="none"/>
    <path class="trim-stitch" d="M140 298 L140 254 C140 218 165 198 210 198 C255 198 280 218 280 254 L280 298"
          stroke="#e6bb8c" stroke-width="1.5" stroke-dasharray="4 5" fill="none" opacity="0.7"/>
    <path class="chin-strap" d="M136 304 C160 348 260 348 284 304" stroke="url(#rLeather)" stroke-width="9" stroke-linecap="round" fill="none"/>

    <!-- helmet rim light -->
    <path class="helmet-rim" d="M118 252 C122 166 160 118 210 114 C262 118 298 166 302 252"
          stroke="#ffffff" stroke-width="3.5" opacity="0.5" fill="none" stroke-linecap="round"/>

    <!-- goggles -->
    <g class="goggles">
      <g class="lens lens-l">
        <rect x="146" y="150" width="64" height="60" rx="18" fill="url(#rLens)" stroke="url(#rLeather)" stroke-width="9"/>
        <path class="lens-shine" d="M160 176 L188 198" stroke="#8f9db2" stroke-width="5" stroke-linecap="round" opacity="0.75"/>
      </g>
      <g class="lens lens-r">
        <rect x="212" y="150" width="64" height="60" rx="18" fill="url(#rLens)" stroke="url(#rLeather)" stroke-width="9"/>
        <path class="lens-shine" d="M226 176 L254 198" stroke="#8f9db2" stroke-width="5" stroke-linecap="round" opacity="0.75"/>
      </g>
      <path class="goggle-bridge" d="M210 172 L212 172" stroke="url(#rLeather)" stroke-width="10"/>
      <rect class="goggle-strap" x="272" y="176" width="58" height="20" rx="9" fill="#232733" transform="rotate(-7 300 186)"/>
      <circle class="goggle-buckle" cx="326" cy="196" r="13" fill="#dfe5ee" stroke="#9aa7b8" stroke-width="3"/>
      <circle class="goggle-rivet" cx="326" cy="196" r="4" fill="#9aa7b8"/>
    </g>
  </g>

  <g class="zzz racer-zzz" aria-hidden="true">
    <text class="z z1" x="330" y="120" font-size="30" fill="#cdefff" font-family="Segoe UI, sans-serif">z</text>
    <text class="z z2" x="352" y="90" font-size="40" fill="#cdefff" font-family="Segoe UI, sans-serif">Z</text>
    <text class="z z3" x="380" y="58" font-size="50" fill="#cdefff" font-family="Segoe UI, sans-serif">Z</text>
  </g>
</svg>`;

const SHARK = `
<svg class="bb-svg" viewBox="0 0 460 500" role="img" aria-label="鲨牙布">
  <defs>
    <linearGradient id="sSkin" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="#8fc0d8"/>
      <stop offset="0.5" stop-color="#6fa6c4"/>
      <stop offset="1" stop-color="#4a7c9b"/>
    </linearGradient>
    <linearGradient id="sSkinDark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6fa6c4"/>
      <stop offset="1" stop-color="#39637f"/>
    </linearGradient>
    <linearGradient id="sBelly" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbfdff"/>
      <stop offset="1" stop-color="#d7e3ec"/>
    </linearGradient>
    <linearGradient id="sMouth" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0" stop-color="#b8443f"/>
      <stop offset="1" stop-color="#842a29"/>
    </linearGradient>
    <radialGradient id="sEye" cx="0.5" cy="0.45" r="0.55">
      <stop offset="0" stop-color="#ffd94a"/>
      <stop offset="0.75" stop-color="#f2b821"/>
      <stop offset="1" stop-color="#c98c12"/>
    </radialGradient>
    <filter id="sFloor" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
  </defs>

  <ellipse class="bb-shadow" cx="230" cy="474" rx="110" ry="16" fill="#000" opacity="0.4" filter="url(#sFloor)"/>

  <g class="bb-jelly">
    <!-- tail -->
    <g class="shark-tail">
      <path d="M348 296 C392 268 440 258 458 276 C442 290 428 300 434 318 C414 328 378 342 350 344 Z" fill="url(#sSkinDark)"/>
    </g>

    <!-- legs -->
    <g class="shark-legs">
      <rect x="176" y="414" width="44" height="58" rx="20" fill="url(#sSkinDark)"/>
      <rect x="240" y="414" width="44" height="58" rx="20" fill="url(#sSkinDark)"/>
    </g>

    <!-- body -->
    <path class="shark-body" d="M230 168 C312 168 360 226 360 306 C360 390 306 448 230 448 C154 448 100 390 100 306 C100 226 148 168 230 168 Z"
          fill="url(#sSkin)"/>
    <ellipse class="shark-belly" cx="230" cy="356" rx="96" ry="84" fill="url(#sBelly)"/>
    <g class="shark-sticker" transform="rotate(-9 258 356)">
      <rect x="196" y="330" width="124" height="48" rx="6" fill="#bf3a3a"/>
      <text x="258" y="365" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="27"
            font-weight="700" fill="#f6f1e6" letter-spacing="1">SHARK</text>
    </g>

    <!-- fins -->
    <path class="shark-fin fin-l" d="M106 320 C86 330 78 352 86 372 C96 366 104 350 110 336 Z" fill="url(#sSkinDark)"/>
    <path class="shark-fin fin-r" d="M354 322 C374 332 382 354 374 374 C364 368 356 352 350 338 Z" fill="url(#sSkinDark)"/>

    <!-- head -->
    <path class="shark-head" d="M150 158 C214 96 318 96 372 156 C404 192 410 240 390 272 C368 308 322 320 276 314 C232 308 190 288 166 258 C134 218 130 188 150 158 Z"
          fill="url(#sSkin)"/>
    <path class="shark-head-rim" d="M176 142 C218 108 280 106 332 138" stroke="#d8f0ff" stroke-width="4" opacity="0.4" fill="none" stroke-linecap="round"/>
    <!-- dorsal fin -->
    <path class="shark-dorsal" d="M152 134 L62 6 C112 12 174 58 204 106 C182 116 164 126 152 134 Z" fill="url(#sSkinDark)"/>
    <path class="shark-dorsal-rim" d="M150 128 L70 20 C112 26 166 64 194 104" stroke="#9ecbe0" stroke-width="3" opacity="0.5" fill="none" stroke-linecap="round"/>
    <!-- gills + eye -->
    <g class="shark-gills" stroke="#3f6d8a" stroke-width="4" stroke-linecap="round" opacity="0.8">
      <path d="M338 214 L356 208"/><path d="M340 228 L358 222"/><path d="M342 242 L360 236"/>
    </g>
    <ellipse class="shark-eye" cx="372" cy="196" rx="13" ry="16" fill="#20272e"/>

    <!-- the giant mouth -->
    <g class="shark-mouth">
      <path class="mouth-outer" d="M120 268 C118 200 172 150 236 152 C300 154 336 200 332 250 C328 302 282 330 222 330 C164 330 122 312 120 268 Z"
            fill="#f2f6f9"/>
      <path class="mouth-rim" d="M130 264 C130 206 178 164 234 166 C292 168 322 208 318 250 C314 294 274 320 220 320 C168 320 130 304 130 264 Z"
            fill="url(#sMouth)"/>
      <path class="mouth-cavity" d="M144 262 C144 214 184 180 232 182 C280 184 306 216 302 250 C298 288 264 306 220 306 C176 306 144 292 144 262 Z"
            fill="#0b0d11"/>
      <g class="teeth teeth-upper" fill="#fbfdfe">
        <path d="M150 252 L166 268 L180 250 L196 268 L210 248 L226 268 L240 248 L256 268 L270 250 L286 268 L298 252 L300 238 L150 238 Z"/>
      </g>
      <g class="teeth teeth-lower" fill="#fbfdfe">
        <path d="M152 286 L168 268 L184 288 L200 268 L216 290 L232 268 L248 290 L264 268 L280 288 L294 270 L296 300 L152 300 Z"/>
      </g>
      <g class="shark-eyes">
        <circle class="eye eye-l" cx="196" cy="240" r="15" fill="url(#sEye)"/>
        <circle class="eye eye-r" cx="252" cy="240" r="15" fill="url(#sEye)"/>
        <circle cx="196" cy="240" r="8" fill="#0b0d11"/>
        <circle cx="252" cy="240" r="8" fill="#0b0d11"/>
        <circle cx="200" cy="236" r="3" fill="#fff" opacity="0.85"/>
        <circle cx="256" cy="236" r="3" fill="#fff" opacity="0.85"/>
      </g>
      <path class="mouth-shine" d="M262 196 C284 206 296 224 296 244" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity="0.18" fill="none"/>
    </g>
  </g>

  <g class="zzz shark-zzz" aria-hidden="true">
    <text class="z z1" x="352" y="120" font-size="28" fill="#cdefff" font-family="Segoe UI, sans-serif">z</text>
    <text class="z z2" x="374" y="92" font-size="38" fill="#cdefff" font-family="Segoe UI, sans-serif">Z</text>
    <text class="z z3" x="400" y="62" font-size="46" fill="#cdefff" font-family="Segoe UI, sans-serif">Z</text>
  </g>
</svg>`;

if (typeof window !== 'undefined') {
  window.__MASCOTS = { racer: RACER, shark: SHARK };
}
