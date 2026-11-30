"use strict";

const modes = [
    { name: "初級", cols: 9, rows: 9, mines: 10, guesses: 3, duration: 1000 },
    { name: "中級", cols: 16, rows: 16, mines: 40, guesses: 7, duration: 2400 },
    { name: "上級", cols: 30, rows: 16, mines: 99, guesses: 16, duration: 4000 },
    { name: "超上級", cols: 40, rows: 24, mines: 180, guesses: 30, duration: 5000 }
];

function makeBoard(mode, first, random = Math.random) {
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
            score: item.cost + random() * 6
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
