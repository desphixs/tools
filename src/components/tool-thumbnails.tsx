export function FramecraftThumbnail() {
  return (
    <svg viewBox="0 0 360 190" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="framecraft-wash" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d9ccfb" />
          <stop offset="0.52" stopColor="#f4eff7" />
          <stop offset="1" stopColor="#f2d0c3" />
        </linearGradient>
        <linearGradient id="framecraft-canvas" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f0eafb" />
          <stop offset="1" stopColor="#f8eeea" />
        </linearGradient>
        <filter id="framecraft-shadow" x="-20%" y="-25%" width="140%" height="160%">
          <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#65576f" floodOpacity="0.17" />
        </filter>
      </defs>
      <rect width="360" height="190" rx="22" fill="url(#framecraft-wash)" />
      <rect
        x="91"
        y="39"
        width="174"
        height="111"
        rx="19"
        fill="#fff"
        opacity="0.54"
        transform="rotate(-7 178 94)"
      />
      <rect
        x="101"
        y="31"
        width="168"
        height="113"
        rx="19"
        fill="#fff"
        opacity="0.7"
        transform="rotate(-4 185 87)"
      />
      <g transform="rotate(4 180 96)" filter="url(#framecraft-shadow)">
        <rect x="96" y="39" width="168" height="112" rx="19" fill="#fff" />
        <rect x="105" y="48" width="150" height="94" rx="13" fill="url(#framecraft-canvas)" />
      </g>
    </svg>
  );
}

export function ScreenRecorderThumbnail() {
  return (
    <svg viewBox="0 0 360 190" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="recorder-wash" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d9ccfb" />
          <stop offset="0.52" stopColor="#f4eff7" />
          <stop offset="1" stopColor="#f2d0c3" />
        </linearGradient>
        <filter id="recorder-shadow" x="-20%" y="-25%" width="140%" height="160%">
          <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#65576f" floodOpacity="0.15" />
        </filter>
      </defs>
      <rect width="360" height="190" rx="22" fill="url(#recorder-wash)" />
      <g filter="url(#recorder-shadow)">
        <rect x="75" y="27" width="210" height="136" rx="13" fill="#fff" />
        <path d="M75 40a13 13 0 0 1 13-13h184a13 13 0 0 1 13 13v6H75Z" fill="#faf9fc" />
        <circle cx="88" cy="37" r="2.5" fill="#d5cbdc" />
        <circle cx="97" cy="37" r="2.5" fill="#d5cbdc" />
        <circle cx="106" cy="37" r="2.5" fill="#d5cbdc" />
        <rect x="240" y="32" width="31" height="10" rx="5" fill="#f9e1e4" />
        <circle cx="247" cy="37" r="2.5" fill="#d86b7b" />
        <rect x="88" y="56" width="184" height="65" rx="6" fill="#eee8f7" />
        <circle cx="180" cy="88.5" r="13" fill="#fff" opacity="0.9" />
        <path d="m177 82 10 6.5-10 6.5Z" fill="#a49abe" />
        <rect x="88" y="131" width="184" height="19" rx="5" fill="#f4f1f8" />
        <rect x="92" y="135" width="63" height="11" rx="3" fill="#d7cef0" />
        <rect x="158" y="135" width="54" height="11" rx="3" fill="#e2daf3" />
        <rect x="215" y="135" width="53" height="11" rx="3" fill="#d7cef0" />
        <path d="M176 128v22" stroke="#8772d0" strokeWidth="2" strokeLinecap="round" />
        <circle cx="176" cy="128" r="3" fill="#8772d0" />
      </g>
    </svg>
  );
}

