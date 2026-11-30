"use strict";

const boardElement = document.getElementById("board");
const windowElement = document.getElementById("window");
const face = document.getElementById("face");
const counter = document.getElementById("mine-counter");
const clock = document.getElementById("clock");
const menu = document.getElementById("game-menu");
const modeButtons = document.querySelectorAll("[data-mode]");

const CLOSED = 0;
const OPEN = 1;
const AUTO_FLAG = 2;
const FLAG = 3;
const QUESTION = 4;

let modeIndex = 0;
let board = null;
let states = [];
let cells = [];
let status = "ready";
let startedAt = null;
let timer = null;
let solved = 0;
let focused = 0;
let exploded = -1;
let animation = 0;
let holdTimer = null;
let holdFired = false;
let pressed = false;

function currentMode() {
    return modes[modeIndex];
}

function setStatus(value) {
    status = value;
    boardElement.dataset.state = value;
    boardElement.setAttribute("aria-busy", String(value === "opening"));
}

function canPlay() {
    return status === "ready" || status === "playing";
}

function isFlag(state) {
    return state === AUTO_FLAG || state === FLAG;
}

function isCovered(state) {
    return state === CLOSED || state === QUESTION;
}

function updateClock() {
    const seconds = startedAt === null ? 0
        : Math.floor((performance.now() - startedAt) / 1000);
    drawNumber(clock, seconds);
}

function updateCounter() {
    drawNumber(counter, currentMode().mines - states.filter(isFlag).length);
}

function renderCell(index) {
    const cell = cells[index];
    const state = states[index];
    const bomb = board?.bomb[index];
    const number = board?.numbers[index];
    let label = "未開封";

    cell.className = "cell";
    cell.innerHTML = "";
    cell.removeAttribute("data-num");

    if (status === "lost" && index === exploded) {
        cell.classList.add("open", "exploded");
        cell.innerHTML = mineIcon;
        label = "地雷";
    } else if (status === "lost" && !bomb && isFlag(state)) {
        cell.classList.add("open");
        cell.innerHTML = wrongIcon;
        label = "旗";
    } else if (isFlag(state)) {
        cell.classList.add("flagged");
        cell.innerHTML = flagIcon;
        label = "旗";
    } else if (status === "lost" && bomb) {
        cell.classList.add("open");
        cell.innerHTML = mineIcon;
        label = "地雷";
    } else if (state === OPEN) {
        cell.classList.add("open");
        label = number ? String(number) : "空白";
        if (number) {
            cell.dataset.num = number;
            cell.textContent = number;
        }
    } else if (state === QUESTION) {
        cell.textContent = "?";
        label = "疑問符";
    }

    const cols = currentMode().cols;
    const row = Math.floor(index / cols) + 1;
    const col = index % cols + 1;
    cell.setAttribute("aria-label", row + "行 " + col + "列 " + label);
    cell.setAttribute("aria-disabled", String(
        status === "won" || status === "lost" || state === AUTO_FLAG || state === OPEN
    ));
    cell.tabIndex = index === focused ? 0 : -1;
}

function renderBoard() {
    cells.forEach((_, i) => renderCell(i));
    updateCounter();
}

function newGame(next = modeIndex) {
    cancelAnimationFrame(animation);
    clearInterval(timer);
    clearTimeout(holdTimer);

    modeIndex = next;
    board = null;
    startedAt = null;
    solved = 0;
    focused = 0;
    exploded = -1;
    pressed = false;
    holdFired = false;

    setStatus("ready");

    const { cols, rows } = currentMode();
    states = Array(cols * rows).fill(CLOSED);
    boardElement.style.setProperty("--cols", cols);
    windowElement.style.setProperty("--cols", cols);
    boardElement.setAttribute("aria-rowcount", rows);
    boardElement.setAttribute("aria-colcount", cols);

    const fragment = document.createDocumentFragment();
    cells = states.map((_, i) => {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.dataset.i = i;
        cell.setAttribute("role", "gridcell");
        fragment.append(cell);
        return cell;
    });
    boardElement.replaceChildren(fragment);

    renderBoard();
    updateClock();
    drawFace(face, "normal");
    menu.open = false;

    modeButtons.forEach(button => {
        button.setAttribute("aria-checked", String(Number(button.dataset.mode) === modeIndex));
    });
}

function startGame(first) {
    const mode = currentMode();
    board = makeBoard(mode, first);
    startedAt = performance.now();
    updateClock();
    timer = setInterval(updateClock, 100);

    setStatus("opening");
    states[first] = OPEN;
    renderCell(first);
    drawFace(face, "normal");

    // 最初にクリックしたマスから順に、開放と旗の設置を進める。
    const x = first % mode.cols;
    const y = Math.floor(first / mode.cols);
    const queue = [];

    states.forEach((_, index) => {
        if (index === first || board.pair[index] >= 0) return;

        const dx = index % mode.cols - x;
        const dy = Math.floor(index / mode.cols) - y;
        const distance = Math.hypot(dx, dy);
        const priority = distance + Math.random() * 0.85 + (board.bomb[index] ? 0.7 : 0);
        queue.push({ index, priority });
    });
    queue.sort((a, b) => a.priority - b.priority);

    let position = 0;
    const begin = performance.now();

    function tick(now) {
        if (status !== "opening") return;

        const progress = Math.min(1, (now - begin) / mode.duration);
        const count = Math.floor(progress * queue.length);

        while (position < count) {
            const index = queue[position++].index;
            states[index] = board.bomb[index] ? AUTO_FLAG : OPEN;
            renderCell(index);
        }

        updateCounter();
        if (position < queue.length) {
            animation = requestAnimationFrame(tick);
        } else {
            setStatus("playing");
            drawFace(face, "normal");
        }
    }
    animation = requestAnimationFrame(tick);
}

