# Spring Sidescroller

A 2D browser sidescroller. You play as a spring jumping across four platforms with random gaps. Clear gaps to score, avoid falling off the bottom.

## How to run

- **Open in browser:** Double-click `index.html` or drag it into a browser.
- **With a local server (optional):** From this folder run:
  ```bash
  npx serve .
  ```
  Then open the URL shown (e.g. http://localhost:3000).

No build step or install required.

## Controls

| Key | Action |
|-----|--------|
| **← / →** | Move left / right |
| **Space** or **↑** | Jump (tap = small jump over a gap; tap again in air = big jump up a level) |
| **Space** | Start game / restart after Game Over |

## Rules

- **3 lives.** Falling past the bottom platform costs a life; respawn on the same level.
- **Score +1** for each gap you clear (over on the same level or up/down through a gap).
- **Small jump** only clears gaps on the same level. **Big jump** (second tap in air) goes up through a gap to the platform above; hitting solid platform bonks you down.
- **Game Over** when all lives are lost. Press Space to play again.

## Tech

- Vanilla JavaScript, HTML5 Canvas.
- Runs in any modern browser.
