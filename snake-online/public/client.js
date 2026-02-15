const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const leaderboard = document.getElementById('leaderboard');
const nameInput = document.getElementById('nameInput');

let myId = null;
let world = null;

const keyToDir = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right'
};

async function postJson(url, body) {
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

async function join() {
  const resp = await fetch('/api/join', { method: 'POST' });
  const data = await resp.json();
  myId = data.id;
}

window.addEventListener('keydown', (e) => {
  if (!myId) return;
  const dir = keyToDir[e.key];
  if (!dir) return;
  postJson('/api/input', { id: myId, dir });
  e.preventDefault();
});

nameInput.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !myId) return;
  postJson('/api/input', { id: myId, name: nameInput.value });
});

function renderBackground(gridSize) {
  const size = canvas.width / gridSize;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(130,150,255,0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= gridSize; i++) {
    const p = i * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, canvas.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(canvas.width, p);
    ctx.stroke();
  }
}

function drawCell(cell, color, size, glow = false) {
  const x = cell.x * size;
  const y = cell.y * size;
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
  }
  ctx.fillStyle = color;
  ctx.fillRect(x + 1.5, y + 1.5, size - 3, size - 3);
  ctx.shadowBlur = 0;
}

function renderLeaderboard(players) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  leaderboard.innerHTML = `<h3>排行榜</h3><ol>${sorted
    .map((p) => {
      const me = p.id === myId ? '（你）' : '';
      const status = p.alive ? '' : '☠️';
      return `<li class="${p.alive ? '' : 'dead'}" style="color:${p.color}">${p.name}${me} ${status} - ${p.score}</li>`;
    })
    .join('')}</ol>`;
}

function render() {
  if (!world) return;
  const { gridSize, players, food } = world;
  const cellSize = canvas.width / gridSize;

  renderBackground(gridSize);
  drawCell(food, '#ff4d8d', cellSize, true);

  for (const p of players) {
    for (let i = p.snake.length - 1; i >= 0; i--) {
      drawCell(p.snake[i], p.color, cellSize, i === 0 && p.alive);
    }
  }

  renderLeaderboard(players);
}

async function pollState() {
  if (!myId) return;
  const resp = await fetch(`/api/state?id=${myId}`);
  world = await resp.json();
  render();
}

(async function bootstrap() {
  await join();
  setInterval(() => {
    pollState().catch(() => {});
  }, 90);
})();
