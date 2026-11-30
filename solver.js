"use strict";

function enumerateGroup(cells, rules, remaining, outside, budget) {
    const links = new Map(cells.map(i => [i, []]));
    rules.forEach((rule, id) => {
        for (const i of rule.cells) links.get(i).push(id);
    });

    const order = cells.slice().sort((a, b) =>
        links.get(b).length - links.get(a).length
    );
    const need = rules.map(rule => rule.mines);
    const left = rules.map(rule => rule.cells.length);
    const min = Math.max(0, remaining - outside);
    const max = Math.min(remaining, cells.length);
    const all = (1n << BigInt(cells.length)) - 1n;
    const bits = order.map((_, i) => 1n << BigInt(i));
    const counts = new Map();
    let aborted = false;

    // 同じ地雷数の解をまとめ、各マスが安全・地雷になり得るかを記録する。
    function visit(depth, total, mask) {
        if (--budget.left < 0) {
            aborted = true;
            return;
        }
        if (total > max || total + order.length - depth < min) return;

        if (depth === order.length) {
            let entry = counts.get(total);
            if (!entry) {
                entry = { safe: 0n, mine: 0n };
                counts.set(total, entry);
            }
            entry.mine |= mask;
            entry.safe |= all ^ mask;
            return;
        }

        const connected = links.get(order[depth]);
        for (let value = 0; value <= 1 && !aborted; value++) {
            let valid = true;
            for (const id of connected) {
                left[id]--;
                need[id] -= value;
                if (need[id] < 0 || need[id] > left[id]) valid = false;
            }

            if (valid) visit(depth + 1, total + value,
                value ? mask | bits[depth] : mask);

            for (const id of connected) {
                left[id]++;
                need[id] += value;
            }
        }
    }

    visit(0, 0, 0n);
    if (aborted) return null;

    return { cells: order, counts, bits };
}

function inferMoves(board, states, limit = Infinity) {
    const hidden = [];
    let remaining = board.mines;

    for (let i = 0; i < states.length; i++) {
        if (states[i] === 2) remaining--;
        else if (states[i] !== 1) hidden.push(i);
    }

    if (!hidden.length) return { moves: [], exact: true };

    if (remaining === 0 || remaining === hidden.length) {
        return {
            moves: hidden.map(index => ({ index, state: remaining ? 2 : 1 })),
            exact: true
        };
    }

    const rules = [];
    const known = new Map();
    const unique = new Set();

    for (let i = 0; i < states.length; i++) {
        if (states[i] !== 1) continue;

        let mines = board.numbers[i];
        const cells = [];

        for (const j of board.adj[i]) {
            if (states[j] === 2) mines--;
            else if (states[j] !== 1) cells.push(j);
        }

        if (!cells.length) continue;
        if (mines === 0 || mines === cells.length) {
            for (const j of cells) known.set(j, mines ? 2 : 1);
        } else {
            const key = cells.join(",") + ":" + mines;
            if (!unique.has(key)) {
                unique.add(key);
                rules.push({ cells, mines });
            }
        }
    }

    const moves = () => Array.from(known, ([index, state]) => ({ index, state }));
    if (known.size) return { moves: moves(), exact: true };

    const links = new Map();
    rules.forEach((rule, id) => {
        for (const i of rule.cells) {
            if (!links.has(i)) links.set(i, []);
            links.get(i).push(id);
        }
    });

    // 数字の対象範囲が部分集合なら、差分から確定できる場合がある。
    for (const rule of rules) {
        const others = new Set(rule.cells.flatMap(i => links.get(i)));
        for (const id of others) {
            const other = rules[id];
            if (other.cells.length <= rule.cells.length) continue;
            if (!rule.cells.every(i => other.cells.includes(i))) continue;

            const extra = other.cells.filter(i => !rule.cells.includes(i));
            const mines = other.mines - rule.mines;
            if (mines === 0 || mines === extra.length) {
                for (const i of extra) known.set(i, mines ? 2 : 1);
            }
        }
    }
    if (known.size) return { moves: moves(), exact: true };

    const visited = new Set();
    const usedRules = new Set();
    const groups = [];
    const budget = { left: limit };

    for (const start of links.keys()) {
        if (visited.has(start)) continue;

        const cells = [start];
        const local = [];
        visited.add(start);

        for (let p = 0; p < cells.length; p++) {
            for (const id of links.get(cells[p])) {
                if (usedRules.has(id)) continue;
                usedRules.add(id);
                local.push(rules[id]);

                for (const j of rules[id].cells) {
                    if (!visited.has(j)) {
                        visited.add(j);
                        cells.push(j);
                    }
                }
            }
        }

        const group = enumerateGroup(cells, local, remaining,
            hidden.length - cells.length, budget);

        if (!group) return { moves: [], exact: false };
        groups.push(group);
    }

    const free = hidden.filter(i => !links.has(i));

    // 領域ごとの解を残り地雷数と照合する。
    function addCounts(previous, counts) {
        const result = new Set();
        for (const a of previous) {
            for (const b of counts) {
                if (a + b <= remaining) result.add(a + b);
            }
        }
        return result;
    }

    const prefix = [new Set([0])];
    for (const group of groups) {
        prefix.push(addCounts(prefix[prefix.length - 1], Array.from(group.counts.keys())));
    }

    const suffix = Array(groups.length + 1);
    suffix[groups.length] = new Set([0]);
    for (let i = groups.length - 1; i >= 0; i--) {
        suffix[i] = addCounts(suffix[i + 1], Array.from(groups[i].counts.keys()));
    }

    for (let i = 0; i < groups.length; i++) {
        const group = groups[i];
        const other = addCounts(prefix[i], suffix[i + 1]);
        let safeMask = 0n;
        let mineMask = 0n;

        for (const [count, entry] of group.counts) {
            const possible = [...other].some(n =>
                remaining - count - n >= 0 && remaining - count - n <= free.length
            );
            if (!possible) continue;
            safeMask |= entry.safe;
            mineMask |= entry.mine;
        }

        group.cells.forEach((index, j) => {
            const safe = Boolean(safeMask & group.bits[j]);
            const mine = Boolean(mineMask & group.bits[j]);
            if (safe !== mine) known.set(index, mine ? 2 : 1);
        });
    }

    if (free.length) {
        const counts = [...prefix[groups.length]]
            .map(n => remaining - n)
            .filter(n => n >= 0 && n <= free.length);

        if (counts.length && counts.every(n => n === 0)) {
            for (const i of free) known.set(i, 1);
        } else if (counts.length && counts.every(n => n === free.length)) {
            for (const i of free) known.set(i, 2);
        }
    }

    return { moves: moves(), exact: true };
}

function solveBoard(board, visible, limit = Infinity) {
    const states = visible.slice();
    const moves = [];

    while (true) {
        const next = inferMoves(board, states, limit);
        if (!next.moves.length) {
            return { moves, states, exact: next.exact };
        }
        for (const move of next.moves) {
            states[move.index] = move.state;
            moves.push(move);
        }
    }
}
