(function () {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const WORLD_HEIGHT = 500;
  const PLATFORM_HEIGHT = 18;
  const NUM_PLATFORMS = 4;
  const PLATFORM_Y_SPACING = 95;
  const FIRST_PLATFORM_Y = 80;

  const GRAVITY = 0.55;
  const RUN_SPEED = 5;
  const SMALL_JUMP_VY = -7;
  const BIG_JUMP_VY = -16;
  const BIG_JUMP_UPGRADE_WINDOW_MS = 220;
  const BIG_JUMP_PASS_THROUGH_MS = 420;
  const BONK_DOWN_VY = 1.5;

  const MIN_SEGMENT_WIDTH = 90;
  const MAX_SEGMENT_WIDTH = 220;
  const MIN_GAP_WIDTH = 52;
  const MAX_GAP_WIDTH = 88;
  const NUM_GAPS_MIN = 8;
  const NUM_GAPS_MAX = 14;

  const PLAYER_WIDTH = 28;
  const PLAYER_HEIGHT = 24;
  const BOTTOM_PLATFORM_INDEX = NUM_PLATFORMS - 1;
  const EXTEND_AHEAD = 1200;
  const TRIM_BEHIND = 400;
  const INITIAL_EXTEND = 800;

  let platforms = [];
  let player;
  let cameraX = 0;
  let keys = {};
  let bigJumpUntil = 0;
  let dead = false;
  let deathTimer = 0;
  let gameState = 'start';
  let lives = 3;
  let score = 0;
  let jumpKeyHandled = false;
  let leftGroundAt = 0;
  let bigJumpUsedThisAir = false;
  let lastLandedPlatformIndex = -1;
  let lastLandedSegmentX = -1;
  function extendPlatformSegments(platformIndex, upToX) {
    const plat = platforms[platformIndex];
    const segs = plat.segments;
    let x;
    if (segs.length === 0) {
      const segW = MIN_SEGMENT_WIDTH + Math.random() * (MAX_SEGMENT_WIDTH - MIN_SEGMENT_WIDTH);
      segs.push({ x: 0, width: segW });
      x = segW;
    } else {
      x = segs[segs.length - 1].x + segs[segs.length - 1].width;
    }
    while (x < upToX) {
      const gapW = MIN_GAP_WIDTH + Math.random() * (MAX_GAP_WIDTH - MIN_GAP_WIDTH);
      x += gapW;
      const segW = MIN_SEGMENT_WIDTH + Math.random() * (MAX_SEGMENT_WIDTH - MIN_SEGMENT_WIDTH);
      segs.push({ x, width: segW });
      x += segW;
    }
  }

  function ensurePlatformsExtendedTo(x) {
    for (let i = 0; i < NUM_PLATFORMS; i++) {
      const plat = platforms[i];
      const last = plat.segments[plat.segments.length - 1];
      const endX = last ? last.x + last.width : 0;
      if (endX < x) extendPlatformSegments(i, x);
    }
  }

  function trimPlatformsBefore(x) {
    for (let i = 0; i < NUM_PLATFORMS; i++) {
      const segs = platforms[i].segments;
      while (segs.length > 1 && segs[0].x + segs[0].width < x) segs.shift();
    }
  }

  function initPlatforms() {
    platforms = [];
    for (let i = 0; i < NUM_PLATFORMS; i++) {
      platforms.push({
        y: FIRST_PLATFORM_Y + i * PLATFORM_Y_SPACING,
        segments: []
      });
    }
    ensurePlatformsExtendedTo(INITIAL_EXTEND);
  }

  function getSegmentAt(platformIndex, x) {
    const platform = platforms[platformIndex];
    if (!platform) return null;
    const px = x + PLAYER_WIDTH / 2;
    for (const seg of platform.segments) {
      if (px >= seg.x && px < seg.x + seg.width) return seg;
    }
    return null;
  }

  function isInGap(platformIndex, x) {
    return getSegmentAt(platformIndex, x) === null;
  }

  function getPlatformAt(x, y) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (y + PLAYER_HEIGHT >= p.y && y + PLAYER_HEIGHT <= p.y + PLATFORM_HEIGHT + 2) {
        const seg = getSegmentAt(i, x);
        if (seg) return { platformIndex: i, segment: seg, platform: p };
      }
    }
    return null;
  }

  function initPlayer() {
    const bottomPlat = platforms[BOTTOM_PLATFORM_INDEX];
    const firstSeg = bottomPlat.segments[0];
    player = {
      x: firstSeg.x + 40,
      y: bottomPlat.y - PLAYER_HEIGHT,
      vx: 0,
      vy: 0,
      w: PLAYER_WIDTH,
      h: PLAYER_HEIGHT,
      onGround: true,
      platformIndex: BOTTOM_PLATFORM_INDEX
    };
    dead = false;
    deathTimer = 0;
    bigJumpUntil = 0;
    lastLandedPlatformIndex = BOTTOM_PLATFORM_INDEX;
    lastLandedSegmentX = firstSeg.x;
  }

  function isInBigJumpPassThrough() {
    return Date.now() < bigJumpUntil;
  }

  function jump(isBig) {
    if (isBig) {
      player.vy = BIG_JUMP_VY;
      bigJumpUntil = Date.now() + BIG_JUMP_PASS_THROUGH_MS;
      bigJumpUsedThisAir = true;
    } else {
      player.vy = SMALL_JUMP_VY;
    }
    player.onGround = false;
    player.platformIndex = -1;
    leftGroundAt = Date.now();
  }

  function handleJumpInput() {
    if (gameState !== 'playing' || dead || !player) return;
    if (player.onGround) {
      jump(false);
      return;
    }
    const now = Date.now();
    if (!bigJumpUsedThisAir && (now - leftGroundAt) < BIG_JUMP_UPGRADE_WINDOW_MS) {
      jump(true);
    }
  }

  function update(dt) {
    if (gameState === 'start' || gameState === 'gameOver') return;

    if (dead) {
      deathTimer += dt;
      if (deathTimer > 1.2) {
        if (lives > 0) {
          initPlayer();
          dead = false;
        } else {
          gameState = 'gameOver';
        }
      }
      return;
    }

    const move = (keys['ArrowLeft'] ? -1 : 0) + (keys['ArrowRight'] ? 1 : 0);
    player.vx = move * RUN_SPEED;
    player.x += player.vx * (dt / 16);
    if (player.x < 0) player.x = 0;

    player.vy += GRAVITY * (dt / 16);

    if (player.vy < 0) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (player.y > p.y + PLATFORM_HEIGHT) continue;
        const headY = player.y;
        const platBottom = p.y + PLATFORM_HEIGHT;
        if (headY < platBottom && headY + player.h > p.y) {
          if (isInBigJumpPassThrough() && isInGap(i, player.x)) continue;
          player.vy = BONK_DOWN_VY;
          player.y = platBottom;
          bigJumpUntil = 0;
          break;
        }
      }
    }

    player.y += player.vy * (dt / 16);

    const passThrough = isInBigJumpPassThrough() && player.vy < 0;
    let landed = false;
    let standingOn = null;

    if (player.vy >= 0 && !(passThrough && player.vy < 0)) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        const seg = getSegmentAt(i, player.x);
        if (!seg) continue;
        const footY = player.y + player.h;
        const platTop = p.y;
        if (footY >= platTop - 2 && footY <= platTop + PLATFORM_HEIGHT + 8) {
          const prevFoot = player.y + player.h - player.vy * (dt / 16);
          if (prevFoot <= platTop) {
            player.y = platTop - player.h;
            player.vy = 0;
            player.onGround = true;
            bigJumpUsedThisAir = false;
            if (lastLandedPlatformIndex !== i || lastLandedSegmentX !== seg.x) {
              score += 1;
            }
            lastLandedPlatformIndex = i;
            lastLandedSegmentX = seg.x;
            player.platformIndex = i;
            landed = true;
            break;
          }
        }
      }
    }

    if (!landed) {
      standingOn = getPlatformAt(player.x, player.y);
      if (standingOn && player.vy >= 0) {
        const p = standingOn.platform;
        const seg = standingOn.segment;
        if (player.y + player.h >= p.y && player.y + player.h <= p.y + PLATFORM_HEIGHT + 4) {
          player.y = p.y - player.h;
          player.vy = 0;
          player.onGround = true;
          bigJumpUsedThisAir = false;
          if (lastLandedPlatformIndex !== standingOn.platformIndex || seg.x !== lastLandedSegmentX) {
            score += 1;
          }
          lastLandedPlatformIndex = standingOn.platformIndex;
          lastLandedSegmentX = seg.x;
          player.platformIndex = standingOn.platformIndex;
        }
      } else {
        player.onGround = false;
        if (player.platformIndex >= 0) {
          const seg = getSegmentAt(player.platformIndex, player.x);
          if (!seg) {
            player.platformIndex = -1;
          }
        }
      }
    }

    if (!player.onGround && player.platformIndex >= 0) {
      const seg = getSegmentAt(player.platformIndex, player.x);
      if (!seg) player.platformIndex = -1;
    }

    ensurePlatformsExtendedTo(player.x + EXTEND_AHEAD);
    trimPlatformsBefore(cameraX - TRIM_BEHIND);

    const bottomPlat = platforms[BOTTOM_PLATFORM_INDEX];
    if (player.y + player.h > bottomPlat.y + PLATFORM_HEIGHT + 45) {
      dead = true;
      deathTimer = 0;
      lives -= 1;
    }

    cameraX = player.x - canvas.width / 2 + player.w / 2;
    if (cameraX < 0) cameraX = 0;
  }

  function drawSpring(x, y, w, h) {
    ctx.save();
    const cx = x + w / 2;
    const bottom = y + h;
    ctx.fillStyle = '#2d5a27';
    ctx.strokeStyle = '#1a3518';
    ctx.lineWidth = 2;
    const coils = 5;
    const coilH = h / (coils + 1);
    ctx.beginPath();
    for (let i = 0; i <= coils; i++) {
      const ny = y + i * coilH;
      const r = (i % 2 === 0 ? 1 : -1) * (w * 0.35);
      if (i === 0) ctx.moveTo(cx + r, ny);
      else ctx.lineTo(cx + r, ny);
    }
    ctx.lineTo(cx, bottom);
    ctx.lineTo(cx - w * 0.4, bottom);
    ctx.lineTo(cx, bottom - 4);
    ctx.lineTo(cx + w * 0.4, bottom);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f4e4a6';
    ctx.beginPath();
    ctx.ellipse(cx, y + 4, w * 0.3, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    ctx.save();
    ctx.translate(-cameraX, 0);

    const drawWidth = cameraX + canvas.width + EXTEND_AHEAD;
    ctx.fillStyle = '#0f3460';
    ctx.fillRect(0, 0, drawWidth, WORLD_HEIGHT);

    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    grad.addColorStop(0, '#16213e');
    grad.addColorStop(1, '#0f3460');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, drawWidth, WORLD_HEIGHT);

    ctx.fillStyle = '#1a4d3e';
    ctx.strokeStyle = '#0d2d22';
    ctx.lineWidth = 2;
    for (const plat of platforms) {
      for (const seg of plat.segments) {
        ctx.fillRect(seg.x, plat.y, seg.width, PLATFORM_HEIGHT);
        ctx.strokeRect(seg.x, plat.y, seg.width, PLATFORM_HEIGHT);
      }
    }

    if (gameState === 'playing' && player) {
      if (dead) {
        ctx.globalAlpha = 1 - Math.min(1, deathTimer / 1.2);
        drawSpring(player.x, player.y, player.w, player.h);
        ctx.globalAlpha = 1;
      } else {
        drawSpring(player.x, player.y, player.w, player.h);
      }
    }

    ctx.restore();

    ctx.fillStyle = '#e94560';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Score: ' + score, 14, canvas.height - 32);
    ctx.fillText('Lives: ' + lives, 14, canvas.height - 10);

    if (gameState === 'start') {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f4e4a6';
      ctx.font = 'bold 32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Spring Sidescroller', canvas.width / 2, canvas.height / 2 - 30);
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = '#e94560';
      ctx.fillText('Press SPACE to start', canvas.width / 2, canvas.height / 2 + 20);
    }

    if (dead && deathTimer > 0.5 && lives > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#e94560';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('You fell! Respawning...', canvas.width / 2, canvas.height / 2);
    }

    if (gameState === 'gameOver') {
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#e94560';
      ctx.font = 'bold 36px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Game Over!', canvas.width / 2, canvas.height / 2 - 20);
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = '#f4e4a6';
      ctx.fillText('Score: ' + score, canvas.width / 2, canvas.height / 2 + 20);
      ctx.fillStyle = '#e94560';
      ctx.fillText('Press SPACE to play again', canvas.width / 2, canvas.height / 2 + 55);
    }
  }

  function gameLoop(ts) {
    const dt = Math.min(ts - (gameLoop.last || ts), 64);
    gameLoop.last = ts;
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  }

  document.addEventListener('keydown', function (e) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' '].includes(e.key)) e.preventDefault();
    keys[e.key] = true;

    if (e.key === ' ') {
      if (gameState === 'start') {
        gameState = 'playing';
        lives = 3;
        score = 0;
        initPlatforms();
        initPlayer();
        return;
      }
      if (gameState === 'gameOver') {
        gameState = 'playing';
        lives = 3;
        score = 0;
        initPlatforms();
        initPlayer();
        return;
      }
    }

    if (gameState === 'playing' && (e.key === ' ' || e.key === 'ArrowUp')) {
      if (!jumpKeyHandled) {
        jumpKeyHandled = true;
        handleJumpInput();
      }
    }
  });
  document.addEventListener('keyup', function (e) {
    keys[e.key] = false;
    if (e.key === ' ' || e.key === 'ArrowUp') jumpKeyHandled = false;
  });

  initPlatforms();
  initPlayer();
  requestAnimationFrame(gameLoop);
})();
