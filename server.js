// server.js - Jeu de Dames Multijoueur
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Servir les fichiers statiques (index.html, etc.)
app.use(express.static(__dirname + '/public'));

// Stockage des parties et joueurs
let rooms = {};    // Etat des parties
let players = {};  // Couleur de chaque joueur

// Connexion d'un joueur
io.on('connection', (socket) => {
    console.log('Joueur connecté :', socket.id);

    // Rejoindre une room
    socket.on('joinRoom', (roomId) => {
        socket.join(roomId);
        console.log(`${socket.id} rejoint la room ${roomId}`);

        // Initialisation de la room si besoin
        if (!rooms[roomId]) rooms[roomId] = { board: initBoard(), turn: 'red' };
        if (!players[roomId]) players[roomId] = {};

        // Attribution automatique de la couleur
        if (!players[roomId]['red']) players[roomId]['red'] = socket.id;
        else if (!players[roomId]['black-piece']) players[roomId]['black-piece'] = socket.id;

        const playerColor = Object.keys(players[roomId]).find(c => players[roomId][c] === socket.id);

        // Notifier les autres joueurs qu'un joueur a rejoint
        socket.to(roomId).emit('playerJoined', playerColor);

        // Envoyer l'état du plateau et la couleur au joueur
        io.to(socket.id).emit(
            'updateBoard',
            rooms[roomId].board,
            rooms[roomId].turn,
            playerColor,
            checkWinner(rooms[roomId].board)
        );
    });

    // Déplacement d'un pion
    socket.on('move', ({ roomId, from, to }) => {
        const game = rooms[roomId];
        const playerColor = Object.keys(players[roomId] || {}).find(c => players[roomId][c] === socket.id);
        if (!game || !playerColor) return;

        const piece = game.board[from[1]][from[0]];
        if (!piece || !piece.startsWith(playerColor)) return; // Bloquer les pions adverses

        const result = tryMove(game.board, game.turn, from, to);
        if (result.success) {
            // Changer le tour si capture multiple non obligatoire
            game.turn = result.continueCapture ? game.turn : (game.turn === 'red' ? 'black-piece' : 'red');
            io.to(roomId).emit('updateBoard', game.board, game.turn, null, checkWinner(game.board));
        }
    });

    // Déconnexion d'un joueur
    socket.on('disconnect', () => {
        console.log('Joueur déconnecté :', socket.id);
        // Optionnel : on pourrait notifier les autres joueurs ici
    });
});

// Démarrage du serveur
const PORT = 3000;
server.listen(PORT, () => console.log(`Serveur lancé sur http://localhost:${PORT}`));

/* --- Fonctions du jeu --- */

// Initialiser le plateau
function initBoard() {
    let board = Array(8).fill(null).map(() => Array(8).fill(null));
    for (let y = 0; y < 3; y++)
        for (let x = 0; x < 8; x++)
            if ((x + y) % 2 !== 0) board[y][x] = 'black-piece';
    for (let y = 5; y < 8; y++)
        for (let x = 0; x < 8; x++)
            if ((x + y) % 2 !== 0) board[y][x] = 'red';
    return board;
}

// Vérifier et effectuer un mouvement
function tryMove(board, turn, from, to) {
    const [x1, y1] = from;
    const [x2, y2] = to;
    const piece = board[y1][x1];
    if (!piece || !piece.startsWith(turn)) return { success: false };

    const dx = x2 - x1;
    const dy = y2 - y1;

    // Déplacement diagonal
    if (Math.abs(dx) === Math.abs(dy) && Math.abs(dx) >= 1) {
        let midX = x1 + Math.sign(dx);
        let midY = y1 + Math.sign(dy);
        let captured = false;

        while (midX !== x2 && midY !== y2) {
            if (board[midY][midX] && !board[midY][midX].startsWith(turn)) {
                board[midY][midX] = null;
                captured = true;
            } else if (board[midY][midX] && board[midY][midX].startsWith(turn)) return { success: false };
            midX += Math.sign(dx);
            midY += Math.sign(dy);
        }

        board[y2][x2] = piece;
        board[y1][x1] = null;

        // Promotion en dame
        if ((turn === 'red' && y2 === 0) || (turn === 'black-piece' && y2 === 7)) board[y2][x2] = turn + '-king';

        return { success: true, continueCapture: captured };
    }

    return { success: false };
}

// Vérifier le gagnant
function checkWinner(board) {
    let red = 0, black = 0;
    for (let row of board) for (let cell of row) {
        if (cell && cell.startsWith('red')) red++;
        if (cell && cell.startsWith('black-piece')) black++;
    }
    if (red === 0) return 'black-piece';
    if (black === 0) return 'red';
    return null;
}
