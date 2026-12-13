/* Reson8 Brain visual scene: cosmic field + 3D intelligence core.
   Extracted verbatim from the owner-supplied connected-audit-records design. */
(function () {
      // =========================================================================
      // 1. Dynamic Celestial Scene (3D wave horizon, newborn/dying stars, asteroids)
      // =========================================================================
      (function initCosmicCanvas() {
        const stage = document.getElementById('audit-library-stage');
        const canvas = document.getElementById('cosmicCanvas');
        if (!canvas || !stage) return;
        const ctx = canvas.getContext('2d');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        let W = stage.clientWidth || 1112;
        let H = stage.clientHeight || 1208;

        function resize() {
          W = stage.clientWidth || 1112;
          H = stage.clientHeight || 1208;
          canvas.width = W * dpr;
          canvas.height = H * dpr;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        resize();
        if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);

        // Deep field twinkling stars
        const fieldStars = Array.from({ length: 120 }, () => ({
          x: Math.random(),
          y: Math.random(),
          r: 0.45 + Math.random() * 1.25,
          phase: Math.random() * Math.PI * 2,
          speed: 0.7 + Math.random() * 1.9,
          tint: Math.random() < 0.30 ? '94,216,192' : Math.random() < 0.22 ? '217,255,79' : Math.random() < 0.16 ? '230,199,122' : '225,235,248'
        }));

        // Radiant newborn stars (4-point + diagonal diffraction spikes + rich bloom)
        const newbornPalette = ['217,255,79', '94,216,192', '224,244,255', '128,186,255'];
        function spawnNewborn(staggered) {
          const life = 3.2 + Math.random() * 3.8;
          return {
            x: 0.05 + Math.random() * 0.90,
            y: 0.04 + Math.random() * 0.56,
            age: staggered ? Math.random() * life : 0,
            life,
            size: 11 + Math.random() * 15,
            rgb: newbornPalette[Math.floor(Math.random() * newbornPalette.length)]
          };
        }
        const newbornStars = Array.from({ length: 14 }, () => spawnNewborn(true));

        // Dying stars (warm amber/crimson expanding planetary nebula shells)
        const dyingPalette = ['230,199,122', '255,107,139', '240,145,105'];
        function spawnDying(staggered) {
          const life = 3.6 + Math.random() * 4.2;
          return {
            x: 0.07 + Math.random() * 0.86,
            y: 0.05 + Math.random() * 0.54,
            age: staggered ? Math.random() * life : 0,
            life,
            maxR: 16 + Math.random() * 22,
            rgb: dyingPalette[Math.floor(Math.random() * dyingPalette.length)]
          };
        }
        const dyingStars = Array.from({ length: 10 }, () => spawnDying(true));

        // Falling asteroids & comets with multi-layered glowing trails & micro-sparks
        function spawnAsteroid(initial) {
          const fromLeft = Math.random() < 0.62;
          const isComet = Math.random() < 0.55;
          const startX = fromLeft ? (-0.05 + Math.random() * 0.65) * W : (0.35 + Math.random() * 0.72) * W;
          const startY = -0.04 * H + Math.random() * 0.28 * H;
          const angle = fromLeft ? (0.42 + Math.random() * 0.34) : (Math.PI - 0.42 - Math.random() * 0.34);
          const speed = isComet ? (165 + Math.random() * 95) : (115 + Math.random() * 70);
          const life = isComet ? (2.1 + Math.random() * 1.1) : (1.5 + Math.random() * 0.9);
          const delay = initial ? 0 : (0.6 + Math.random() * 2.2);
          const palette = ['217,255,79', '94,216,192', '230,199,122', '200,228,255'];
          return {
            isComet,
            x: startX,
            y: startY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            tailLen: isComet ? (96 + Math.random() * 58) : (46 + Math.random() * 30),
            age: initial ? life * (0.25 + Math.random() * 0.45) : -delay,
            life,
            rgb: palette[Math.floor(Math.random() * palette.length)]
          };
        }
        const asteroids = Array.from({ length: 5 }, (_, i) => spawnAsteroid(i < 3));

        let lastT = null;
        let simT = 4.2;

        function frame(ts) {
          if (lastT === null) lastT = ts;
          const dt = Math.min(0.05, (ts - lastT) / 1000);
          lastT = ts;
          simT += dt;

          ctx.clearRect(0, 0, W, H);

          // 0. Deep cosmic nebula washes
          const neb1 = ctx.createRadialGradient(W * 0.22, H * 0.18, 10, W * 0.22, H * 0.18, W * 0.38);
          neb1.addColorStop(0, 'rgba(94, 216, 192, 0.055)');
          neb1.addColorStop(0.5, 'rgba(77, 136, 255, 0.03)');
          neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = neb1;
          ctx.fillRect(0, 0, W, H);

          const neb2 = ctx.createRadialGradient(W * 0.78, H * 0.24, 10, W * 0.78, H * 0.24, W * 0.36);
          neb2.addColorStop(0, 'rgba(230, 199, 122, 0.045)');
          neb2.addColorStop(0.55, 'rgba(255, 107, 139, 0.025)');
          neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = neb2;
          ctx.fillRect(0, 0, W, H);

          // A. Dual-harmonic 3D celestial wave mesh (echoing Mastersource Venus-Earth wave)
          ctx.save();
          const cols = 44;
          const rows = 15;
          const baseH = Math.min(H, 630);
          for (let r = 0; r < rows; r++) {
            const v = r / (rows - 1);
            ctx.beginPath();
            for (let c = 0; c < cols; c++) {
              const u = c / (cols - 1);
              const px = (u - 0.5) * W * (0.9 + v * 0.35) + W * 0.5;
              const wave = Math.sin(u * 6.5 + simT * 0.75 + v * 2.2) * 14 * (1 - v * 0.4)
                         + Math.cos(u * 3.8 - simT * 0.45) * 9;
              const py = baseH * 0.23 + v * (baseH * 0.68) + wave;
              if (c === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = r % 4 === 0
              ? `rgba(230, 199, 122, ${(0.03 + v * 0.038).toFixed(3)})`
              : `rgba(94, 216, 192, ${(0.03 + v * 0.045).toFixed(3)})`;
            ctx.lineWidth = r % 4 === 0 ? 1.0 : 0.8;
            ctx.stroke();
          }
          ctx.restore();

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';

          // B. Deep field twinkling stars
          for (let i = 0; i < fieldStars.length; i++) {
            const s = fieldStars[i];
            const tw = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(simT * s.speed + s.phase));
            ctx.fillStyle = `rgba(${s.tint}, ${(tw * 0.7).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
            ctx.fill();
          }

          // C. Dying stars (expanding ember shell + fading core)
          for (let i = 0; i < dyingStars.length; i++) {
            const d = dyingStars[i];
            d.age += dt;
            if (d.age >= d.life) {
              dyingStars[i] = spawnDying(false);
              continue;
            }
            const p = d.age / d.life;
            const env = Math.sin(p * Math.PI);
            const sx = d.x * W;
            const sy = d.y * H;
            const ringR = 4 + p * d.maxR;

            const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, ringR * 1.45);
            halo.addColorStop(0, `rgba(${d.rgb}, ${(env * 0.5).toFixed(3)})`);
            halo.addColorStop(0.55, `rgba(${d.rgb}, ${(env * 0.16).toFixed(3)})`);
            halo.addColorStop(1, `rgba(${d.rgb}, 0)`);
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(sx, sy, ringR * 1.45, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = `rgba(${d.rgb}, ${((1 - p) * env * 0.56).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = `rgba(255, 244, 225, ${((1 - p * 0.55) * env * 0.9).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(0.8, 2.5 * (1 - p * 0.7)), 0, Math.PI * 2);
            ctx.fill();
          }

          // D. Radiant newborn stars (4-point + diagonal micro-flares + bloom)
          for (let i = 0; i < newbornStars.length; i++) {
            const n = newbornStars[i];
            n.age += dt;
            if (n.age >= n.life) {
              newbornStars[i] = spawnNewborn(false);
              continue;
            }
            const p = n.age / n.life;
            const flare = Math.pow(Math.sin(p * Math.PI), 0.75);
            const sx = n.x * W;
            const sy = n.y * H;
            const len = n.size * (0.55 + 0.65 * flare);

            const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, len * 1.35);
            glow.addColorStop(0, `rgba(255, 255, 255, ${(flare * 0.94).toFixed(3)})`);
            glow.addColorStop(0.26, `rgba(${n.rgb}, ${(flare * 0.6).toFixed(3)})`);
            glow.addColorStop(1, `rgba(${n.rgb}, 0)`);
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(sx, sy, len * 1.35, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = `rgba(${n.rgb}, ${(flare * 0.88).toFixed(3)})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(sx - len, sy);
            ctx.lineTo(sx + len, sy);
            ctx.moveTo(sx, sy - len);
            ctx.lineTo(sx, sy + len);
            ctx.stroke();

            // Subtle diagonal 45-deg micro-flare
            const dLen = len * 0.42;
            ctx.strokeStyle = `rgba(255, 255, 255, ${(flare * 0.45).toFixed(3)})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(sx - dLen, sy - dLen);
            ctx.lineTo(sx + dLen, sy + dLen);
            ctx.moveTo(sx - dLen, sy + dLen);
            ctx.lineTo(sx + dLen, sy - dLen);
            ctx.stroke();

            ctx.fillStyle = `rgba(255, 255, 255, ${(flare * 0.98).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }

          // E. Falling asteroids & comets with glowing plasma trails & sparks
          for (let i = 0; i < asteroids.length; i++) {
            const a = asteroids[i];
            a.age += dt;
            if (a.age > 0) {
              a.x += a.vx * dt;
              a.y += a.vy * dt;
            }
            if (a.age >= a.life) {
              asteroids[i] = spawnAsteroid(false);
              continue;
            }
            if (a.age <= 0) continue;

            const p = a.age / a.life;
            const alpha = Math.pow(Math.sin(p * Math.PI), 1.05) * (a.isComet ? 0.85 : 0.62);
            if (alpha < 0.01) continue;

            const spd = Math.hypot(a.vx, a.vy) || 1;
            const dx = a.vx / spd;
            const dy = a.vy / spd;
            const tx = a.x - dx * a.tailLen;
            const ty = a.y - dy * a.tailLen;

            // Outer ion wake
            const wakeGrad = ctx.createLinearGradient(a.x, a.y, tx, ty);
            wakeGrad.addColorStop(0, `rgba(${a.rgb}, ${(alpha * 0.55).toFixed(3)})`);
            wakeGrad.addColorStop(1, `rgba(${a.rgb}, 0)`);
            ctx.strokeStyle = wakeGrad;
            ctx.lineWidth = a.isComet ? 5.5 : 3.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();

            // White-hot inner core trail
            const tailGrad = ctx.createLinearGradient(a.x, a.y, tx, ty);
            tailGrad.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.98).toFixed(3)})`);
            tailGrad.addColorStop(0.28, `rgba(${a.rgb}, ${(alpha * 0.8).toFixed(3)})`);
            tailGrad.addColorStop(1, `rgba(${a.rgb}, 0)`);
            ctx.strokeStyle = tailGrad;
            ctx.lineWidth = a.isComet ? 2.2 : 1.4;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();

            const headGlow = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.isComet ? 11 : 7);
            headGlow.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
            headGlow.addColorStop(0.38, `rgba(${a.rgb}, ${(alpha * 0.72).toFixed(3)})`);
            headGlow.addColorStop(1, `rgba(${a.rgb}, 0)`);
            ctx.fillStyle = headGlow;
            ctx.beginPath();
            ctx.arc(a.x, a.y, a.isComet ? 11 : 7, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
          requestAnimationFrame(frame);
        }

        requestAnimationFrame(frame);
      })();

      // =========================================================================
      // 2. Ultra-Detailed 3D Intelligence Core (42-Vertex Geodesic + 4 Gimbals)
      // =========================================================================
      (function initIntelligenceCore() {
        const canvas = document.getElementById('coreCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const W = 520;
        const H = 520;
        const cx = W / 2;
        const cy = H / 2;

        // Build subdivided frequency-2 icosahedron (42 vertices, 80 triangular facets)
        const t = (1 + Math.sqrt(5)) / 2;
        const baseVerts = [
          [-1,  t,  0], [ 1,  t,  0], [-1, -t,  0], [ 1, -t,  0],
          [ 0, -1,  t], [ 0,  1,  t], [ 0, -1, -t], [ 0,  1, -t],
          [ t,  0, -1], [ t,  0,  1], [-t,  0, -1], [-t,  0,  1]
        ].map(([x, y, z]) => {
          const l = Math.hypot(x, y, z);
          return [x / l, y / l, z / l];
        });

        const baseFaces = [
          [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
          [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
          [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
          [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]
        ];

        const verts = baseVerts.slice();
        const midCache = {};
        function getMid(i1, i2) {
          const key = i1 < i2 ? `${i1}_${i2}` : `${i2}_${i1}`;
          if (midCache[key] !== undefined) return midCache[key];
          const a = verts[i1], b = verts[i2];
          const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5, mz = (a[2] + b[2]) * 0.5;
          const l = Math.hypot(mx, my, mz);
          const idx = verts.length;
          verts.push([mx / l, my / l, mz / l]);
          midCache[key] = idx;
          return idx;
        }

        const faces = [];
        const edgeSet = new Set();
        const edges = [];
        function addEdge(a, b) {
          const k = a < b ? `${a}_${b}` : `${b}_${a}`;
          if (!edgeSet.has(k)) {
            edgeSet.add(k);
            edges.push([a, b]);
          }
        }

        baseFaces.forEach(([a, b, c]) => {
          const ab = getMid(a, b);
          const bc = getMid(b, c);
          const ca = getMid(c, a);
          const sub = [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
          sub.forEach(([f0, f1, f2]) => {
            faces.push([f0, f1, f2]);
            addEdge(f0, f1);
            addEdge(f1, f2);
            addEdge(f2, f0);
          });
        });

        // Inner crystalline diamond octahedron
        const innerVerts = [
          [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]
        ];
        const innerEdges = [];
        for (let i = 0; i < innerVerts.length; i++) {
          for (let j = i + 1; j < innerVerts.length; j++) {
            const d = Math.hypot(
              innerVerts[i][0] - innerVerts[j][0],
              innerVerts[i][1] - innerVerts[j][1],
              innerVerts[i][2] - innerVerts[j][2]
            );
            if (d < 1.5) innerEdges.push([i, j]);
          }
        }

        function rot3D(v, ax, ay, az) {
          let [x, y, z] = v;
          let y1 = y * Math.cos(ax) - z * Math.sin(ax);
          let z1 = y * Math.sin(ax) + z * Math.cos(ax);
          y = y1; z = z1;
          let x2 = x * Math.cos(ay) + z * Math.sin(ay);
          let z2 = -x * Math.sin(ay) + z * Math.cos(ay);
          x = x2; z = z2;
          let x3 = x * Math.cos(az) - y * Math.sin(az);
          let y3 = x * Math.sin(az) + y * Math.cos(az);
          return [x3, y3, z];
        }

        function proj(v, radius) {
          const persp = 4.4 / (4.4 - v[2]);
          return {
            sx: cx + v[0] * radius * persp,
            sy: cy + v[1] * radius * persp,
            z: v[2]
          };
        }

        function drawAstrolabeRing(radius, tiltX, tiltY, spin, colorRgb, segments, tickEvery) {
          ctx.save();
          // Outer bezel
          ctx.beginPath();
          for (let i = 0; i <= segments; i++) {
            const a = (i / segments) * Math.PI * 2;
            const p = proj(rot3D([Math.cos(a), Math.sin(a), 0], tiltX, tiltY, spin), radius);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.strokeStyle = `rgba(${colorRgb}, 0.45)`;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Inner fine bezel
          ctx.beginPath();
          for (let i = 0; i <= segments; i++) {
            const a = (i / segments) * Math.PI * 2;
            const p = proj(rot3D([Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0], tiltX, tiltY, spin), radius);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.strokeStyle = `rgba(${colorRgb}, 0.18)`;
          ctx.lineWidth = 0.8;
          ctx.stroke();

          if (tickEvery > 0) {
            for (let i = 0; i < segments; i += tickEvery) {
              const a = (i / segments) * Math.PI * 2;
              const p1 = proj(rot3D([Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0], tiltX, tiltY, spin), radius);
              const p2 = proj(rot3D([Math.cos(a) * 1.03, Math.sin(a) * 1.03, 0], tiltX, tiltY, spin), radius);
              ctx.strokeStyle = `rgba(${colorRgb}, ${(0.32 + (p1.z + 1) * 0.28).toFixed(2)})`;
              ctx.lineWidth = 1.15;
              ctx.beginPath();
              ctx.moveTo(p1.sx, p1.sy);
              ctx.lineTo(p2.sx, p2.sy);
              ctx.stroke();
            }
          }

          // Orbiting jewel satellite
          const sat = proj(rot3D([Math.cos(spin * 2.1), Math.sin(spin * 2.1), 0], tiltX, tiltY, spin), radius);
          const satGlow = ctx.createRadialGradient(sat.sx, sat.sy, 0, sat.sx, sat.sy, 10);
          satGlow.addColorStop(0, '#ffffff');
          satGlow.addColorStop(0.32, `rgba(${colorRgb}, 0.95)`);
          satGlow.addColorStop(1, `rgba(${colorRgb}, 0)`);
          ctx.fillStyle = satGlow;
          ctx.beginPath();
          ctx.arc(sat.sx, sat.sy, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Atomic electron orbits around the Reson8 nucleus.
        function drawAtomicOrbit(radius, tiltX, tiltY, spin, phase, colorRgb, time, speed) {
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i <= 112; i++) {
            const angle = (i / 112) * Math.PI * 2;
            const point = proj(rot3D([Math.cos(angle), Math.sin(angle), 0], tiltX, tiltY, spin), radius);
            if (i === 0) ctx.moveTo(point.sx, point.sy);
            else ctx.lineTo(point.sx, point.sy);
          }
          ctx.strokeStyle = `rgba(${colorRgb}, 0.48)`;
          ctx.lineWidth = 1.15;
          ctx.stroke();

          const electronAngle = phase + time * speed;
          const electron = proj(rot3D([Math.cos(electronAngle), Math.sin(electronAngle), 0], tiltX, tiltY, spin), radius);
          const glow = ctx.createRadialGradient(electron.sx, electron.sy, 0, electron.sx, electron.sy, 13);
          glow.addColorStop(0, '#ffffff');
          glow.addColorStop(0.24, `rgba(${colorRgb}, 0.98)`);
          glow.addColorStop(1, `rgba(${colorRgb}, 0)`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(electron.sx, electron.sy, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(electron.sx, electron.sy, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        let startTs = null;
        function renderCore(ts) {
          if (startTs === null) startTs = ts;
          const time = 2.4 + (ts - startTs) / 1000;

          ctx.clearRect(0, 0, W, H);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';

          // 1. Deep volumetric plasma singularity
          const pulse = 1 + 0.08 * Math.sin(time * 2.3);
          const sing = ctx.createRadialGradient(cx, cy, 2, cx, cy, 105 * pulse);
          sing.addColorStop(0, 'rgba(255, 255, 255, 1)');
          sing.addColorStop(0.16, 'rgba(138, 243, 223, 0.9)');
          sing.addColorStop(0.38, 'rgba(217, 255, 79, 0.36)');
          sing.addColorStop(0.66, 'rgba(101, 168, 255, 0.14)');
          sing.addColorStop(1, 'rgba(94, 216, 192, 0)');
          ctx.fillStyle = sing;
          ctx.beginPath();
          ctx.arc(cx, cy, 105 * pulse, 0, Math.PI * 2);
          ctx.fill();

          // 2. Four precision 3D Astrolabe Gimbal Rings
          drawAstrolabeRing(182, 1.08, 0.35, time * 0.32, '94,216,192', 72, 6);
          drawAstrolabeRing(160, -0.82, 0.55, -time * 0.44, '217,255,79', 64, 8);
          drawAstrolabeRing(202, 0.42, -0.78, time * 0.22, '230,199,122', 80, 10);
          drawAstrolabeRing(140, 0.25, 0.95, -time * 0.52, '101,168,255', 60, 12);

          // Three orbital planes and orbiting electrons frame the central atom.
          drawAtomicOrbit(92, 1.02, 0.18, time * 0.16, 0.2, '94,216,192', time, 1.12);
          drawAtomicOrbit(100, -0.72, 0.48, -time * 0.21, 2.1, '217,255,79', time, -0.94);
          drawAtomicOrbit(108, 0.34, -0.92, time * 0.13, 4.25, '230,199,122', time, 0.78);

          // 3. Equatorial Sonic DNA Harmonic Waveform Ring
          ctx.beginPath();
          for (let i = 0; i <= 96; i++) {
            const a = (i / 96) * Math.PI * 2;
            const amp = Math.sin(a * 8 + time * 3.2) * 0.06 + Math.cos(a * 5 - time * 2.1) * 0.04;
            const pt = rot3D([Math.cos(a) * (1 + amp), Math.sin(a) * (1 + amp), amp * 0.8], 1.24, 0.18, time * 0.28);
            const p = proj(pt, 128);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.strokeStyle = 'rgba(217, 255, 79, 0.48)';
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // 4. Inner 3D Champagne-Gold Octahedral Diamond Core
          const innerProj = innerVerts.map((v) => proj(rot3D(v, -time * 0.65, time * 0.85, 0.3), 56));
          innerEdges.forEach(([i, j]) => {
            const a = innerProj[i];
            const b = innerProj[j];
            const depth = ((a.z + b.z) * 0.5 + 1) * 0.5;
            ctx.strokeStyle = `rgba(230, 199, 122, ${(0.3 + depth * 0.68).toFixed(2)})`;
            ctx.lineWidth = 1.65;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          });

          // 5. Outer 42-Vertex Geodesic Sphere (translucent facets + luminous edges)
          const outerProj = verts.map((v) => proj(rot3D(v, time * 0.34, time * 0.48, time * 0.12), 110));

          // Subtle front-facing translucent glass facets
          faces.forEach(([i0, i1, i2]) => {
            const p0 = outerProj[i0], p1 = outerProj[i1], p2 = outerProj[i2];
            const avgZ = (p0.z + p1.z + p2.z) / 3;
            if (avgZ > 0.08) {
              ctx.fillStyle = `rgba(94, 216, 192, ${(avgZ * 0.075).toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(p0.sx, p0.sy);
              ctx.lineTo(p1.sx, p1.sy);
              ctx.lineTo(p2.sx, p2.sy);
              ctx.closePath();
              ctx.fill();
            }
          });

          // Synaptic geodesic edges
          edges.forEach(([i, j]) => {
            const a = outerProj[i];
            const b = outerProj[j];
            const depth = ((a.z + b.z) * 0.5 + 1) * 0.5;
            ctx.strokeStyle = `rgba(94, 216, 192, ${(0.12 + depth * 0.52).toFixed(2)})`;
            ctx.lineWidth = 0.85 + depth * 0.9;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          });

          // Depth-sorted luminous neural vertices
          outerProj
            .slice()
            .sort((a, b) => a.z - b.z)
            .forEach((p) => {
              const depth = (p.z + 1) * 0.5;
              if (depth < 0.2) return;
              const nr = 1.6 + depth * 2.4;
              const ng = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, nr * 2.2);
              ng.addColorStop(0, `rgba(255, 255, 255, ${(0.4 + depth * 0.6).toFixed(2)})`);
              ng.addColorStop(0.45, `rgba(126, 240, 218, ${(0.3 + depth * 0.5).toFixed(2)})`);
              ng.addColorStop(1, 'rgba(94, 216, 192, 0)');
              ctx.fillStyle = ng;
              ctx.beginPath();
              ctx.arc(p.sx, p.sy, nr * 2.2, 0, Math.PI * 2);
              ctx.fill();
            });

          // Atomic nucleus: a luminous central cluster with distinct proton/neutron facets.
          const nucleusPulse = 1 + 0.1 * Math.sin(time * 3.1);
          const nucleusGlow = ctx.createRadialGradient(cx - 4, cy - 5, 1, cx, cy, 25 * nucleusPulse);
          nucleusGlow.addColorStop(0, 'rgba(255,255,255,1)');
          nucleusGlow.addColorStop(0.28, 'rgba(217,255,79,0.98)');
          nucleusGlow.addColorStop(0.62, 'rgba(94,216,192,0.82)');
          nucleusGlow.addColorStop(1, 'rgba(94,216,192,0)');
          ctx.fillStyle = nucleusGlow;
          ctx.beginPath();
          ctx.arc(cx, cy, 25 * nucleusPulse, 0, Math.PI * 2);
          ctx.fill();

          const nucleusParticles = [
            [-7, -3, '#fff4bf'], [5, -7, '#8df0dc'], [8, 4, '#f4d17f'],
            [-3, 8, '#b9fff0'], [-9, 6, '#e9f7ff'], [2, 1, '#ffffff'],
          ];
          nucleusParticles.forEach(([dx, dy, color]) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(cx + dx * nucleusPulse, cy + dy * nucleusPulse, 3.4, 0, Math.PI * 2);
            ctx.fill();
          });

          ctx.restore();
          requestAnimationFrame(renderCore);
        }

        requestAnimationFrame(renderCore);
      })();
})();