export function CollageThumbnail() {
  return (
    <svg viewBox="0 0 360 190" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="collage-wash" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e8ebf0" />
          <stop offset="0.55" stopColor="#eeebf5" />
          <stop offset="1" stopColor="#e7e1ef" />
        </linearGradient>
        <filter id="collage-board-shadow" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#777086" floodOpacity="0.13" />
        </filter>
      </defs>
      <rect width="360" height="190" rx="22" fill="url(#collage-wash)" />
      <rect x="81" y="17" width="198" height="156" rx="17" fill="#fff" opacity="0.86" filter="url(#collage-board-shadow)" />
      <g>
        <rect x="94" y="30" width="52" height="60" rx="10" fill="#ded7f3" />
        <rect x="154" y="30" width="52" height="60" rx="10" fill="#cfc4ed" />
        <rect x="214" y="30" width="52" height="60" rx="10" fill="#e5def5" />
        <rect x="94" y="100" width="52" height="60" rx="10" fill="#d2c8ef" />
        <rect x="154" y="100" width="52" height="60" rx="10" fill="#e3ddf4" />
        <rect x="214" y="100" width="52" height="60" rx="10" fill="#d8cef1" />
      </g>
    </svg>
  );
}

export function DeviceMockupsThumbnail() {
  return (
    <svg viewBox="0 0 360 190" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="device-mockup-wash" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d9ccfb" />
          <stop offset="0.52" stopColor="#f4eff7" />
          <stop offset="1" stopColor="#f2d0c3" />
        </linearGradient>
        <linearGradient id="device-mockup-screen" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#eee8fa" />
          <stop offset="1" stopColor="#f8efec" />
        </linearGradient>
        <filter id="device-mockup-shadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#65576f" floodOpacity="0.16" />
        </filter>
      </defs>
      <rect width="360" height="190" rx="22" fill="url(#device-mockup-wash)" />
      <ellipse cx="180" cy="165" rx="109" ry="6" fill="#766d7c" opacity="0.08" />
      <g filter="url(#device-mockup-shadow)">
        <rect x="139" y="29" width="145" height="100" rx="10" fill="#fbfafc" stroke="#bdb5c6" strokeWidth="1.5" />
        <rect x="146" y="36" width="131" height="78" rx="5" fill="url(#device-mockup-screen)" />
        <rect x="155" y="45" width="55" height="5" rx="2.5" fill="#c2b7dc" />
        <rect x="155" y="55" width="37" height="4" rx="2" fill="#d4cbe6" />
        <rect x="222" y="47" width="43" height="53" rx="5" fill="#d9cfee" />
        <path d="M202 129h19l3 14h-25Z" fill="#eeeaf1" stroke="#c9c2ce" strokeWidth="1.2" />
        <rect x="190" y="142" width="43" height="4" rx="2" fill="#d9d2dd" />
        <rect x="72" y="63" width="146" height="84" rx="9" fill="#fbfafc" stroke="#bdb5c6" strokeWidth="1.5" />
        <rect x="79" y="70" width="132" height="68" rx="4" fill="#ece6f7" />
        <rect x="88" y="79" width="30" height="50" rx="3" fill="#d7cdee" />
        <rect x="125" y="79" width="76" height="25" rx="3" fill="#f8f4fa" />
        <rect x="125" y="110" width="48" height="4" rx="2" fill="#cbc0e1" />
        <rect x="125" y="119" width="64" height="4" rx="2" fill="#d7cfea" />
        <path d="M67 148h156l12 11c2 2 0 4-3 4H58c-3 0-5-2-3-4Z" fill="#fbfafc" stroke="#d1cbd7" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M126 149h39l5 5h-49Z" fill="#e7e1ec" />
      </g>
    </svg>
  );
}

