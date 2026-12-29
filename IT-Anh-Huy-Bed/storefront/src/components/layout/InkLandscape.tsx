/** Tranh hoàng hôn: mặt trời đỏ rực lặn giữa hai dãy núi, hai bên tối dần vì núi che, hồ phản chiếu ánh đỏ. */
export function InkLandscape() {
  return (
    <svg className="ink-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        {/* Bầu trời: tối ở trên, đỏ rực dần về phía chân trời */}
        <linearGradient id="fk-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3B1008" />
          <stop offset=".38" stopColor="#4A160B" />
          <stop offset=".54" stopColor="#7A2511" />
          <stop offset=".66" stopColor="#B8391C" />
          <stop offset=".75" stopColor="#E04A22" />
          <stop offset="1" stopColor="#E04A22" />
        </linearGradient>
        {/* Quầng sáng toả ra từ mặt trời: càng xa càng tối */}
        <radialGradient id="fk-bloom">
          <stop offset="0" stopColor="#FF8A4C" stopOpacity=".95" />
          <stop offset=".16" stopColor="#FF5A2B" stopOpacity=".7" />
          <stop offset=".38" stopColor="#D8401F" stopOpacity=".42" />
          <stop offset=".68" stopColor="#8F3115" stopOpacity=".18" />
          <stop offset="1" stopColor="#8F3115" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="fk-disc">
          <stop offset="0" stopColor="#FFB067" />
          <stop offset=".55" stopColor="#FF5A2B" />
          <stop offset="1" stopColor="#E8381F" />
        </radialGradient>
        {/* Núi: sáng ở giữa (gần mặt trời), tối hai bên */}
        <linearGradient id="fk-far" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#34100A" />
          <stop offset=".34" stopColor="#7A2511" />
          <stop offset=".5" stopColor="#B8391C" />
          <stop offset=".66" stopColor="#7A2511" />
          <stop offset="1" stopColor="#34100A" />
        </linearGradient>
        <linearGradient id="fk-mid" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#240905" />
          <stop offset=".36" stopColor="#4D170B" />
          <stop offset=".5" stopColor="#7A2511" />
          <stop offset=".64" stopColor="#4D170B" />
          <stop offset="1" stopColor="#240905" />
        </linearGradient>
        <linearGradient id="fk-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2A0B06" />
          <stop offset="1" stopColor="#170603" />
        </linearGradient>
        {/* Hồ: đỏ rực ở giữa (phản chiếu), tối dần ra hai bên và xuống dưới */}
        <linearGradient id="fk-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D8431F" />
          <stop offset=".35" stopColor="#8F3115" />
          <stop offset="1" stopColor="#3B1008" />
        </linearGradient>
        <linearGradient id="fk-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#140502" stopOpacity=".78" />
          <stop offset=".3" stopColor="#140502" stopOpacity=".15" />
          <stop offset=".5" stopColor="#140502" stopOpacity="0" />
          <stop offset=".7" stopColor="#140502" stopOpacity=".15" />
          <stop offset="1" stopColor="#140502" stopOpacity=".78" />
        </linearGradient>
        <radialGradient id="fk-lamp">
          <stop offset="0" stopColor="#FFD27A" stopOpacity=".95" />
          <stop offset="1" stopColor="#FFD27A" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#fk-sky)" />
      <circle cx="800" cy="610" r="720" fill="url(#fk-bloom)" className="ink-sun" />

      {/* mặt trời đỏ rực, lặn sau dãy núi xa */}
      <circle cx="800" cy="602" r="66" fill="url(#fk-disc)" />

      {/* núi xa (khe giữa thấp để thấy mặt trời) */}
      <path d="M0 600 C150 540 260 570 380 530 S600 500 700 560 S760 614 800 614 S900 602 980 556 S1200 500 1330 548 S1520 590 1600 560 V720 H0Z" fill="url(#fk-far)" />
      {/* sương hồng cam trôi trước núi */}
      <g className="ink-mist">
        <rect x="-200" y="590" width="2000" height="34" rx="17" fill="#FF9A66" opacity=".16" />
        <rect x="-100" y="640" width="1800" height="24" rx="12" fill="#FF9A66" opacity=".12" />
      </g>
      {/* núi giữa */}
      <path d="M0 656 C130 616 240 636 340 606 S520 596 620 646 S740 672 800 672 S900 666 1000 638 S1220 596 1340 626 S1520 656 1600 636 V730 H0Z" fill="url(#fk-mid)" />

      {/* hồ phản chiếu */}
      <rect x="0" y="690" width="1600" height="210" fill="url(#fk-lake)" />
      <g className="ink-ripple" fill="#FF8A4C">
        <rect x="725" y="702" width="150" height="7" rx="3.5" opacity=".85" />
        <rect x="705" y="720" width="190" height="8" rx="4" opacity=".7" />
        <rect x="685" y="741" width="230" height="8" rx="4" opacity=".55" />
        <rect x="660" y="764" width="280" height="9" rx="4.5" opacity=".4" />
        <rect x="635" y="790" width="330" height="9" rx="4.5" opacity=".28" />
        <rect x="610" y="820" width="380" height="9" rx="4.5" opacity=".18" />
      </g>
      <g className="ink-ripple" stroke="#FF8A4C" strokeOpacity=".22" strokeWidth="1.6" strokeLinecap="round">
        <path d="M420 740h110M1080 752h120M300 800h90M1230 790h100M520 850h120M960 860h140" />
      </g>

      {/* bóng tối phủ hai bên: núi che mất ánh sáng */}
      <rect width="1600" height="900" fill="url(#fk-shade)" />

      {/* mỏm đá + thông hai bên (chìm trong bóng) */}
      <path d="M0 700 C60 640 120 650 170 610 C210 580 250 610 290 660 C320 700 330 720 360 740 V900 H0Z" fill="url(#fk-near)" />
      <path d="M1600 690 C1540 640 1480 650 1440 600 C1410 570 1370 600 1330 650 C1300 690 1280 720 1240 745 V900 H1600Z" fill="url(#fk-near)" />
      <g fill="#120402">
        <path d="M120 612l-22 46h12l-18 34h14l-16 30h60l-16-30h14l-18-34h12Z" />
        <path d="M200 596l-18 40h10l-15 28h12l-13 26h48l-13-26h12l-15-28h10Z" />
        <path d="M1470 600l-20 44h11l-16 30h13l-15 28h54l-15-28h13l-16-30h11Z" />
        <path d="M1395 614l-16 36h9l-13 25h11l-12 23h42l-12-23h11l-13-25h9Z" />
      </g>

      {/* nhà nhỏ bên hồ: đèn vàng nổi bật trong bóng tối */}
      <g transform="translate(1130 648)">
        <circle cx="34" cy="38" r="64" fill="url(#fk-lamp)" className="ink-window" />
        <path d="M0 40 L36 10 L72 40 V82 H0Z" fill="#1F0804" />
        <path d="M-6 42 L36 6 L78 42" stroke="#0D0402" strokeWidth="5" fill="none" strokeLinecap="round" />
        <rect x="24" y="48" width="22" height="18" rx="2" fill="#FFD27A" className="ink-window" />
        <path d="M0 82 H72" stroke="#0D0402" strokeWidth="3" />
        <rect x="24" y="96" width="22" height="22" fill="#FFD27A" opacity=".28" className="ink-window" />
      </g>

      {/* đôi chim bay ngang qua mặt trời */}
      <g className="ink-birds" stroke="#1F0804" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path className="ink-wing" d="M0 0 q14 -12 26 0 q12 -12 26 0" />
        <path className="ink-wing ink-wing-2" d="M60 22 q10 -9 19 0 q9 -9 19 0" />
      </g>
    </svg>
  );
}
