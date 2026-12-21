
import { OrbitalArm } from "./arm.js";
import { levels } from "./levels.js";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

const levels = [
    { name: "First Orbit", description: "Learn to trace a closed territory.", target: 12, time: 90, cols: 10, rows: 7, arms: 0 },
    { name: "Twin Meridian", description: "Navigate around the first orbital arm.", target: 18, time: 85, cols: 11, rows: 8, arms: 1 },
    { name: "Retrograde Drift", description: "Avoid moving orbital obstacles.", target: 24, time: 80, cols: 12, rows: 8, arms: 2 },
    { name: "Split Celestial Lanes", description: "Trace a larger territory with precision.", target: 30, time: 75, cols: 13, rows: 9, arms: 2 },
    { name: "The Grand Orrery", description: "Complete the final precision challenge.", target: 36, time: 70, cols: 14, rows: 9, arms: 3 }
];

let levelIndex = 0;
let points = [];
let running = false;
let paused = false;
let completed = false;
let remaining = 90;
let stability = 100;
let timerId = null;
let soundEnabled = true;
let audioContext = null;
let orbitalArms = [];
let lastFrameTime = performance.now();
let collisionCooldown = 0;

const margin = { x: 75, y: 65 };
let cellSize = 48;

// RESPONSIVE GRID CALCULATION

function calculateGridSize() {
    const level = currentLevel();

    const availableWidth = canvas.width - margin.x * 2;
    const availableHeight = canvas.height - margin.y * 2;

    cellSize = Math.max(
        1,
        Math.min(
            48,
            availableWidth / level.cols,
            availableHeight / level.rows
        )
    );
}

function currentLevel() {
    return levels[levelIndex];
}

function calculateArea(list) {
    if (list.length < 3) return 0;

    let sum = 0;

    for (let i = 0; i < list.length; i++) {
        const next = list[(i + 1) % list.length];
        sum += list[i].x * next.y - next.x * list[i].y;
    }

    return Math.abs(sum) / 2;
}

function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => toast.classList.remove("show"), 1800);
}

function playTone(frequency = 500) {
    if (!soundEnabled) return;

    try {
        audioContext ||= new (window.AudioContext || window.webkitAudioContext)();

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.frequency.value = frequency;
        oscillator.type = "sine";

        gain.gain.setValueAtTime(0.08, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + 0.15
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.15);
    } catch (error) {
        console.warn("Audio unavailable:", error);
    }
}

function getGridPosition(point) {
    return {
        x: margin.x + point.x * cellSize,
        y: margin.y + point.y * cellSize
    };
}

// ORBITAL ARMS

function createOrbitalArms() {
    const level = currentLevel();
    orbitalArms = [];

    const centerX = margin.x + level.cols * cellSize / 2;
    const centerY = margin.y + level.rows * cellSize / 2;

    for (let i = 0; i < level.arms; i++) {
        orbitalArms.push(
            new OrbitalArm(
                centerX,
                centerY,
                Math.min(100 + i * 25, cellSize * 2.5),
                i * 1.8,
                (i % 2 === 0 ? 1 : -1) * 0.0008
            )
        );
    }
}

function checkOrbitalCollision(point) {
    if (collisionCooldown > 0) return false;

    const position = getGridPosition(point);

    const collision = orbitalArms.some(arm =>
        arm.collidesWith(position, 12)
    );

    if (collision) {
        stability = Math.max(0, stability - 20);
        collisionCooldown = 700;

        updateHUD();
        showToast("Orbital collision! Stability reduced.");
        playTone(180);

        if (stability <= 0) loseMission();

        return true;
    }

    return false;
}

// POLYGON INTERSECTION

function orientation(p, q, r) {
    return (
        (q.y - p.y) * (r.x - q.x) -
        (q.x - p.x) * (r.y - q.y)
    );
}

function onSegment(p, q, r) {
    return (
        q.x <= Math.max(p.x, r.x) &&
        q.x >= Math.min(p.x, r.x) &&
        q.y <= Math.max(p.y, r.y) &&
        q.y >= Math.min(p.y, r.y)
    );
}

