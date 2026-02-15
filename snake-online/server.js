const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 8080;
const TICK_RATE = 110;
const GRID_SIZE = 32;
const START_LENGTH = 5;
const WINNING_LENGTH = 30;

const COLORS = ['#4cc9f0', '#80ed99', '#ff6b6b', '#f9c74f', '#b388eb', '#ff9f1c'];
const publicDir = path.join(__dirname, 'public');
const players = new Map();
let food = randomEmptyCell();

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function randomEmptyCell() {
  const occupied = new Set();
  for (const p of players.values()) {
    for (const s of p.snake) occupied.add(`${s.x},${s.y}`);
  }
  for (let i = 0; i < 2000; i++) {
    const cell = { x: randomInt(GRID_SIZE), y: randomInt(GRID_SIZE) };
    if (!occupied.has(`${cell.x},${cell.y}`)) return cell;
  }
  return { x: randomInt(GRID_SIZE), y: randomInt(GRID_SIZE) };
}

function createPlayer(id) {
  const head = { x: randomInt(GRID_SIZE), y: randomInt(GRID_SIZE) };
  const snake = [];
  for (let i = 0; i < START_LENGTH; i++) snake.push({ x: (head.x - i + GRID_SIZE) % GRID_SIZE, y: head.y });
  return {
    id,
    name: `玩家-${id.slice(0, 4)}`,
    color: COLORS[players.size % COLORS.length],
    snake,
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    alive: true,
    score: 0,
    lastSeen: Date.now()
  };
}

function wrap(v) {
  if (v < 0) return GRID_SIZE - 1;
  if (v >= GRID_SIZE) return 0;
  return v;
}

function setDirection(player, direction) {
  const reverse = player.dir.x === -direction.x && player.dir.y === -direction.y;
  if (!reverse) player.nextDir = direction;
}

function movePlayer(player) {
  if (!player.alive) return;
  player.dir = player.nextDir;
  const head = player.snake[0];
  const newHead = { x: wrap(head.x + player.dir.x), y: wrap(head.y + player.dir.y) };

  let collision = false;
  for (const op of players.values()) {
    const body = op.id === player.id ? op.snake.slice(0, -1) : op.snake;
    if (body.some((seg) => seg.x === newHead.x && seg.y === newHead.y)) {
      collision = true;
      break;
    }
  }

  if (collision) {
    player.alive = false;
    return;
  }

  player.snake.unshift(newHead);
  if (newHead.x === food.x && newHead.y === food.y) {
    player.score += player.snake.length >= WINNING_LENGTH ? 110 : 10;
    food = randomEmptyCell();
  } else {
    player.snake.pop();
  }
}

function maybeRespawn(player) {
  if (player.alive) return;
  if (Math.random() < 0.03) Object.assign(player, createPlayer(player.id), { name: player.name, color: player.color });
}

function gameState() {
  return {
    gridSize: GRID_SIZE,
    food,
    now: Date.now(),
    players: [...players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      snake: p.snake,
      alive: p.alive,
      score: p.score
    }))
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'POST' && url.pathname === '/api/join') {
    const id = Math.random().toString(36).slice(2, 10);
    players.set(id, createPlayer(id));
    return sendJson(res, 200, { id });
  }

  if (req.method === 'POST' && url.pathname === '/api/input') {
    const body = await parseBody(req);
    const p = players.get(body.id);
    if (!p) return sendJson(res, 404, { ok: false });
    p.lastSeen = Date.now();
    if (body.name && typeof body.name === 'string') p.name = body.name.trim().slice(0, 16) || p.name;
    const dirMap = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
    if (body.dir && dirMap[body.dir]) setDirection(p, dirMap[body.dir]);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname === '/api/state') {
    const id = url.searchParams.get('id');
    const p = id ? players.get(id) : null;
    if (p) p.lastSeen = Date.now();
    return sendJson(res, 200, gameState());
  }

  const safePath = url.pathname === '/' ? '/index.html' : url.pathname;
  const filePath = path.join(publicDir, safePath);
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath);
    const map = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
    res.writeHead(200, { 'Content-Type': map[ext] || 'text/plain; charset=utf-8' });
    res.end(data);
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [id, p] of players.entries()) {
    if (now - p.lastSeen > 30000) {
      players.delete(id);
      continue;
    }
    movePlayer(p);
    maybeRespawn(p);
  }
}, TICK_RATE);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Snake online server running at http://localhost:${PORT}`);
});
