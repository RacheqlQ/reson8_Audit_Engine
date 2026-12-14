// Reson8 Mastersource intake — attached 3D Venus–Earth 8:13 orbital mesh.
// Visual layer only; public/app.js remains responsible for validation and audit submission.
(function () {
      const canvas = document.getElementById('wave-canvas') || document.getElementById('soundCore');
      const dropzone = document.getElementById('dropzone') || document.getElementById('observatoryCard');
      const ctx = canvas && canvas.getContext('2d');
      const fileInput = document.getElementById('audioFile');
      const dropTitle = dropzone && dropzone.querySelector('.drop-copy strong');
      const dropSub = dropzone && dropzone.querySelector('.drop-copy span');
      const loadedBadge = document.getElementById('loaded-badge');

      if (!canvas || !dropzone || !ctx) return;

      let prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Sacred Geometry & Earth–Venus 8:13 Orbital Constants
      const PHI = (1 + Math.sqrt(5)) / 2; // 1.6180339887
      const FIB_SET = new Set([1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233]);

      // 3D Front-Facing Wave Mesh Grid (fills 100% of container frame)
      const COLS = 68;
      const ROWS = 34;

      let W = 738;
      let H = 441;
      let SPAN_X = 4.18;
      let SPAN_Y = 2.55;
      let R_EARTH_X = 1.68;
      let R_EARTH_Y = 1.08;
      let R_VENUS_X = R_EARTH_X / PHI;
      let R_VENUS_Y = R_EARTH_Y / PHI;
      let dpr = 1;

      function updateDimensions() {
        const rect = dropzone.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          W = rect.width;
          H = rect.height;
        }
        // Re-read DPR after orientation/zoom/display changes (not just at first load).
        // A modest mobile cap avoids oversized backing stores on iPhone and Android GPUs.
        const mobileViewport = window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
        dpr = Math.min(window.devicePixelRatio || 1, mobileViewport ? 1.5 : 2);
        canvas.width = Math.max(1, Math.round(W * dpr));
        canvas.height = Math.max(1, Math.round(H * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const aspect = W / Math.max(1, H);
        SPAN_Y = 1.92;
        SPAN_X = SPAN_Y * aspect * 1.08;
        R_EARTH_Y = 0.80;
        R_EARTH_X = R_EARTH_Y * Math.min(1.85, aspect * 0.94);
        R_VENUS_X = R_EARTH_X / PHI;
        R_VENUS_Y = R_EARTH_Y / PHI;
      }

      let resizeObserver = null;
      function handleResize() {
        updateDimensions();
        if (prefersReducedMotion) renderFrame(simTime);
      }
      updateDimensions();
      if (window.ResizeObserver) {
        resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(dropzone);
      } else {
        window.addEventListener('resize', handleResize, { passive: true });
      }
      // visualViewport catches iOS Safari viewport changes and mobile browser chrome shifts.
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', handleResize, { passive: true });
      }

      // Starlight mesh cells (born, glowing, and dying out inside the 3D wave mesh)
      const STAR_COUNT = 14;
      const starCells = [];
      function spawnStarCell(staggered) {
        const life = 2.6 + Math.random() * 3.4;
        return {
          r: Math.floor(Math.random() * (ROWS - 1)),
          c: Math.floor(Math.random() * (COLS - 1)),
          age: staggered ? Math.random() * life : 0,
          life,
          peak: 0.14 + Math.random() * 0.24,
          isAccent: Math.random() < 0.58
        };
      }
      for (let i = 0; i < STAR_COUNT; i++) {
        starCells.push(spawnStarCell(true));
      }

      function updateStarCells(dt) {
        for (let i = 0; i < starCells.length; i++) {
          starCells[i].age += dt;
          if (starCells[i].age >= starCells[i].life) {
            starCells[i] = spawnStarCell(false);
          }
        }
      }

      // Deep-background comets & asteroids with glowing tail lights
      const METEOR_COUNT = 2;
      const meteors = [];
      function spawnMeteor(initialActive) {
        const isComet = Math.random() < 0.55;
        const fromLeft = Math.random() < 0.65;
        const startX = fromLeft ? (-0.05 + Math.random() * 0.75) * W : (0.25 + Math.random() * 0.80) * W;
        const startY = -0.08 * H + Math.random() * 0.35 * H;
        const angle = fromLeft ? (0.42 + Math.random() * 0.38) : (Math.PI - 0.42 - Math.random() * 0.38);
        const speed = isComet ? (150 + Math.random() * 90) : (95 + Math.random() * 65);
        const life = isComet ? (1.8 + Math.random() * 1.1) : (1.3 + Math.random() * 0.9);
        const delay = initialActive ? 0 : (1.2 + Math.random() * 3.8);
        return {
          isComet,
          x: startX,
          y: startY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          tailLen: isComet ? (68 + Math.random() * 44) : (26 + Math.random() * 20),
          age: initialActive ? life * (0.28 + Math.random() * 0.42) : -delay,
          life,
          isAccent: Math.random() < 0.5
        };
      }
      for (let i = 0; i < METEOR_COUNT; i++) {
        meteors.push(spawnMeteor(i < 2));
      }

      function updateMeteors(dt) {
        for (let i = 0; i < meteors.length; i++) {
          const m = meteors[i];
          m.age += dt;
          if (m.age > 0) {
            m.x += m.vx * dt;
            m.y += m.vy * dt;
          }
          if (m.age >= m.life) {
            meteors[i] = spawnMeteor(false);
          }
        }
      }

      let simTime = 13.4; // Start mid-sweep as the 13:8 Earth-Venus dance transitions smoothly into the "8"
      let lastTimestamp = null;
      let hoverBoost = 0;
      let isHovered = false;
      let hasFile = false;

      function easeInOutCubic(x) {
        return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      }

      function easeOutCubic(x) {
        return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
      }

      function easeInOutSine(x) {
        return -(Math.cos(Math.PI * Math.max(0, Math.min(1, x))) - 1) / 2;
      }

      function lerp(a, b, t) {
        return a + (b - a) * t;
      }

      // Earth (8) & Venus (13) positions: concentric 13:8 orbits morphing smoothly into the final "8"
      function getEarthPos(angle, fig8Blend) {
        const ox = Math.cos(angle) * R_EARTH_X;
        const oy = Math.sin(angle) * R_EARTH_Y;
        if (!fig8Blend || fig8Blend <= 0) return { x: ox, y: oy };
        const r8Y = R_EARTH_Y * 0.90;
        const r8X = r8Y * 0.72;
        const fx = Math.sin(2 * angle) * r8X;
        const fy = Math.sin(angle) * r8Y;
        return { x: lerp(ox, fx, fig8Blend), y: lerp(oy, fy, fig8Blend) };
      }

      function getVenusPos(angle, fig8Blend) {
        const vAngle = angle * (13 / 8);
        const ox = Math.cos(vAngle) * R_VENUS_X;
        const oy = Math.sin(vAngle) * R_VENUS_Y;
        if (!fig8Blend || fig8Blend <= 0) return { x: ox, y: oy };
        const r8Y = R_EARTH_Y * 0.90;
        const r8X = r8Y * 0.72;
        const t8 = angle + Math.PI; // Exact opposite phase on the shared figure-8
        const fx = Math.sin(2 * t8) * r8X;
        const fy = Math.sin(t8) * r8Y;
        return { x: lerp(ox, fx, fig8Blend), y: lerp(oy, fy, fig8Blend) };
      }

      // Front-facing 3D perspective projection (+z extrudes toward viewer)
      function project(x, y, z) {
        const cameraDist = 2.6;
        const fz = Math.max(0.8, cameraDist - z);
        const fov = H * 1.48;
        const scale = fov / fz;
        return {
          sx: W * 0.5 + x * scale,
          sy: H * 0.5 + y * scale
        };
      }

      function renderFrame(time) {
        ctx.clearRect(0, 0, W, H);

        // 0. Deep-background comets & asteroids with glowing tail lights
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < meteors.length; i++) {
          const m = meteors[i];
          if (m.age <= 0 || m.age >= m.life) continue;
          const phase = m.age / m.life;
          const alpha = Math.pow(Math.sin(phase * Math.PI), 1.2) * (m.isComet ? 0.55 : 0.38);
          if (alpha < 0.01) continue;

          const spd = Math.hypot(m.vx, m.vy) || 1;
          const dx = m.vx / spd;
          const dy = m.vy / spd;
          const tx = m.x - dx * m.tailLen;
          const ty = m.y - dy * m.tailLen;
          const rgb = m.isAccent ? '217, 255, 79' : '220, 232, 245';

          // Glowing tail gradient
          const tailGrad = ctx.createLinearGradient(tx, ty, m.x, m.y);
          tailGrad.addColorStop(0, `rgba(${rgb}, 0)`);
          tailGrad.addColorStop(0.65, `rgba(${rgb}, ${alpha * 0.35})`);
          tailGrad.addColorStop(1, `rgba(255, 255, 255, ${alpha})`);
          ctx.lineCap = 'round';
          ctx.lineWidth = m.isComet ? 1.8 : 1.1;
          ctx.strokeStyle = tailGrad;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();

          // Soft head glow
          const headR = m.isComet ? 8.5 : 4.5;
          const headGrad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, headR);
          headGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.95})`);
          headGrad.addColorStop(0.35, `rgba(${rgb}, ${alpha * 0.45})`);
          headGrad.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = headGrad;
          ctx.beginPath();
          ctx.arc(m.x, m.y, headR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        const targetBoost = (isHovered || hasFile) ? 1 : 0;
        hoverBoost += (targetBoost - hoverBoost) * 0.05;

        // Smooth 16-second cycle with continuous planetary motion (never freezes):
        // 0.00 - 0.10: Opening Sonic DNA waveform expands across the mesh
        // 0.10 - 0.62: Earth & Venus orbit (8:13) weaving the cardioid chord pattern
        // 0.62 - 0.88: Final motion of Earth & Venus smoothly morphs into the figure "8"
        // 0.88 - 0.94: Continuous glide along the formed "8"
        // 0.94 - 1.00: Silky sine dissolve to restart
        const cycleDuration = 16.0;
        const rawPhase = (time % cycleDuration) / cycleDuration;

        let morph = 1;
        let orbitProgress = 1;
        let fig8Blend = 0;
        let cycleAlpha = 1;

        if (rawPhase < 0.10) {
          morph = easeInOutCubic(rawPhase / 0.10);
          orbitProgress = 0.03 * easeInOutSine(rawPhase / 0.10);
          cycleAlpha = easeInOutSine(Math.min(1, rawPhase / 0.035));
        } else if (rawPhase < 0.94) {
          morph = 1;
          orbitProgress = 0.03 + 1.07 * easeInOutSine((rawPhase - 0.10) / 0.84);
          fig8Blend = rawPhase > 0.60 ? easeInOutSine(Math.min(1, (rawPhase - 0.60) / 0.24)) : 0;
          cycleAlpha = 1;
        } else {
          morph = 1;
          orbitProgress = 1.10 + 0.04 * ((rawPhase - 0.94) / 0.06);
          fig8Blend = 1;
          cycleAlpha = 1 - easeInOutSine((rawPhase - 0.94) / 0.06);
        }

        const TOTAL_ORBITS = 5.0; // 5 Earth orbits = 8.125 Venus orbits
        const maxAngle = orbitProgress * Math.PI * 2 * TOTAL_ORBITS;
        const curEarth = getEarthPos(maxAngle - Math.PI * 0.5, fig8Blend);
        const curVenus = getVenusPos(maxAngle - Math.PI * 0.5, fig8Blend);

        // 1. Compute 3D wave mesh distorted by opening waveform + Earth/Venus + central resonant "8"
        const grid = [];
        for (let r = 0; r < ROWS; r++) {
          const row = [];
          const v = (r / (ROWS - 1)) * 2 - 1;
          const y = v * (SPAN_Y * 0.5);
          for (let c = 0; c < COLS; c++) {
            const u = (c / (COLS - 1)) * 2 - 1;
            const x = u * (SPAN_X * 0.5);

            const waveIntro = Math.sin(x * 4.2 - time * 3.2) * Math.exp(-y * y * 5.0) * 0.18 * (1 - morph);

            const dE = Math.hypot(x - curEarth.x, y - curEarth.y);
            const dV = Math.hypot(x - curVenus.x, y - curVenus.y);
            const dC = Math.hypot(x, y);
            const waveE = Math.sin(dE * 5.8 - time * 2.2) * Math.exp(-dE * 1.15) * 0.08 * morph * cycleAlpha;
            const waveV = Math.sin(dV * 8.5 - time * 2.9) * Math.exp(-dV * 1.25) * 0.08 * morph * cycleAlpha;
            const waveCenter8 = Math.sin(dC * 7.2 - time * 2.5) * Math.exp(-dC * 1.45) * 0.065 * morph * orbitProgress * cycleAlpha;
            const ambient = Math.sin(x * 1.6 + time * 0.7) * Math.cos(y * 1.9 - time * 0.6) * 0.022;

            const z = waveIntro + waveE + waveV + waveCenter8 + ambient + (hoverBoost * 0.04);
            const p = project(x, y, z);
            row.push({
              sx: p.sx,
              sy: p.sy,
              energy: Math.min(1, (Math.abs(waveIntro) + Math.abs(waveE) + Math.abs(waveV) + Math.abs(waveCenter8)) * 4.2)
            });
          }
          grid.push(row);
        }

        // Draw subtle 3D wave mesh surface
        ctx.lineWidth = 0.6;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const curr = grid[r][c];
            if (c < COLS - 1) {
              const right = grid[r][c + 1];
              const e = Math.max(curr.energy, right.energy);
              ctx.strokeStyle = e > 0.34
                ? `rgba(217, 255, 79, ${0.05 + e * 0.14})`
                : `rgba(142, 152, 163, ${0.05 + e * 0.08})`;
              ctx.beginPath();
              ctx.moveTo(curr.sx, curr.sy);
              ctx.lineTo(right.sx, right.sy);
              ctx.stroke();
            }
            if (r < ROWS - 1) {
              const down = grid[r + 1][c];
              const e = Math.max(curr.energy, down.energy);
              ctx.strokeStyle = e > 0.34
                ? `rgba(217, 255, 79, ${0.04 + e * 0.12})`
                : `rgba(142, 152, 163, ${0.04 + e * 0.07})`;
              ctx.beginPath();
              ctx.moveTo(curr.sx, curr.sy);
              ctx.lineTo(down.sx, down.sy);
              ctx.stroke();
            }
          }
        }

        // 1b. Soft, atmospheric starlight cells breathing inside the 3D wave mesh
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < starCells.length; i++) {
          const st = starCells[i];
          const p00 = grid[st.r] && grid[st.r][st.c];
          const p10 = grid[st.r] && grid[st.r][st.c + 1];
          const p11 = grid[st.r + 1] && grid[st.r + 1][st.c + 1];
          const p01 = grid[st.r + 1] && grid[st.r + 1][st.c];
          if (!p00 || !p10 || !p11 || !p01) continue;

          const lifePhase = st.age / st.life;
          const intensity = Math.pow(Math.sin(lifePhase * Math.PI), 1.6) * st.peak;
          if (intensity < 0.015) continue;

          const rgb = st.isAccent ? '217, 255, 79' : '242, 244, 245';
          const cx = (p00.sx + p10.sx + p11.sx + p01.sx) * 0.25;
          const cy = (p00.sy + p10.sy + p11.sy + p01.sy) * 0.25;
          const cellW = Math.hypot(p10.sx - p00.sx, p10.sy - p00.sy);

          // Subtle luminous cell tint (no harsh box outline)
          ctx.beginPath();
          ctx.moveTo(p00.sx, p00.sy);
          ctx.lineTo(p10.sx, p10.sy);
          ctx.lineTo(p11.sx, p11.sy);
          ctx.lineTo(p01.sx, p01.sy);
          ctx.closePath();
          ctx.fillStyle = `rgba(${rgb}, ${intensity * 0.16})`;
          ctx.fill();

          // Smooth radial starlight halo
          const glowR = Math.max(8, cellW * 1.65);
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
          grad.addColorStop(0, `rgba(${rgb}, ${Math.min(0.65, intensity * 0.85)})`);
          grad.addColorStop(0.35, `rgba(${rgb}, ${intensity * 0.24})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
          ctx.fill();

          // Delicate pinpoint star core at peak brightness
          if (intensity > 0.22) {
            ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, (intensity - 0.18) * 1.4)})`;
            ctx.beginPath();
            ctx.arc(cx, cy, 0.9 + intensity * 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // 2. Concentric Earth & Venus orbital rings
        if (morph > 0.05) {
          ctx.save();
          ctx.lineWidth = 0.75;
          ctx.strokeStyle = `rgba(242, 244, 245, ${0.16 * morph * cycleAlpha})`;
          ctx.beginPath();
          for (let i = 0; i <= 128; i++) {
            const a = (i / 128) * Math.PI * 2;
            const p = project(Math.cos(a) * R_EARTH_X, Math.sin(a) * R_EARTH_Y, 0.14);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.stroke();

          ctx.strokeStyle = `rgba(217, 255, 79, ${0.18 * morph * cycleAlpha})`;
          ctx.beginPath();
          for (let i = 0; i <= 128; i++) {
            const a = (i / 128) * Math.PI * 2;
            const p = project(Math.cos(a) * R_VENUS_X, Math.sin(a) * R_VENUS_Y, 0.16);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 3. Earth–Venus Straight Chord Lines (optical caustic blending, continuous 60fps interpolation)
        const MAX_CHORDS = 240;
        const exactChord = orbitProgress * MAX_CHORDS;
        const fullChords = Math.floor(exactChord);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k <= fullChords; k++) {
          const frac = k / MAX_CHORDS;
          const ang = frac * Math.PI * 2 * TOTAL_ORBITS - Math.PI * 0.5;
          const pE = getEarthPos(ang);
          const pV = getVenusPos(ang);
          const sE = project(pE.x, pE.y, 0.15 * morph);
          const sV = project(pV.x, pV.y, 0.17 * morph);

          const age = exactChord - k;
          const fadeIn = Math.min(1, Math.max(0.15, age));
          const isFib = FIB_SET.has(k);

          ctx.beginPath();
          ctx.moveTo(sE.sx, sE.sy);
          ctx.lineTo(sV.sx, sV.sy);

          if (age < 10.0) {
            const recency = 1 - age / 10.0;
            ctx.lineWidth = 0.65 + recency * 0.45;
            ctx.strokeStyle = `rgba(217, 255, 79, ${(0.12 + recency * 0.34) * fadeIn * morph * cycleAlpha})`;
          } else if (isFib) {
            ctx.lineWidth = 0.75;
            ctx.strokeStyle = `rgba(217, 255, 79, ${0.18 * morph * cycleAlpha})`;
          } else {
            ctx.lineWidth = 0.55;
            ctx.strokeStyle = `rgba(242, 244, 245, ${0.11 * morph * cycleAlpha})`;
          }
          ctx.stroke();
        }

        // Continuous leading active chord at exact current Earth & Venus positions (fades out as "8" forms)
        const leadAlpha = Math.max(0, 1 - fig8Blend * 1.8);
        if (morph > 0.05 && leadAlpha > 0.01) {
          const sLeadE = project(curEarth.x, curEarth.y, 0.16 * morph);
          const sLeadV = project(curVenus.x, curVenus.y, 0.18 * morph);

          ctx.lineCap = 'round';
          ctx.lineWidth = 3.6;
          ctx.strokeStyle = `rgba(217, 255, 79, ${0.10 * leadAlpha * morph * cycleAlpha})`;
          ctx.beginPath();
          ctx.moveTo(sLeadE.sx, sLeadE.sy);
          ctx.lineTo(sLeadV.sx, sLeadV.sy);
          ctx.stroke();

          ctx.lineWidth = 1.15;
          ctx.strokeStyle = `rgba(217, 255, 79, ${0.68 * leadAlpha * morph * cycleAlpha})`;
          ctx.beginPath();
          ctx.moveTo(sLeadE.sx, sLeadE.sy);
          ctx.lineTo(sLeadV.sx, sLeadV.sy);
          ctx.stroke();
        }
        ctx.restore();

        // 4. Earth & Venus Orbital Bodies & Seamless Continuous "8" Path
        if (morph > 0.05) {
          if (fig8Blend > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            const TRAIL_STEPS = 140;
            const span = Math.PI * 2;
            const headAngle = maxAngle - Math.PI * 0.5;
            const pathAlpha = Math.pow(fig8Blend, 1.15) * cycleAlpha;

            for (let pass = 0; pass < 2; pass++) {
              const rgb = pass === 0 ? '220, 232, 245' : '217, 255, 79';
              const pts = [];
              for (let i = 0; i <= TRAIL_STEPS; i++) {
                const t = i / TRAIL_STEPS;
                const a = headAngle - (1 - t) * span;
                const pos = pass === 0 ? getEarthPos(a, fig8Blend) : getVenusPos(a, fig8Blend);
                pts.push(project(pos.x, pos.y, 0.19 * morph));
              }

              // Build a single continuous quadratic spline (zero vertex seams or beading)
              ctx.beginPath();
              ctx.moveTo(pts[0].sx, pts[0].sy);
              for (let i = 1; i < pts.length - 1; i++) {
                const mx = (pts[i].sx + pts[i + 1].sx) * 0.5;
                const my = (pts[i].sy + pts[i + 1].sy) * 0.5;
                ctx.quadraticCurveTo(pts[i].sx, pts[i].sy, mx, my);
              }
              ctx.lineTo(pts[pts.length - 1].sx, pts[pts.length - 1].sy);

              // Wide atmospheric bloom pass
              ctx.lineWidth = pass === 0 ? 7.0 : 8.0;
              ctx.strokeStyle = `rgba(${rgb}, ${(pass === 0 ? 0.10 : 0.14) * pathAlpha})`;
              ctx.stroke();

              // Mid halo pass
              ctx.lineWidth = pass === 0 ? 3.4 : 4.0;
              ctx.strokeStyle = `rgba(${rgb}, ${(pass === 0 ? 0.24 : 0.32) * pathAlpha})`;
              ctx.stroke();

              // Crisp solid core pass
              ctx.lineWidth = pass === 0 ? 1.85 : 2.15;
              ctx.strokeStyle = `rgba(${rgb}, ${(pass === 0 ? 0.72 : 0.90) * pathAlpha})`;
              ctx.stroke();
            }
            ctx.restore();
          }

          const sEarth = project(curEarth.x, curEarth.y, 0.18);
          const sVenus = project(curVenus.x, curVenus.y, 0.20);
          const pAlpha = morph * cycleAlpha;

          function drawGlowingPlanet(sx, sy, r, rgb) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            // Wide atmospheric outer bloom
            const bloomR = r * 6.8;
            const bloom = ctx.createRadialGradient(sx, sy, 0, sx, sy, bloomR);
            bloom.addColorStop(0, `rgba(${rgb}, ${0.42 * pAlpha})`);
            bloom.addColorStop(0.28, `rgba(${rgb}, ${0.16 * pAlpha})`);
            bloom.addColorStop(0.65, `rgba(${rgb}, ${0.04 * pAlpha})`);
            bloom.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = bloom;
            ctx.beginPath();
            ctx.arc(sx, sy, bloomR, 0, Math.PI * 2);
            ctx.fill();

            // Tight radiant corona
            const coronaR = r * 2.6;
            const corona = ctx.createRadialGradient(sx, sy, 0, sx, sy, coronaR);
            corona.addColorStop(0, `rgba(255, 255, 255, ${0.85 * pAlpha})`);
            corona.addColorStop(0.45, `rgba(${rgb}, ${0.55 * pAlpha})`);
            corona.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = corona;
            ctx.beginPath();
            ctx.arc(sx, sy, coronaR, 0, Math.PI * 2);
            ctx.fill();

            // Delicate orbital ring
            ctx.strokeStyle = `rgba(${rgb}, ${0.38 * pAlpha})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.arc(sx, sy, r * 2.15, 0, Math.PI * 2);
            ctx.stroke();

            // Luminous spherical core
            const core = ctx.createRadialGradient(sx - r * 0.25, sy - r * 0.25, 0, sx, sy, r);
            core.addColorStop(0, `rgba(255, 255, 255, ${0.98 * pAlpha})`);
            core.addColorStop(0.65, `rgba(${rgb}, ${0.95 * pAlpha})`);
            core.addColorStop(1, `rgba(${rgb}, ${0.75 * pAlpha})`);
            ctx.fillStyle = core;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
          }

          // Earth (Crisp Celestial Silver-White) & Venus (Luminous Acid Volt)
          drawGlowingPlanet(sEarth.sx, sEarth.sy, 4.4, '220, 232, 245');
          drawGlowingPlanet(sVenus.sx, sVenus.sy, 4.0, '217, 255, 79');
        }
      }

      let animationFrame = 0;
      let pageVisible = !document.hidden;
      let cardVisible = true;
      const motionPreference = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

      function animate(now) {
        animationFrame = 0;
        if (prefersReducedMotion || !pageVisible || !cardVisible) return;
        if (lastTimestamp === null) lastTimestamp = now;
        const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
        lastTimestamp = now;
        const speed = (isHovered || hasFile) ? 1.35 : 1.0;
        simTime += dt * speed;
        updateStarCells(dt * speed);
        updateMeteors(dt * speed);
        renderFrame(simTime);
        animationFrame = requestAnimationFrame(animate);
      }

      function startAnimation() {
        if (prefersReducedMotion) {
          renderFrame(simTime);
          return;
        }
        if (pageVisible && cardVisible && !animationFrame) {
          lastTimestamp = null;
          animationFrame = requestAnimationFrame(animate);
        }
      }
      function stopAnimation() {
        if (animationFrame) cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        lastTimestamp = null;
      }

      if (window.IntersectionObserver) {
        const visibilityObserver = new IntersectionObserver((entries) => {
          cardVisible = entries.some((entry) => entry.isIntersecting);
          if (cardVisible) startAnimation(); else stopAnimation();
        }, { threshold: 0.01 });
        visibilityObserver.observe(dropzone);
      }
      document.addEventListener('visibilitychange', () => {
        pageVisible = !document.hidden;
        if (pageVisible) startAnimation(); else stopAnimation();
      });
      if (motionPreference && motionPreference.addEventListener) {
        motionPreference.addEventListener('change', (event) => {
          prefersReducedMotion = event.matches;
          stopAnimation();
          startAnimation();
        });
      } else if (motionPreference && motionPreference.addListener) {
        motionPreference.addListener((event) => {
          prefersReducedMotion = event.matches;
          stopAnimation();
          startAnimation();
        });
      }
      window.addEventListener('pagehide', stopAnimation, { once: true });
      window.addEventListener('pageshow', () => {
        pageVisible = !document.hidden;
        startAnimation();
      });

      startAnimation();

      // Intake-only upload interactions; the same renderer also powers the sign-in observatory.
      if (fileInput && dropTitle && dropSub && loadedBadge) {
      // Dropzone Interaction
      dropzone.addEventListener('keydown', (event) => {
        if (event.target === dropzone && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          fileInput.click();
        }
      });
      dropzone.addEventListener('mouseenter', () => { isHovered = true; });
      dropzone.addEventListener('mouseleave', () => { isHovered = false; });

      ['dragenter', 'dragover'].forEach((evt) => {
        dropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          dropzone.classList.add('dragover');
          isHovered = true;
        });
      });

      ['dragleave', 'drop'].forEach((evt) => {
        dropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          dropzone.classList.remove('dragover');
          isHovered = false;
        });
      });

      function handleFile(file) {
        if (!file) return;
        hasFile = true;
        dropzone.classList.add('has-file');
        const mb = (file.size / (1024 * 1024)).toFixed(2);
        dropTitle.textContent = 'Master staged for Sonic DNA';
        dropSub.innerHTML = 'Drop another file or <u>browse to replace</u>';
        loadedBadge.textContent = `${file.name} · ${mb} MB`;
      }

      dropzone.addEventListener('drop', (e) => {
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        handleFile(file);
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        handleFile(file);
      });

      // Keep the visual state in sync when app.js removes the selected master.
      const filePanel = document.getElementById('filePanel');
      if (filePanel && window.MutationObserver) {
        new MutationObserver(() => {
          if (filePanel.classList.contains('hidden')) {
            hasFile = false;
            dropzone.classList.remove('has-file');
            dropTitle.textContent = 'Drop a master here';
            dropSub.innerHTML = 'or <u>browse from your device</u>';
            loadedBadge.textContent = '';
          }
        }).observe(filePanel, { attributes: true, attributeFilter: ['class'] });
      }
      }
    })();
