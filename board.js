"use strict";

const modes = [
    { name: "初級", cols: 9, rows: 9, mines: 10, guesses: 3, duration: 1000 },
    { name: "中級", cols: 16, rows: 16, mines: 40, guesses: 7, duration: 2400 },
    { name: "上級", cols: 30, rows: 16, mines: 99, guesses: 16, duration: 4000 },
    { name: "超上級", cols: 40, rows: 24, mines: 180, guesses: 30, duration: 5000 }
];

function randomBoard(mode, first, random = Math.random) {
    const { cols, rows, mines } = mode;
    const size = cols * rows;
    const adj = Array.from({ length: size }, (_, i) => {
        const x = i % cols;
        const y = Math.floor(i / cols);
        const neighbors = [];

        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (!dx && !dy) continue;
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
                    neighbors.push(ny * cols + nx);
                }
            }
        }
        return neighbors;
    });

    const safe = new Set([first, ...adj[first]]);
    const bomb = Array(size).fill(false);
    const candidates = Array.from({ length: size }, (_, i) => i)
        .filter(i => !safe.has(i));

    // 初手とその周囲以外に地雷をランダム配置する。
    for (let i = 0; i < mines; i++) {
        const j = i + Math.floor(random() * (candidates.length - i));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
        bomb[candidates[i]] = true;
    }

    const numbers = adj.map(neighbors =>
        neighbors.reduce((sum, i) => sum + Number(bomb[i]), 0)
    );

    return { bomb, numbers, adj, mines };
}

function largestRegion(states, cols, rows) {
    const hidden = new Set();
    states.forEach((state, i) => {
        if (state !== 1 && state !== 2) hidden.add(i);
    });

    let largest = 0;
    while (hidden.size) {
        const first = hidden.values().next().value;
        const region = [first];
        hidden.delete(first);

        for (let p = 0; p < region.length; p++) {
            const x = region[p] % cols;
            const y = Math.floor(region[p] / cols);

            // 同じ数字の周囲に含まれ得るマスは、距離2以内にある。
            for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;

                    const i = ny * cols + nx;
                    if (hidden.delete(i)) region.push(i);
                }
            }
        }
        largest = Math.max(largest, region.length);
    }
    return largest;
}

function makeBoard(mode, first, random = Math.random) {
    const size = mode.cols * mode.rows;
    const initial = Array(size).fill(0);
    initial[first] = 1;

    const target = mode.cols === 9 ? 4 : mode.cols === 16 ? 10 : mode.cols === 30 ? 24 : 40;
    let best = null;
    let bestScore = Infinity;

    // ゲーム開始後の推論が重くならないよう、未確定領域の大きさも確認する。
    for (let attempt = 0; attempt < 36; attempt++) {
        const board = randomBoard(mode, first, random);
        const result = solveBoard(board, initial, 60000);
        const unknown = result.states.filter(state => state !== 1 && state !== 2).length;

        if (!result.exact || !unknown || largestRegion(result.states, mode.cols, mode.rows) > 20) {
            continue;
        }

        board.initialMoves = result.moves;
        board.generation = "random";

        if (unknown >= target && unknown <= Math.max(target * 3, size * 0.22)) {
            return board;
        }

        const score = Math.abs(unknown - target);
        if (score < bestScore) {
            bestScore = score;
            best = board;
        }
    }

    if (best) return best;

    // ランダム盤面がすべて自動解決された場合などの予備。
    const guesses = 1 + Math.floor(random() * mode.guesses);
    const board = makePairedBoard({ ...mode, guesses }, first, random);
    board.mines = mode.mines;
    board.generation = "paired";

    const x = first % mode.cols;
    const y = Math.floor(first / mode.cols);
    board.initialMoves = board.bomb.flatMap((bomb, index) => {
        if (index === first || board.pair[index] >= 0) return [];

        const distance = Math.hypot(index % mode.cols - x, Math.floor(index / mode.cols) - y);
        return [{ index, state: bomb ? 2 : 1, distance: distance + random() }];
    });
    board.initialMoves.sort((a, b) => a.distance - b.distance);
    return board;
}

