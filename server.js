const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

// 1. Serveur HTTP
const server = http.createServer((req, res) => {
    const safeUrl = req.url.split('?')[0];
    let filePath = path.join(__dirname, safeUrl === '/' ? 'index.html' : safeUrl);

    if (!filePath.startsWith(__dirname)) {
        res.statusCode = 403;
        res.end('Accès interdit');
        return;
    }

    const extname = String(path.extname(filePath)).toLowerCase();
    const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpg',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
    };

    const contentType = mimeTypes[extname] || 'application/octet-stream';

    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/html' });
                res.end('<h1>404 - Fichier introuvable</h1>', 'utf-8');
            } else {
                res.writeHead(500);
                res.end(`Erreur serveur : ${error.code}\n`);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

const wss = new WebSocket.Server({ server });
const rooms = {};

wss.on('connection', (ws) => {
    console.log('Un joueur s\'est connecté.');

    ws.on('message', (message) => {
        const data = JSON.parse(message);

        if (data.type === 'create_room') {
            const roomId = Math.random().toString(36).substring(7);
            rooms[roomId] = { players: [], ready: [false, false] };
            rooms[roomId].players.push(ws);
            ws.roomId = roomId;
            ws.team = 'A';
            ws.send(JSON.stringify({ type: 'joined', roomId: roomId, team: 'A' }));
        }

        if (data.type === 'join_room') {
            const roomId = data.roomId;
            if (!rooms[roomId] || rooms[roomId].players.length >= 2) {
                ws.send(JSON.stringify({ type: 'error', message: 'Salle invalide ou pleine' }));
                return;
            }
            rooms[roomId].players.push(ws);
            ws.roomId = roomId;
            ws.team = 'B';
            ws.send(JSON.stringify({ type: 'joined', roomId: roomId, team: 'B' }));
        }

        if (data.type === 'ready') {
            const room = rooms[ws.roomId];
            if (!room) return;

            const playerIndex = room.players.indexOf(ws);
            room.ready[playerIndex] = true;

            room.dimensions = room.dimensions || [];
            room.dimensions[playerIndex] = { width: data.width, height: data.height };

            if (room.ready[0] && room.ready[1]) {
                room.scores = { A: 0, B: 0 };
                room.round = 1;
                room.drafts = { A: null, B: null };
                room.arenaWidth = Math.min(room.dimensions[0].width, room.dimensions[1].width);
                room.arenaHeight = Math.min(room.dimensions[0].height, room.dimensions[1].height);

                sendStartDraft(room);
            }
        }

        if (data.type === 'submit_draft') {
            const room = rooms[ws.roomId];
            if (!room) return;

            room.drafts[ws.team] = data.army;

            if (room.drafts.A && room.drafts.B) {
                const matchSeed = Math.floor(Math.random() * 1000000);
                const payload = JSON.stringify({
                    type: 'start_battle',
                    armyA: room.drafts.A,
                    armyB: room.drafts.B,
                    seed: matchSeed
                });
                room.players.forEach(p => p.send(payload));
            }
        }

        if (data.type === 'round_end') {
            const room = rooms[ws.roomId];
            if (!room) return;

            room.results = room.results || { A: null, B: null };
            room.results[ws.team] = data.winner;

            if (room.results.A !== null && room.results.B !== null) {
                const winner = room.results.A;

                if (winner === 'A') room.scores.A++;
                else if (winner === 'B') room.scores.B++;

                if (room.scores.A >= 2 || room.scores.B >= 2) {
                    const matchWinner = room.scores.A >= 2 ? 'A' : 'B';
                    room.players.forEach(p => p.send(JSON.stringify({
                        type: 'match_over',
                        winner: matchWinner,
                        scores: room.scores
                    })));
                } else {
                    room.round++;
                    setTimeout(() => {
                        room.drafts = { A: null, B: null };
                        room.results = { A: null, B: null };
                        sendStartDraft(room);
                    }, 3000);
                }
            }
        }
    });

    ws.on('close', () => {
        if (ws.roomId && rooms[ws.roomId]) {
            rooms[ws.roomId].players.forEach(p => p.send(JSON.stringify({ type: 'error', message: 'L\'adversaire s\'est déconnecté.' })));
            delete rooms[ws.roomId];
        }
    });
});

function sendStartDraft(room) {
    room.players.forEach(p => {
        p.send(JSON.stringify({
            type: 'start_draft',
            round: room.round,
            scores: room.scores,
            worldWidth: room.arenaWidth,
            worldHeight: room.arenaHeight
        }));
    });
}

// 3. Fonction utilitaire
function generateRandomArmy(startX, endX, type, count) {
    const army = [];
    for (let i = 0; i < count; i++) {
        army.push({
            type: type,
            x: startX + Math.random() * (endX - startX),
            y: 50 + Math.random() * 350
        });
    }
    return army;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`[Enough Humans Server] En écoute sur http://localhost:${PORT}`);
});