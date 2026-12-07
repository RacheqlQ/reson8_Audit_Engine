// Reson8 Mastersource intake — animated 3D Venus–Earth wave mesh.
// Self-contained: adds motion to the existing dropzone without touching the
// intake validation/submission logic in app.js.
(function () {
  'use strict';

  var dropzone = document.querySelector('#dropzone');
  if (!dropzone) return;

  var canvas = document.querySelector('#wave-canvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');

  var W = 622;
  var H = 315;

  function sizeCanvas() {
    var rect = dropzone.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  sizeCanvas();

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(sizeCanvas).observe(dropzone);
  } else {
    window.addEventListener('resize', sizeCanvas);
  }

  // 3D front-facing wave mesh grid.
  var COLS = 64;
  var ROWS = 32;
  var SPAN_X = 3.55;
  var SPAN_Y = 1.85;

  var simTime = 0.75;
  var lastTimestamp = null;
  var hoverBoost = 0;
  var isHovered = false;
  var hasFile = false;

  function easeInOutCubic(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  // Upright '8' starting from a single origin (0, 0) at theta = 0.
  function eightPoint(theta) {
    return { x: 0.40 * Math.sin(2 * theta), y: -0.60 * Math.sin(theta) };
  }

  // Gaussian ridge along the traced portion of the '8'.
  function tracedEightRidge(nx, ny, progress) {
    var samples = 56;
    var maxTheta = Math.max(0.015, progress * Math.PI);
    var minDistSq = 999;
    for (var i = 0; i <= samples; i++) {
      var th = (i / samples) * maxTheta;

      var pE = eightPoint(th);
      var dE = (nx - pE.x) * (nx - pE.x) + (ny - pE.y) * (ny - pE.y);
      if (dE < minDistSq) minDistSq = dE;

      var pV = eightPoint(-th);
      var dV = (nx - pV.x) * (nx - pV.x) + (ny - pV.y) * (ny - pV.y);
      if (dV < minDistSq) minDistSq = dV;
    }
    return Math.exp(-minDistSq / 0.0115);
  }

  // Full-bleed perspective projection: map the mesh grid to the complete
  // intake canvas instead of using a fixed world-unit scale that leaves
  // unused side bands on wide screens and clips the top/bottom on short ones.
  // A restrained depth factor keeps the 3D relief without pulling the mesh
  // outside the dropzone bounds.
  function project(x, y, z) {
    var nx = x / (SPAN_X * 0.5);
    var ny = y / (SPAN_Y * 0.5);
    var depth = 1 + Math.max(-0.025, Math.min(0.035, z * 0.08));
    var halfWidth = Math.max(1, W * 0.495);
    var halfHeight = Math.max(1, H * 0.485);
    return {
      sx: W * 0.5 + nx * halfWidth * depth,
      sy: H * 0.5 + ny * halfHeight * depth
    };
  }

  function renderFrame(time) {
    ctx.clearRect(0, 0, W, H);

    var targetBoost = (isHovered || hasFile) ? 1 : 0;
    hoverBoost += (targetBoost - hoverBoost) * 0.06;

    // 9s cycle: 5.4s eased trace -> 2.4s luminous hold -> 1.2s dissolve.
    var cycleDuration = 9.0;
    var rawPhase = (time % cycleDuration) / cycleDuration;
    var progress = 1;
    var cycleAlpha = 1;

    if (rawPhase < 0.60) {
      progress = easeInOutCubic(rawPhase / 0.60);
      cycleAlpha = Math.min(1, rawPhase / 0.06);
    } else if (rawPhase >= 0.86) {
      cycleAlpha = 1 - easeInOutCubic((rawPhase - 0.86) / 0.14);
    }

    var earthPos = eightPoint(progress * Math.PI);
    var venusPos = eightPoint(-progress * Math.PI);

    var grid = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      var v = (r / (ROWS - 1)) * 2 - 1;
      var y = v * (SPAN_Y * 0.5);
      for (var c = 0; c < COLS; c++) {
        var u = (c / (COLS - 1)) * 2 - 1;
        var x = u * (SPAN_X * 0.5);

        var dE = Math.hypot(x - earthPos.x, y - earthPos.y);
        var dV = Math.hypot(x - venusPos.x, y - venusPos.y);

        var waveE = Math.sin(dE * 6.5 - time * 2.4) * Math.exp(-dE * 1.05) * 0.13 * cycleAlpha;
        var waveV = Math.sin(dV * 8.5 - time * 3.1) * Math.exp(-dV * 1.15) * 0.12 * cycleAlpha;
        var ambientWave = Math.sin(x * 2.0 + time * 0.9) * Math.cos(y * 2.2 - time * 0.8) * 0.032;

        var ridge = tracedEightRidge(x, y, progress) * cycleAlpha;
        var z = waveE + waveV + ambientWave + ridge * (0.28 + hoverBoost * 0.15);

        var p = project(x, y, z);
        row.push({
          sx: p.sx,
          sy: p.sy,
          energy: Math.min(1, ridge + (Math.abs(waveE) + Math.abs(waveV)) * 1.05),
          ridge: ridge
        });
      }
      grid.push(row);
    }

    // Perpendicular wave mesh lines.
    ctx.lineWidth = 0.75;
    for (var r2 = 0; r2 < ROWS; r2++) {
      for (var c2 = 0; c2 < COLS; c2++) {
        var curr = grid[r2][c2];

        if (c2 < COLS - 1) {
          var right = grid[r2][c2 + 1];
          if (curr.ridge > 0.34 || right.ridge > 0.34) {
            var eH = Math.max(curr.ridge, right.ridge);
            ctx.strokeStyle = 'rgba(217, 255, 79, ' + ((0.25 + eH * 0.55) * cycleAlpha) + ')';
          } else {
            var nH = Math.max(curr.energy, right.energy);
            ctx.strokeStyle = 'rgba(142, 152, 163, ' + (0.10 + nH * 0.15) + ')';
          }
          ctx.beginPath();
          ctx.moveTo(curr.sx, curr.sy);
          ctx.lineTo(right.sx, right.sy);
          ctx.stroke();
        }

        if (r2 < ROWS - 1) {
          var down = grid[r2 + 1][c2];
          if (curr.ridge > 0.34 || down.ridge > 0.34) {
            var eV = Math.max(curr.ridge, down.ridge);
            ctx.strokeStyle = 'rgba(217, 255, 79, ' + ((0.22 + eV * 0.52) * cycleAlpha) + ')';
          } else {
            var nV = Math.max(curr.energy, down.energy);
            ctx.strokeStyle = 'rgba(142, 152, 163, ' + (0.09 + nV * 0.14) + ')';
          }
          ctx.beginPath();
          ctx.moveTo(curr.sx, curr.sy);
          ctx.lineTo(down.sx, down.sy);
          ctx.stroke();
        }
      }
    }

    // Synodic connector between the two bodies.
    var pEarth = project(earthPos.x, earthPos.y, 0.30 * cycleAlpha);
    var pVenus = project(venusPos.x, venusPos.y, 0.30 * cycleAlpha);
    ctx.save();
    ctx.strokeStyle = 'rgba(242, 244, 245, ' + (0.22 * cycleAlpha) + ')';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(pEarth.sx, pEarth.sy);
    ctx.lineTo(pVenus.sx, pVenus.sy);
    ctx.stroke();
    ctx.restore();

    // Dual-pass '8' trace.
    var traceSteps = 160;
    var maxTh = progress * Math.PI;
    var zTrace = 0.32 * cycleAlpha;

    function strokeEightLobe(sign) {
      ctx.beginPath();
      for (var i = 0; i <= traceSteps; i++) {
        var th = sign * (i / traceSteps) * maxTh;
        var pt = eightPoint(th);
        var proj = project(pt.x, pt.y, zTrace);
        if (i === 0) ctx.moveTo(proj.sx, proj.sy);
        else ctx.lineTo(proj.sx, proj.sy);
      }
      ctx.stroke();
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(217, 255, 79, ' + (0.20 * cycleAlpha) + ')';
    ctx.lineWidth = 6.5;
    strokeEightLobe(1);
    strokeEightLobe(-1);

    ctx.strokeStyle = 'rgba(217, 255, 79, ' + (0.95 * cycleAlpha) + ')';
    ctx.lineWidth = 2.0;
    strokeEightLobe(1);
    strokeEightLobe(-1);
    ctx.restore();

    // Earth & Venus bodies.
    ctx.fillStyle = 'rgba(242, 244, 245, ' + (0.95 * cycleAlpha) + ')';
    ctx.beginPath();
    ctx.arc(pEarth.sx, pEarth.sy, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(217, 255, 79, ' + cycleAlpha + ')';
    ctx.beginPath();
    ctx.arc(pVenus.sx, pVenus.sy, 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 255, 79, ' + (0.42 * cycleAlpha) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pVenus.sx, pVenus.sy, 8.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Always animate — the reference motion is part of the design.
  function animate(now) {
    if (lastTimestamp === null) lastTimestamp = now;
    var dt = Math.min(0.05, (now - lastTimestamp) / 1000);
    lastTimestamp = now;
    var speed = (isHovered || hasFile) ? 1.35 : 1.0;
    simTime += dt * speed;
    renderFrame(simTime);
    requestAnimationFrame(animate);
  }
  renderFrame(simTime);
  requestAnimationFrame(animate);

  // Motion state hooks. app.js keeps full ownership of file validation and
  // submission; these only reflect hover/drag/file presence for the mesh.
  dropzone.addEventListener('mouseenter', function () { isHovered = true; });
  dropzone.addEventListener('mouseleave', function () { isHovered = false; });
  dropzone.addEventListener('dragenter', function () { isHovered = true; });
  dropzone.addEventListener('dragover', function () { isHovered = true; });
  dropzone.addEventListener('dragleave', function () { isHovered = false; });
  dropzone.addEventListener('drop', function () { isHovered = false; });

  var input = document.querySelector('#audioFile');
  var filePanel = document.querySelector('#filePanel');
  var badge = document.querySelector('#loaded-badge');
  var dropTitle = document.querySelector('#dropzone .drop-copy strong');
  var dropSub = document.querySelector('#dropzone .drop-copy span');
  var defaultTitle = dropTitle ? dropTitle.textContent : '';
  var defaultSub = dropSub ? dropSub.innerHTML : '';

  function syncFromFile(file) {
    hasFile = Boolean(file);
    if (dropzone.classList.contains('has-file') || !hasFile) {
      dropzone.classList.toggle('has-file', hasFile);
    }
    if (!badge || !dropTitle || !dropSub) return;
    if (file) {
      var mb = (file.size / (1024 * 1024)).toFixed(2);
      dropTitle.textContent = 'Master staged for Sonic DNA';
      dropSub.innerHTML = 'Drop another file or <u>browse to replace</u>';
      badge.textContent = file.name + ' \u00b7 ' + mb + ' MB';
    } else {
      dropTitle.textContent = defaultTitle;
      dropSub.innerHTML = defaultSub;
      badge.textContent = '';
    }
  }

  if (input) {
    input.addEventListener('change', function () {
      syncFromFile(input.files && input.files[0]);
    });
  }
  dropzone.addEventListener('drop', function (e) {
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) syncFromFile(file);
  });

  // Remove button clears via app.js; observe the panel visibility to reset.
  if (filePanel && typeof MutationObserver !== 'undefined') {
    new MutationObserver(function () {
      if (filePanel.classList.contains('hidden')) {
        dropzone.classList.remove('has-file');
        syncFromFile(null);
        hasFile = false;
      }
    }).observe(filePanel, { attributes: true, attributeFilter: ['class'] });
  }
})();