function makePairedBoard(mode, first, random = Math.random) {
    const { cols, rows, mines, guesses } = mode;
    const size = cols * rows;

    function neighbors(index) {
        const x = index % cols;
        const y = Math.floor(index / cols);
        const cells = [];

        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;

                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
                    cells.push(ny * cols + nx);
                }
            }
        }
        return cells;
    }

    function shuffle(items) {
        for (let i = items.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [items[i], items[j]] = [items[j], items[i]];
        }
        return items;
    }

    const adjacent = Array.from({ length: size }, (_, i) => neighbors(i));
    const safe = new Set([first, ...adjacent[first]]);

    // 左右（上下）のどちらに地雷があっても、周囲の数字が変わらない二択を作る。
    function candidate(a, b) {
        const aroundA = new Set(adjacent[a]);
        const aroundB = new Set(adjacent[b]);
        const area = [...new Set([a, b, ...aroundA, ...aroundB])];
        const wall = area.filter(i =>
            i !== a && i !== b && aroundA.has(i) !== aroundB.has(i)
        );

        return { a, b, area, wall, cost: wall.length + 1 };
    }

    const candidates = [];
    for (let i = 0; i < size; i++) {
        if (i % cols < cols - 1) candidates.push(candidate(i, i + 1));
        if (i + cols < size) candidates.push(candidate(i, i + cols));
    }

    const available = item => !item.area.some(i => safe.has(i));
    const eligible = candidates.filter(available);

    function pickPairs(ordered) {
        const used = new Set(safe);
        const picked = [];
        let cost = 0;

        for (const item of ordered) {
            const remainingPairs = guesses - picked.length - 1;
            if (cost + item.cost + 3 * remainingPairs > mines) continue;
            if (item.area.some(i => used.has(i))) continue;

            picked.push(item);
            cost += item.cost;
            for (const i of item.area) used.add(i);

            if (picked.length === guesses) {
                return mines - cost <= size - used.size ? picked : null;
            }
        }
        return null;
    }

    let chosen = null;
    for (let attempt = 0; attempt < 16 && !chosen; attempt++) {
        const ordered = eligible.map(item => ({
            item,
            score: item.cost * 0.6 + random() * 20
        }));
        ordered.sort((a, b) => a.score - b.score);
        chosen = pickPairs(ordered.map(entry => entry.item));
    }

    // ランダム配置がうまくいかなければ、互いに離れた位置を使う。
    if (!chosen) {
        const fallback = [];
        if (cols === 9) {
            fallback.push(
                candidate(0, 1),
                candidate(cols - 2, cols - 1),
                candidate((rows - 1) * cols, (rows - 1) * cols + 1),
                candidate(size - 2, size - 1)
            );
        } else {
            const lines = [0, rows - 1];
            for (let y = 3; y <= rows - 4; y += 3) lines.push(y);

            for (const y of lines) {
                for (let x = 0; x + 1 < cols; x += 4) {
                    fallback.push(candidate(y * cols + x, y * cols + x + 1));
                }
            }
        }

        const ordered = shuffle(fallback.filter(available));
        if (cols !== 9) ordered.sort((a, b) => a.cost - b.cost);
        chosen = pickPairs(ordered);
    }

    if (!chosen) throw new Error("Unable to construct board");

    const bomb = Array(size).fill(false);
    const pair = Array(size).fill(-1);
    const pairs = [];
    const reserved = new Set(safe);

    for (const item of chosen) {
        const id = pairs.length;
        pair[item.a] = id;
        pair[item.b] = id;
        pairs.push([item.a, item.b]);

        for (const i of item.area) reserved.add(i);
        for (const i of item.wall) bomb[i] = true;
        bomb[random() < 0.5 ? item.a : item.b] = true;
    }

    const remaining = mines - bomb.filter(Boolean).length;
    const free = shuffle(
        Array.from({ length: size }, (_, i) => i).filter(i => !reserved.has(i))
    );

    if (remaining < 0 || remaining > free.length) {
        throw new Error("Invalid mine count");
    }
    for (let i = 0; i < remaining; i++) bomb[free[i]] = true;

    const numbers = adjacent.map(cells =>
        cells.reduce((sum, i) => sum + Number(bomb[i]), 0)
    );

    return { bomb, pair, pairs, adj: adjacent, numbers };
}

