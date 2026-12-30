<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400" width="1200" height="400">
  <defs>
    <!-- PBR-style noise / grunge texture filter -->
    <filter id="grunge" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="4" seed="7" result="noise"/>
      <feColorMatrix type="saturate" values="0" in="noise" result="grayNoise"/>
      <feComponentTransfer in="grayNoise" result="contrastNoise">
        <feFuncA type="linear" slope="0.35" intercept="0"/>
      </feComponentTransfer>
      <feBlend in="SourceGraphic" in2="contrastNoise" mode="multiply" result="grungeBlend"/>
      <feComposite in="grungeBlend" in2="SourceGraphic" operator="in"/>
    </filter>

    <!-- Heavy shadow / vignette -->
    <radialGradient id="vignette" cx="50%" cy="45%" r="70%">
      <stop offset="0%" stop-color="#000" stop-opacity="0"/>
      <stop offset="45%" stop-color="#000" stop-opacity="0.25"/>
      <stop offset="75%" stop-color="#000" stop-opacity="0.75"/>
      <stop offset="100%" stop-color="#000" stop-opacity="1"/>
    </radialGradient>

    <!-- Moon glow -->
    <radialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#e8e0c8" stop-opacity="1"/>
      <stop offset="30%" stop-color="#c4b896" stop-opacity="0.6"/>
      <stop offset="60%" stop-color="#8a7a5a" stop-opacity="0.2"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>

    <!-- Sky gradient - deep horror night -->
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#020208"/>
      <stop offset="35%" stop-color="#0a0a1a"/>
      <stop offset="65%" stop-color="#12122a"/>
      <stop offset="100%" stop-color="#1a0a0a"/>
    </linearGradient>

    <!-- Fog layer -->
    <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1a1a2e" stop-opacity="0"/>
      <stop offset="40%" stop-color="#2a2a3e" stop-opacity="0.15"/>
      <stop offset="70%" stop-color="#1a1a2e" stop-opacity="0.4"/>
      <stop offset="100%" stop-color="#0a0a12" stop-opacity="0.9"/>
    </linearGradient>

    <!-- Ground gradient with PBR-like depth -->
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1a1410"/>
      <stop offset="30%" stop-color="#0e0a08"/>
      <stop offset="100%" stop-color="#050302"/>
    </linearGradient>

    <!-- Lamp light cone -->
    <radialGradient id="lampLight" cx="50%" cy="0%" r="80%">
      <stop offset="0%" stop-color="#ffcc66" stop-opacity="0.5"/>
      <stop offset="30%" stop-color="#cc8833" stop-opacity="0.2"/>
      <stop offset="70%" stop-color="#663311" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>

    <!-- Red horror glow -->
    <radialGradient id="redGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#8b0000" stop-opacity="0.6"/>
      <stop offset="40%" stop-color="#5a0000" stop-opacity="0.3"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>

    <!-- Iron / metal gradient -->
    <linearGradient id="iron" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3a3a3a"/>
      <stop offset="25%" stop-color="#2a2a2a"/>
      <stop offset="50%" stop-color="#4a4a4a"/>
      <stop offset="75%" stop-color="#1a1a1a"/>
      <stop offset="100%" stop-color="#2a2a2a"/>
    </linearGradient>

    <!-- Rust gradient -->
    <linearGradient id="rust" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#4a2a1a"/>
      <stop offset="50%" stop-color="#3a1a0a"/>
      <stop offset="100%" stop-color="#5a3a2a"/>
    </linearGradient>

    <!-- Deep shadow filter for 3D depth -->
    <filter id="deepShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="blur"/>
      <feOffset dx="4" dy="6" result="offsetBlur"/>
      <feFlood flood-color="#000" flood-opacity="0.85" result="shadowColor"/>
      <feComposite in="shadowColor" in2="offsetBlur" operator="in" result="shadow"/>
      <feMerge>
        <feMergeNode in="shadow"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>

    <filter id="softGlow">
      <feGaussianBlur stdDeviation="3" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>

    <filter id="heavyGlow">
      <feGaussianBlur stdDeviation="8" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>

    <!-- Fog blur filter -->
    <filter id="fogBlur">
      <feGaussianBlur stdDeviation="5"/>
    </filter>

    <filter id="fogBlur2">
      <feGaussianBlur stdDeviation="12"/>
    </filter>

    <!-- Text shadow -->
    <filter id="textShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="blur"/>
      <feOffset dx="2" dy="3" result="offsetBlur"/>
      <feFlood flood-color="#000" flood-opacity="0.9" result="color"/>
      <feComposite in="color" in2="offsetBlur" operator="in" result="shadow"/>
      <feMerge>
        <feMergeNode in="shadow"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <!-- === SKY === -->
  <rect width="1200" height="400" fill="url(#sky)"/>

  <!-- === STARS === -->
  <g fill="#ffffff" opacity="0.3">
    <circle cx="120" cy="45" r="1"/><circle cx="280" cy="30" r="0.8"/>
    <circle cx="450" cy="55" r="1.2"/><circle cx="620" cy="25" r="0.6"/>
    <circle cx="780" cy="40" r="1"/><circle cx="950" cy="60" r="0.7"/>
    <circle cx="1050" cy="35" r="1.1"/><circle cx="190" cy="70" r="0.5"/>
    <circle cx="700" cy="65" r="0.9"/><circle cx="860" cy="20" r="0.7"/>
    <circle cx="520" cy="75" r="0.6"/><circle cx="1130" cy="50" r="0.8"/>
    <circle cx="50" cy="65" r="0.5"/><circle cx="350" cy="80" r="0.7"/>
  </g>

  <!-- === MOON with glow === -->
  <circle cx="900" cy="70" r="45" fill="url(#moonGlow)" filter="url(#heavyGlow)" opacity="0.7"/>
  <circle cx="900" cy="70" r="22" fill="#e8e0c8" opacity="0.9"/>
  <circle cx="900" cy="70" r="22" fill="#c4b896" opacity="0.5"/>
  <!-- Moon craters -->
  <circle cx="893" cy="63" r="4" fill="#b0a888" opacity="0.4"/>
  <circle cx="907" cy="75" r="3" fill="#b0a888" opacity="0.3"/>
  <circle cx="895" cy="78" r="2.5" fill="#b0a888" opacity="0.35"/>
  <circle cx="908" cy="62" r="2" fill="#b0a888" opacity="0.3"/>

  <!-- === DISTANT TREELINE (background silhouette) === -->
  <g fill="#030308" filter="url(#deepShadow)">
    <!-- Left trees -->
    <polygon points="0,280 15,200 30,280"/>
    <polygon points="20,280 40,180 60,280"/>
    <polygon points="45,280 65,190 85,280"/>
    <polygon points="70,280 90,210 110,280"/>
    <polygon points="95,280 115,195 135,280"/>
    <!-- Right trees -->
    <polygon points="1050,280 1070,200 1090,280"/>
    <polygon points="1080,280 1100,185 1120,280"/>
    <polygon points="1110,280 1130,195 1150,280"/>
    <polygon points="1140,280 1160,175 1180,280"/>
    <polygon points="1170,280 1190,210 1200,280"/>
  </g>

  <!-- === ROLLER COASTER SILHOUETTE === -->
  <g stroke="#0a0a14" stroke-width="3" fill="none" filter="url(#deepShadow)" opacity="0.9">
    <!-- Main track -->
    <path d="M 150,280 Q 200,180 280,230 Q 340,260 400,190 Q 460,130 520,200 Q 560,240 600,210" stroke-width="4"/>
    <!-- Support pillars -->
    <line x1="200" y1="210" x2="200" y2="280"/>
    <line x1="280" y1="230" x2="280" y2="280"/>
    <line x1="340" y1="210" x2="340" y2="280"/>
    <line x1="400" y1="190" x2="400" y2="280"/>
    <line x1="460" y1="155" x2="460" y2="280"/>
    <line x1="520" y1="200" x2="520" y2="280"/>
  </g>

  <!-- === FERRIS WHEEL SILHOUETTE === -->
  <g filter="url(#deepShadow)" opacity="0.85">
    <!-- Wheel structure -->
    <circle cx="750" cy="200" r="95" fill="none" stroke="#0a0a14" stroke-width="4"/>
    <circle cx="750" cy="200" r="85" fill="none" stroke="#0a0a14" stroke-width="2"/>
    <circle cx="750" cy="200" r="10" fill="#0a0a14"/>
    <!-- Spokes -->
    <line x1="750" y1="200" x2="750" y2="105" stroke="#0a0a14" stroke-width="2"/>
    <line x1="750" y1="200" x2="750" y2="295" stroke="#0a0a14" stroke-width="2"/>
    <line x1="750" y1="200" x2="655" y2="200" stroke="#0a0a14" stroke-width="2"/>
    <line x1="750" y1="200" x2="845" y2="200" stroke="#0a0a14" stroke-width="2"/>
    <line x1="750" y1="200" x2="685" y2="135" stroke="#0a0a14" stroke-width="2"/>
    <line x1="750" y1="200" x2="815" y2="265" stroke="#0a0a14" stroke-width="2"/>
    <line x1="750" y1="200" x2="815" y2="135" stroke="#0a0a14" stroke-width="2"/>
    <line x1="750" y1="200" x2="685" y2="265" stroke="#0a0a14" stroke-width="2"/>
    <!-- Support legs -->
    <line x1="750" y1="200" x2="710" y2="310" stroke="#0a0a14" stroke-width="5"/>
    <line x1="750" y1="200" x2="790" y2="310" stroke="#0a0a14" stroke-width="5"/>
    <!-- Gondolas (dangling) -->
    <g fill="#0a0a14">
      <rect x="742" y="98" width="16" height="12" rx="2"/>
      <rect x="742" y="288" width="16" height="12" rx="2"/>
      <rect x="648" y="194" width="16" height="12" rx="2"/>
      <rect x="836" y="194" width="16" height="12" rx="2"/>
      <rect x="678" y="128" width="16" height="12" rx="2"/>
      <rect x="808" y="258" width="16" height="12" rx="2"/>
      <rect x="808" y="128" width="16" height="12" rx="2"/>
      <rect x="678" y="258" width="16" height="12" rx="2"/>
    </g>
  </g>

  <!-- === CAROUSEL SILHOUETTE === -->
  <g filter="url(#deepShadow)" opacity="0.85">
    <!-- Tent top -->
    <polygon points="310,220 340,160 370,220" fill="#0a0a14"/>
    <polygon points="370,220 400,155 430,220" fill="#0a0a14"/>
    <polygon points="430,220 460,160 490,220" fill="#0a0a14"/>
    <!-- Poles -->
    <line x1="340" y1="220" x2="340" y2="280" stroke="#0a0a14" stroke-width="3"/>
    <line x1="400" y1="220" x2="400" y2="280" stroke="#0a0a14" stroke-width="3"/>
    <line x1="460" y1="220" x2="460" y2="280" stroke="#0a0a14" stroke-width="3"/>
    <!-- Base -->
    <rect x="310" y="275" width="180" height="8" fill="#0a0a14"/>
  </g>

  <!-- === PARK GATE (foreground left) === -->
  <g filter="url(#deepShadow)">
    <!-- Left pillar -->
    <rect x="40" y="190" width="22" height="120" fill="url(#iron)"/>
    <rect x="36" y="185" width="30" height="10" fill="#2a2a2a"/>
    <circle cx="51" cy="188" r="6" fill="#3a3a3a"/>
    <!-- Right pillar -->
    <rect x="130" y="190" width="22" height="120" fill="url(#iron)"/>
    <rect x="126" y="185" width="30" height="10" fill="#2a2a2a"/>
    <circle cx="141" cy="188" r="6" fill="#3a3a3a"/>
    <!-- Arch -->
    <path d="M 51,190 Q 86,145 141,190" fill="none" stroke="#2a2a2a" stroke-width="6"/>
    <!-- Gate bars (partially open) -->
    <line x1="62" y1="200" x2="62" y2="300" stroke="#1a1a1a" stroke-width="3"/>
    <line x1="74" y1="200" x2="74" y2="300" stroke="#1a1a1a" stroke-width="3"/>
    <line x1="86" y1="200" x2="86" y2="300" stroke="#1a1a1a" stroke-width="3"/>
    <line x1="98" y1="200" x2="98" y2="300" stroke="#1a1a1a" stroke-width="3"/>
    <line x1="110" y1="200" x2="110" y2="300" stroke="#1a1a1a" stroke-width="3"/>
    <line x1="122" y1="200" x2="122" y2="300" stroke="#1a1a1a" stroke-width="3"/>
  </g>

  <!-- === LAMP POSTS === -->
  <!-- Lamp 1 (left) -->
  <g filter="url(#deepShadow)">
    <rect x="196" y="200" width="4" height="100" fill="#1a1a1a"/>
    <rect x="188" y="195" width="20" height="6" fill="#2a2a2a"/>
    <circle cx="198" cy="193" r="5" fill="#ffcc66" filter="url(#softGlow)" opacity="0.9"/>
    <!-- Light cone -->
    <polygon points="198,193 160,290 236,290" fill="url(#lampLight)" opacity="0.4"/>
  </g>

  <!-- Lamp 2 (center-right) -->
  <g filter="url(#deepShadow)">
    <rect x="576" y="210" width="4" height="90" fill="#1a1a1a"/>
    <rect x="568" y="205" width="20" height="6" fill="#2a2a2a"/>
    <circle cx="578" cy="203" r="5" fill="#ffcc66" filter="url(#softGlow)" opacity="0.85"/>
    <polygon points="578,203 540,290 616,290" fill="url(#lampLight)" opacity="0.35"/>
  </g>

  <!-- Lamp 3 (far right, dimmer) -->
  <g filter="url(#deepShadow)" opacity="0.7">
    <rect x="1020" y="220" width="3" height="80" fill="#1a1a1a"/>
    <rect x="1013" y="216" width="17" height="5" fill="#2a2a2a"/>
    <circle cx="1021" cy="214" r="4" fill="#cc9944" filter="url(#softGlow)" opacity="0.7"/>
    <polygon points="1021,214 990,290 1052,290" fill="url(#lampLight)" opacity="0.25"/>
  </g>

  <!-- === GROUND === -->
  <rect x="0" y="280" width="1200" height="120" fill="url(#ground)"/>

  <!-- Ground texture cracks / PBR detail -->
  <g stroke="#0a0806" stroke-width="1" opacity="0.5">
    <path d="M 100,310 Q 150,320 200,315 Q 250,310 300,325"/>
    <path d="M 400,305 Q 450,315 500,310 Q 550,305 600,320"/>
    <path d="M 700,315 Q 750,325 800,318 Q 850,310 900,325"/>
    <path d="M 950,310 Q 1000,320 1050,315 Q 1100,310 1150,320"/>
    <path d="M 50,350 Q 120,360 180,355"/>
    <path d="M 300,340 Q 370,350 440,345"/>
    <path d="M 550,355 Q 620,365 690,358"/>
    <path d="M 780,345 Q 850,355 920,348"/>
    <path d="M 1000,350 Q 1060,360 1120,352"/>
  </g>

  <!-- === PAVED PATH (center perspective) === -->
  <polygon points="480,280 720,280 660,400 540,400" fill="#0e0a08" opacity="0.8"/>
  <!-- Path edge lines -->
  <line x1="480" y1="280" x2="540" y2="400" stroke="#1a1410" stroke-width="2" opacity="0.5"/>
  <line x1="720" y1="280" x2="660" y2="400" stroke="#1a1410" stroke-width="2" opacity="0.5"/>
  <!-- Paving stones -->
  <g fill="none" stroke="#151210" stroke-width="0.8" opacity="0.4">
    <path d="M 500,300 L 700,300"/>
    <path d="M 510,320 L 690,320"/>
    <path d="M 520,340 L 680,340"/>
    <path d="M 530,360 L 670,360"/>
    <path d="M 540,380 L 660,380"/>
  </g>

  <!-- === THE VEILED FIGURE (center path, horror focal point) === -->
  <g filter="url(#deepShadow)">
    <!-- Shadow on ground -->
    <ellipse cx="600" cy="310" rx="30" ry="8" fill="#000" opacity="0.8"/>
    <!-- Dark aura / red glow behind figure -->
    <circle cx="600" cy="260" r="45" fill="url(#redGlow)" opacity="0.4" filter="url(#fogBlur)"/>
    <!-- Body / robe -->
    <path d="M 580,300 Q 575,270 582,250 Q 590,230 600,225 Q 610,230 618,250 Q 625,270 620,300 Z" fill="#080808"/>
    <!-- Veil / hood -->
    <path d="M 585,250 Q 588,220 600,215 Q 612,220 615,250 Q 610,240 600,237 Q 590,240 585,250 Z" fill="#0a0a0a"/>
    <!-- Face area (dark void with faint suggestion) -->
    <ellipse cx="600" cy="238" rx="8" ry="10" fill="#000"/>
    <!-- Eyes - faint red glow -->
    <circle cx="596" cy="236" r="2" fill="#8b0000" filter="url(#softGlow)" opacity="0.8"/>
    <circle cx="604" cy="236" r="2" fill="#8b0000" filter="url(#softGlow)" opacity="0.8"/>
    <!-- Subtle robe folds -->
    <path d="M 590,260 Q 595,280 592,300" stroke="#111" stroke-width="1" fill="none" opacity="0.5"/>
    <path d="M 610,260 Q 605,280 608,300" stroke="#111" stroke-width="1" fill="none" opacity="0.5"/>
  </g>

  <!-- === FOG LAYERS === -->
  <!-- Far fog -->
  <rect x="0" y="250" width="1200" height="150" fill="url(#fog)" filter="url(#fogBlur2)" opacity="0.6"/>
  <!-- Mid fog swirls -->
  <g filter="url(#fogBlur)" opacity="0.25">
    <ellipse cx="200" cy="290" rx="150" ry="25" fill="#2a2a4e"/>
    <ellipse cx="500" cy="300" rx="180" ry="20" fill="#1a1a3e"/>
    <ellipse cx="850" cy="285" rx="160" ry="22" fill="#2a2a4e"/>
    <ellipse cx="1100" cy="295" rx="140" ry="18" fill="#1a1a3e"/>
  </g>
  <!-- Near fog -->
  <g filter="url(#fogBlur2)" opacity="0.35">
    <ellipse cx="300" cy="320" rx="200" ry="30" fill="#0a0a1a"/>
    <ellipse cx="750" cy="330" rx="220" ry="28" fill="#0a0a1a"/>
    <ellipse cx="1050" cy="315" rx="180" ry="25" fill="#0a0a1a"/>
  </g>

  <!-- === FOREGROUND SHADOWY VIGNETTE === -->
  <rect width="1200" height="400" fill="url(#vignette)" opacity="0.7"/>

  <!-- === PBR GRUNGE OVERLAY === -->
  <rect width="1200" height="400" fill="#000" opacity="0.15" filter="url(#grunge)"/>

  <!-- === TITLE TEXT with heavy shadow and glow === -->
  <g filter="url(#textShadow)">
    <text x="600" y="155" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="58" font-weight="bold" fill="#8b0000" letter-spacing="6" opacity="0.9">
      THE CURSED PARK
    </text>
    <text x="600" y="155" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="58" font-weight="bold" fill="#cc1111" letter-spacing="6" opacity="0.4" filter="url(#heavyGlow)">
      THE CURSED PARK
    </text>
  </g>

  <!-- Subtitle -->
  <text x="600" y="185" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="16" fill="#886644" letter-spacing="8" opacity="0.8" filter="url(#textShadow)">
    THE GATES ARE LOCKED · THE PARK IS AWAKE
  </text>

  <!-- === SCRATCHES / DAMAGE overlay === -->
  <g stroke="#ffffff" stroke-width="0.5" opacity="0.06">
    <line x1="50" y1="20" x2="180" y2="380"/>
    <line x1="350" y1="0" x2="380" y2="400"/>
    <line x1="800" y1="10" x2="820" y2="390"/>
    <line x1="1100" y1="30" x2="1150" y2="370"/>
  </g>

  <!-- === BLOOD DRIPS (horror accent) === -->
  <g fill="#5a0000" opacity="0.6">
    <path d="M 40,185 Q 42,195 40,210 Q 38,195 40,185 Z"/>
    <path d="M 130,185 Q 132,200 130,215 Q 128,200 130,185 Z"/>
    <ellipse cx="40" cy="212" rx="2" ry="3" fill="#6a0000" opacity="0.5"/>
    <ellipse cx="130" cy="218" rx="2" ry="3" fill="#6a0000" opacity="0.4"/>
  </g>

</svg>