function finishGame(result) {
    updateClock();
    clearInterval(timer);
    setStatus(result);
    drawFace(face, result);
    renderBoard();
}

function reveal(index) {
    if (!canPlay() || !isCovered(states[index])) return;

    if (status === "ready") {
        startGame(index);
        return;
    }

    if (board.bomb[index]) {
        exploded = index;
        finishGame("lost");
        return;
    }

    states[index] = OPEN;
    const pair = board.pairs[board.pair[index]];
    const other = pair[0] === index ? pair[1] : pair[0];
    states[other] = AUTO_FLAG;

    solved++;
    renderCell(index);
    renderCell(other);
    updateCounter();

    if (solved === board.pairs.length) {
        finishGame("won");
    } else {
        drawFace(face, "normal");
    }
}

function mark(index) {
    if (status !== "playing") return;

    switch (states[index]) {
        case CLOSED:
            states[index] = FLAG;
            break;
        case FLAG:
            states[index] = QUESTION;
            break;
        case QUESTION:
            states[index] = CLOSED;
            break;
        default:
            return;
    }
    renderCell(index);
    updateCounter();
}

function chord(index) {
    if (status !== "playing" || states[index] !== OPEN) return;

    const neighbors = board.adj[index];
    const flags = neighbors.filter(i => isFlag(states[i])).length;
    if (flags !== board.numbers[index]) return;

    for (const i of neighbors) {
        if (isCovered(states[i])) reveal(i);
    }
}

function cellIndex(event) {
    const cell = event.target.closest(".cell");
    return cell ? Number(cell.dataset.i) : -1;
}

function clickCell(index) {
    if (states[index] === OPEN) chord(index);
    else reveal(index);
}

boardElement.addEventListener("click", event => {
    const index = cellIndex(event);
    if (index < 0) return;
    if (holdFired) {
        holdFired = false;
        return;
    }
    clickCell(index);
});

boardElement.addEventListener("contextmenu", event => {
    event.preventDefault();
    const index = cellIndex(event);
    if (index >= 0 && !holdFired) mark(index);
});

boardElement.addEventListener("pointerdown", event => {
    const index = cellIndex(event);
    if (index < 0 || !canPlay()) return;

    holdFired = false;
    if (event.button === 0) {
        pressed = true;
        if (isCovered(states[index])) drawFace(face, "press");
    }

    if (status === "playing" && event.pointerType === "touch" &&
        (isCovered(states[index]) || states[index] === FLAG)) {
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
            holdFired = true;
            mark(index);
            drawFace(face, "normal");
        }, 450);
    }
});

function release() {
    clearTimeout(holdTimer);
    if (pressed && canPlay()) drawFace(face, "normal");
    pressed = false;
}

window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);

boardElement.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" &&
        (Math.abs(event.movementX) > 8 || Math.abs(event.movementY) > 8)) {
        clearTimeout(holdTimer);
    }
});

boardElement.addEventListener("auxclick", event => {
    if (event.button !== 1) return;
    event.preventDefault();
    const index = cellIndex(event);
    if (index >= 0) chord(index);
});

boardElement.addEventListener("focusin", event => {
    const index = cellIndex(event);
    if (index < 0 || index === focused) return;
    cells[focused].tabIndex = -1;
    focused = index;
    cells[focused].tabIndex = 0;
});

boardElement.addEventListener("keydown", event => {
    const index = cellIndex(event);
    if (index < 0) return;

    const cols = currentMode().cols;
    let next = index;

    switch (event.key) {
        case "ArrowLeft":
            if (index % cols > 0) next--;
            break;
        case "ArrowRight":
            if (index % cols < cols - 1) next++;
            break;
        case "ArrowUp":
            if (index >= cols) next -= cols;
            break;
        case "ArrowDown":
            if (index + cols < cells.length) next += cols;
            break;
        case "f":
        case "F":
            event.preventDefault();
            mark(index);
            return;
        case "Enter":
        case " ":
            event.preventDefault();
            clickCell(index);
            return;
        default:
            return;
    }

    event.preventDefault();
    cells[next].focus();
});

face.addEventListener("click", () => newGame());
document.getElementById("new").addEventListener("click", () => newGame());

modeButtons.forEach(button => {
    button.addEventListener("click", () => newGame(Number(button.dataset.mode)));
});

document.addEventListener("keydown", event => {
    if (event.key === "F2") {
        event.preventDefault();
        newGame();
    } else if (event.key === "Escape") {
        menu.open = false;
    }
});

document.addEventListener("pointerdown", event => {
    if (!menu.contains(event.target)) menu.open = false;
});

newGame();