export function AppStoreScreenshotsThumbnail() {
  return (
    <svg viewBox="0 0 360 190" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="app-store-wash" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d9ccfb" />
          <stop offset="0.52" stopColor="#f4eff7" />
          <stop offset="1" stopColor="#f2d0c3" />
        </linearGradient>
        <linearGradient id="app-store-screen" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ede7f8" />
          <stop offset="1" stopColor="#f7eeeb" />
        </linearGradient>
        <filter id="app-store-phone-shadow" x="-25%" y="-15%" width="150%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#65576f" floodOpacity="0.13" />
        </filter>
      </defs>
      <rect width="360" height="190" rx="22" fill="url(#app-store-wash)" />
      <g filter="url(#app-store-phone-shadow)" transform="rotate(-5 96 96)">
        <rect x="65" y="35" width="62" height="122" rx="14" fill="#fbfafc" stroke="#d8d2dd" strokeWidth="1.5" />
        <rect x="71" y="42" width="50" height="108" rx="10" fill="url(#app-store-screen)" />
        <circle cx="96" cy="39" r="1.4" fill="#b8b1bf" />
      </g>
      <g filter="url(#app-store-phone-shadow)">
        <rect x="149" y="24" width="62" height="142" rx="14" fill="#fbfafc" stroke="#d8d2dd" strokeWidth="1.5" />
        <rect x="155" y="31" width="50" height="128" rx="10" fill="url(#app-store-screen)" />
        <circle cx="180" cy="28" r="1.4" fill="#b8b1bf" />
      </g>
      <g filter="url(#app-store-phone-shadow)" transform="rotate(5 264 96)">
        <rect x="233" y="35" width="62" height="122" rx="14" fill="#fbfafc" stroke="#d8d2dd" strokeWidth="1.5" />
        <rect x="239" y="42" width="50" height="108" rx="10" fill="url(#app-store-screen)" />
        <circle cx="264" cy="39" r="1.4" fill="#b8b1bf" />
      </g>
    </svg>
  );
}

export function SocialAssetExporterThumbnail() {
  return (
    <svg viewBox="0 0 360 190" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="social-pack-wash" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d9ccfb" />
          <stop offset="0.52" stopColor="#f4eff7" />
          <stop offset="1" stopColor="#f2d0c3" />
        </linearGradient>
        <linearGradient id="social-pack-art" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e5def5" />
          <stop offset="1" stopColor="#f4e9e9" />
        </linearGradient>
      </defs>
      <rect width="360" height="190" rx="22" fill="url(#social-pack-wash)" />
      <rect x="28" y="43" width="104" height="104" rx="16" fill="#fff" opacity="0.9" />
      <rect x="36" y="51" width="88" height="88" rx="10" fill="url(#social-pack-art)" />
      <path d="M145 95h34m-7-6 7 6-7 6" fill="none" stroke="#a79bb9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="194" y="49" width="45" height="92" rx="11" fill="#fff" opacity="0.9" />
      <rect x="200" y="55" width="33" height="80" rx="7" fill="url(#social-pack-art)" />
      <rect x="251" y="66" width="57" height="57" rx="11" fill="#fff" opacity="0.9" />
      <rect x="257" y="72" width="45" height="45" rx="7" fill="url(#social-pack-art)" />
      <rect x="320" y="80" width="32" height="29" rx="8" fill="#fff" opacity="0.9" />
      <rect x="325" y="85" width="22" height="19" rx="5" fill="url(#social-pack-art)" />
    </svg>
  );
}

export function GifMakerThumbnail() {
  return (
    <svg viewBox="0 0 360 190" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="gif-maker-wash" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d9ccfb" />
          <stop offset="0.52" stopColor="#f4eff7" />
          <stop offset="1" stopColor="#f2d0c3" />
        </linearGradient>
        <linearGradient id="gif-maker-frame" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e7e0f6" />
          <stop offset="1" stopColor="#f5e9e7" />
        </linearGradient>
        <filter id="gif-maker-shadow" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#65576f" floodOpacity="0.12" />
        </filter>
      </defs>
      <rect width="360" height="190" rx="22" fill="url(#gif-maker-wash)" />
      <rect x="54" y="30" width="252" height="130" rx="18" fill="#fff" opacity="0.9" filter="url(#gif-maker-shadow)" />
      <rect x="67" y="43" width="70" height="104" rx="11" fill="url(#gif-maker-frame)" />
      <rect x="145" y="43" width="70" height="104" rx="11" fill="#ded5f2" />
      <rect x="223" y="43" width="70" height="104" rx="11" fill="#f0e9f7" />
      <circle cx="180" cy="95" r="19" fill="#fff" opacity="0.96" />
      <path d="M177 86v18l14-9Z" fill="#907cba" />
    </svg>
  );
}
