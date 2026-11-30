"use strict";

const flagIcon = `
    <svg viewBox="0 0 16 16" aria-hidden="true">
    <path fill="#000" d="M7 2h1v9h1v1h3v2H3v-2h4v-1H6V9h1z"/>
    <path fill="#f00" d="M7 2H5v1H3v1H2v1h2v1h2v1h1z"/>
    </svg>
`;
const mineIcon = `
    <svg viewBox="0 0 16 16" aria-hidden="true">
    <path fill="#000" d="M7 1h2v3h2V2h1v1h-1v2h1v2h3v2h-3v2h-1v2h1v1h-1v-2H9v3H7v-3H5v2H4v-1h1v-2H4V9H1V7h3V5h1V3H4V2h1v2h2z"/>
    <path fill="#fff" d="M5 5h2v2H5z"/>
    </svg>
`;
const wrongIcon = `
    <svg viewBox="0 0 16 16" aria-hidden="true">
    <path stroke="#000" stroke-width="1.5" d="M8 2v11M2 8h12M4 4l8 8m0-8-8 8"/>
    <circle cx="8" cy="8" r="4" fill="#000"/>
    <path stroke="red" stroke-width="2" d="M2 2l12 12M14 2 2 14"/>
    </svg>
`;

const segments = [
    [2, 1, 10, 1, 12, 3, 10, 4, 2, 4, 0, 3],
    [10, 5, 12, 3, 12, 10, 10, 12, 9, 10, 9, 6],
    [10, 13, 12, 11, 12, 19, 10, 21, 9, 19, 9, 14],
    [2, 20, 10, 20, 12, 22, 10, 24, 2, 24, 0, 22],
    [0, 13, 2, 11, 3, 14, 3, 19, 2, 21, 0, 19],
    [0, 5, 2, 3, 3, 6, 3, 10, 2, 12, 0, 10],
    [2, 11, 10, 11, 12, 12, 10, 13, 2, 13, 0, 12]
];
const digits = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"];

function drawNumber(element, number) {
    const value = number < 0
        ? "-" + String(Math.min(99, -number)).padStart(2, "0")
        : String(Math.min(999, number)).padStart(3, "0");

    if (element.dataset.value === value) return;
    element.dataset.value = value;

    let html = "";
    for (const digit of value) {
        html += '<svg viewBox="0 0 13 25" aria-hidden="true">';
        segments.forEach((segment, i) => {
            const active = digit === "-" ? i === 6
                : digits[Number(digit)].includes("abcdefg"[i]);
            const color = active ? "#ff180f" : "#350400";
            const points = [];
            for (let j = 0; j < segment.length; j += 2) {
                points.push(segment[j] + "," + segment[j + 1]);
            }
            html += '<polygon points="' + points.join(" ") + '" fill="' + color + '"/>';
        });
        html += "</svg>";
    }

    element.innerHTML = html;
    element.setAttribute("aria-label", String(number));
}

const faces = {
  normal:'<path d="M8 10h2v3H8zm8 0h2v3h-2z" fill="#000"/><path d="M7 16v1l2 2h8l2-2v-1" fill="none" stroke="#000" stroke-width="1.5"/>',
  press:'<path d="M8 10h2v3H8zm8 0h2v3h-2z" fill="#000"/><circle cx="13" cy="17" r="2.5" fill="#000"/>',
  lost:'<path d="m7 9 4 4m0-4-4 4m8-4 4 4m0-4-4 4M8 19l2-2h6l2 2" fill="none" stroke="#000" stroke-width="1.5"/>',
  won:'<path d="M5 9h16v2h-2v4h-5v-3h-2v3H7v-4H5z" fill="#000"/><path d="m8 17 2 2h6l2-2" stroke="#000" stroke-width="1.5" fill="none"/>'
};

function drawFace(element, state) {
    element.dataset.face = state;
    element.innerHTML = '<svg viewBox="0 0 26 26" aria-hidden="true">'
        + '<circle cx="13" cy="13" r="10.5" fill="#ffeb00" stroke="#000" stroke-width="1.3"/>'
        + faces[state] + "</svg>";
}