function segmentsIntersect(a, b, c, d) {
    const o1 = orientation(a, b, c);
    const o2 = orientation(a, b, d);
    const o3 = orientation(c, d, a);
    const o4 = orientation(c, d, b);

    if (
        ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) &&
        ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))
    ) {
        return true;
    }

    if (o1 === 0 && onSegment(a, c, b)) return true;
    if (o2 === 0 && onSegment(a, d, b)) return true;
    if (o3 === 0 && onSegment(c, a, d)) return true;
    if (o4 === 0 && onSegment(c, b, d)) return true;

    return false;
}

function wouldCreateIntersection(newPoint) {
    if (points.length < 2) return false;

    const previous = points[points.length - 1];

    for (let i = 0; i < points.length - 2; i++) {
        if (
            segmentsIntersect(
                previous,
                newPoint,
                points[i],
                points[i + 1]
            )
        ) {
            return true;
        }
    }

    return false;
}

// DRAW GRID

function drawGrid() {
    const level = currentLevel();

    calculateGridSize();

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const gradient = ctx.createLinearGradient(
        0, 0, canvas.width, canvas.height
    );

    gradient.addColorStop(0, "#0b1622");
    gradient.addColorStop(1, "#080f19");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(115, 151, 177, 0.17)";
    ctx.lineWidth = 1;

    // Vertical lines

    for (let x = 0; x <= level.cols; x++) {
        const px = margin.x + x * cellSize;

        ctx.beginPath();
        ctx.moveTo(px, margin.y);
        ctx.lineTo(px, margin.y + level.rows * cellSize);
        ctx.stroke();
    }

    // Horizontal lines

    for (let y = 0; y <= level.rows; y++) {
        const py = margin.y + y * cellSize;

        ctx.beginPath();
        ctx.moveTo(margin.x, py);
        ctx.lineTo(margin.x + level.cols * cellSize, py);
        ctx.stroke();
    }

    // Grid points

    for (let x = 0; x <= level.cols; x++) {
        for (let y = 0; y <= level.rows; y++) {
            const p = getGridPosition({ x, y });

            ctx.fillStyle = "#536b7d";
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    orbitalArms.forEach(arm => arm.draw(ctx));

    drawTrace();
}

// DRAW TRACE

function drawTrace() {
    if (!points.length) return;

    ctx.beginPath();

    points.forEach((point, index) => {
        const p = getGridPosition(point);

        if (index === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
    });

    ctx.strokeStyle = "#74d5d0";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.stroke();

    points.forEach((point, index) => {
        const p = getGridPosition(point);

        ctx.beginPath();
        ctx.arc(p.x, p.y, index === 0 ? 7 : 5, 0, Math.PI * 2);

        ctx.fillStyle = index === 0 ? "#f1d49a" : "#74d5d0";
        ctx.fill();

        ctx.strokeStyle = "#09121d";
        ctx.lineWidth = 2;
        ctx.stroke();
    });

    if (points.length >= 3) {
        const area = calculateArea(points);

        ctx.fillStyle = "rgba(116, 213, 208, 0.10)";
        ctx.beginPath();

        points.forEach((point, index) => {
            const p = getGridPosition(point);

            if (index === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
        });

        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#f1d49a";
        ctx.font = "14px Manrope";
        ctx.fillText(`Area: ${area} u²`, margin.x, 30);
    }
}

// HUD

function updateHUD() {
    const level = currentLevel();
    const area = calculateArea(points);
    const difference = Math.abs(level.target - area);

    $("currentArea").textContent = `${area} u²`;
    $("targetArea").textContent = `${level.target} u²`;
    $("timer").textContent = `${remaining}s`;
    $("stability").textContent = `${stability}%`;

    $("pointCount").textContent = points.length;

    $("areaDifference").textContent =
        points.length >= 3 ? `${difference} u²` : "—";

    $("traceStatus").textContent =
        points.length >= 3 ? "TRACING" : "WAITING";

    $("accuracyMeter").style.width =
        `${Math.max(0, 100 - (difference / level.target) * 100)}%`;

    $("levelNumber").textContent =
        String(levelIndex + 1).padStart(2, "0");

    $("levelName").textContent = level.name;
    $("levelDescription").textContent = level.description;

    $("missionTitle").textContent = `Map the ${level.name}`;
    $("sideTarget").textContent = `${level.target} u²`;
    $("sideTime").textContent = `${level.time} sec`;

    $("progressFill").style.width =
        `${((levelIndex + 1) / levels.length) * 100}%`;

    $("objectiveText").textContent =
        `Create a closed polygon with an exact area of ${level.target} square units.`;

    updateLevelList();
}

function updateLevelList() {
    const list = $("levelList");
    if (!list) return;

    list.innerHTML = "";

    levels.forEach((level, index) => {
        const item = document.createElement("div");

        item.className = "level-item";

        if (index === levelIndex) item.classList.add("active");
        if (index > levelIndex) item.classList.add("locked");

        item.innerHTML = `
            <span class="level-index">
                ${String(index + 1).padStart(2, "0")}
            </span>
            <span>${level.name}</span>
            ${index < levelIndex ? '<span class="level-check">✓</span>' : ""}
        `;

        list.appendChild(item);
    });
}

// OVERLAY

function showOverlay(eyebrow, title, message, buttonText) {
    $("overlayEyebrow").textContent = eyebrow;
    $("overlayTitle").textContent = title;
    $("overlayText").textContent = message;
    $("overlayBtn").textContent = buttonText;

    $("overlay").classList.remove("hidden");
}

// TIMER

function startTimer() {
    clearInterval(timerId);

    timerId = setInterval(() => {
        if (!running || paused) return;

        remaining--;
        $("timer").textContent = `${remaining}s`;

        if (remaining <= 0) loseMission();
    }, 1000);
}

// START MISSION

function startMission() {
    clearInterval(timerId);

    points = [];
    remaining = currentLevel().time;
    stability = 100;

    running = true;
    paused = false;
    completed = false;

    collisionCooldown = 0;

    calculateGridSize();
    createOrbitalArms();

    $("overlay").classList.add("hidden");
    $("pauseBtn").textContent = "Ⅱ";

    updateHUD();
    drawGrid();

    startTimer();
    playTone(600);

    showToast("Mission started. Select grid points.");
}

function restartMission() {
    startMission();
    showToast("Mission restarted.");
}

// FAILURE

function loseMission() {
    if (!running) return;

    running = false;
    clearInterval(timerId);

    showOverlay(
        "MISSION FAILED",
        "Simulation unsuccessful.",
        "Your time or stability has run out. Try the mission again.",
        "RETRY MISSION ↻"
    );
}

// SUCCESS

function winMission() {
    running = false;
    completed = true;

    clearInterval(timerId);
    playTone(800);

    if (levelIndex === levels.length - 1) {
        showOverlay(
            "ALL MISSIONS COMPLETE",
            "The Orrery is aligned!",
            "Congratulations! You completed all five missions.",
            "PLAY AGAIN ↻"
        );
    } else {
        showOverlay(
            "MISSION COMPLETE",
            "Perfect alignment!",
            `You successfully enclosed ${currentLevel().target} square units.`,
            "NEXT MISSION →"
        );
    }
}

// CLOSE POLYGON

function closeShape() {
    if (!running || paused) return;

    if (points.length < 3) {
        showToast("Add at least 3 points first.");
        return;
    }

    const first = points[0];
    const last = points[points.length - 1];

    for (let i = 1; i < points.length - 2; i++) {
        if (
            segmentsIntersect(
                last,
                first,
                points[i],
                points[i + 1]
            )
        ) {
            showToast("Polygon cannot cross itself!");
            return;
        }
    }

    const area = calculateArea(points);

    if (area === currentLevel().target) {
        winMission();
    } else {
        stability = Math.max(0, stability - 15);

        updateHUD();

        showToast(
            `Area is ${area} u². Target is ${currentLevel().target} u².`
        );

        playTone(250);

        if (stability <= 0) loseMission();
    }
}

// NEAREST GRID POINT

function getNearestGridPoint(mouseX, mouseY) {
    const level = currentLevel();

    let nearest = null;
    let minDistance = Infinity;

    for (let x = 0; x <= level.cols; x++) {
        for (let y = 0; y <= level.rows; y++) {
            const p = getGridPosition({ x, y });

            const distance = Math.hypot(
                mouseX - p.x,
                mouseY - p.y
            );

            if (distance < minDistance) {
                minDistance = distance;
                nearest = { x, y };
            }
        }
    }

    return minDistance <= Math.max(14, cellSize * 0.45)
        ? nearest
        : null;
}

// CANVAS CLICK

canvas.addEventListener("click", (event) => {
    if (!running || paused) return;

    const rect = canvas.getBoundingClientRect();

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const mouseX = (event.clientX - rect.left) * scaleX;
    const mouseY = (event.clientY - rect.top) * scaleY;

    const point = getNearestGridPoint(mouseX, mouseY);

    if (!point) {
        showToast("Select a grid point.");
        return;
    }

    if (
        points.length >= 3 &&
        point.x === points[0].x &&
        point.y === points[0].y
    ) {
        closeShape();
        return;
    }

    const alreadyUsed = points.some(
        p => p.x === point.x && p.y === point.y
    );

    if (alreadyUsed) {
        showToast("That point is already selected.");
        return;
    }

    if (checkOrbitalCollision(point)) return;

    if (wouldCreateIntersection(point)) {
        showToast("Lines cannot cross each other!");
        playTone(180);
        return;
    }

    points.push(point);

    updateHUD();
    drawGrid();
    playTone(450);
});

// UNDO

function undoPoint() {
    if (!running || paused || points.length === 0) return;

    points.pop();

    updateHUD();
    drawGrid();
}

// CLEAR

function clearTrace() {
    if (!running || paused) return;

    points = [];

    updateHUD();
    drawGrid();

    showToast("Trace cleared.");
}

// PAUSE

function togglePause() {
    if (!running) return;

    paused = !paused;

    $("pauseBtn").textContent = paused ? "▶" : "Ⅱ";

    if (paused) {
        showOverlay(
            "SIMULATION PAUSED",
            "Take a moment.",
            "Resume when you are ready.",
            "RESUME ▶"
        );
    } else {
        $("overlay").classList.add("hidden");
    }
}

// BUTTON EVENTS

$("overlayBtn").addEventListener("click", () => {
    if (completed && levelIndex < levels.length - 1) {
        levelIndex++;
        startMission();
        return;
    }

    if (completed && levelIndex === levels.length - 1) {
        levelIndex = 0;
        startMission();
        return;
    }

    if (paused) {
        paused = false;
        $("pauseBtn").textContent = "Ⅱ";
        $("overlay").classList.add("hidden");
        return;
    }

    startMission();
});

$("undoBtn").addEventListener("click", undoPoint);
$("clearBtn").addEventListener("click", clearTrace);
$("restartBtn").addEventListener("click", restartMission);
$("pauseBtn").addEventListener("click", togglePause);

$("soundBtn").addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    $("soundBtn").textContent = soundEnabled ? "♫" : "♪";

    showToast(soundEnabled ? "Sound enabled." : "Sound muted.");
});

// KEYBOARD CONTROLS

document.addEventListener("keydown", (event) => {
    if (event.key === "Enter") closeShape();

    if (event.key === "Backspace") {
        event.preventDefault();
        undoPoint();
    }

    if (event.key.toLowerCase() === "p") {
        togglePause();
    }
});

// ANIMATION

function animate() {
    const now = performance.now();

    const deltaTime = Math.min(now - lastFrameTime, 50);
    lastFrameTime = now;

    if (running && !paused) {
        collisionCooldown = Math.max(0, collisionCooldown - deltaTime);

        orbitalArms.forEach(arm => arm.update(deltaTime));

        drawGrid();

        const angle = Math.floor((now / 20) % 360);
        $("rotationValue").textContent = `${angle}°`;
    }

    requestAnimationFrame(animate);
}

// INITIALISE

function initialiseGame() {
    calculateGridSize();
    updateHUD();
    drawGrid();

    showOverlay(
        "MISSION BRIEFING",
        "Align the celestial rails.",
        "Trace a closed shape on the grid and match the target area.",
        "BEGIN MISSION ↗"
    );

    animate();
}

initialiseGame();
