
import { OrbitalArm } from "./arm.js";
import { levels } from "./levels.js";
import { calculateArea } from "./area.js";
import { GameGrid } from "./grid.js";
import { GameInput } from "./input.js";
import { GameHUD } from "./hud.js";

// CANVAS AND GRID

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

// PERFORMANCE: Cache frequently used DOM elements
const rotationValue = $("rotationValue");
let lastDisplayedAngle = -1;

const grid = new GameGrid(canvas);
const margin = grid.margin;

let cellSize = 48;

// HUD MODULE

const hud = new GameHUD({
    currentArea: $("currentArea"),
    targetArea: $("targetArea"),
    timer: $("timer"),
    stability: $("stability"),
    pointCount: $("pointCount"),
    areaDifference: $("areaDifference"),
    traceStatus: $("traceStatus"),
    accuracyMeter: $("accuracyMeter"),
    levelNumber: $("levelNumber"),
    levelName: $("levelName"),
    levelDescription: $("levelDescription"),
    missionTitle: $("missionTitle"),
    sideTarget: $("sideTarget"),
    sideTime: $("sideTime"),
    progressFill: $("progressFill"),
    objectiveText: $("objectiveText")
});

// GAME STATE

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

// CURRENT LEVEL

function currentLevel() {
    return levels[levelIndex];
}

// GRID SIZE

function calculateGridSize() {
    grid.calculateSize(currentLevel());
    cellSize = grid.cellSize;
}

// GRID POSITION

function getGridPosition(point) {
    return grid.getPosition(point);
}

// RESPONSIVE CANVAS RESIZING

function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();

    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;

        calculateGridSize();
        createOrbitalArms();
        drawGrid();
    }
}

window.addEventListener("resize", resizeCanvas);

// NOTIFICATIONS

function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 1800);
}

// SOUND

function playTone(frequency = 500) {
    if (!soundEnabled) return;

    try {
        audioContext ||= new (
            window.AudioContext ||
            window.webkitAudioContext
        )();

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.frequency.value = frequency;
        oscillator.type = "sine";

        gain.gain.setValueAtTime(
            0.08,
            audioContext.currentTime
        );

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

// ORBITAL ARMS

function createOrbitalArms() {
    const level = currentLevel();
    orbitalArms = [];

    const centerX =
        margin.x + level.cols * cellSize / 2;

    const centerY =
        margin.y + level.rows * cellSize / 2;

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
    grid.draw(
        currentLevel(),
        orbitalArms,
        drawTrace
    );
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
        ctx.arc(
            p.x,
            p.y,
            index === 0 ? 7 : 5,
            0,
            Math.PI * 2
        );

        ctx.fillStyle =
            index === 0 ? "#f1d49a" : "#74d5d0";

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

// HUD UPDATE

function updateHUD() {
    const level = currentLevel();
    const area = calculateArea(points);
    const difference = Math.abs(level.target - area);

    hud.updateText("currentArea", `${area} u²`);
    hud.updateText("targetArea", `${level.target} u²`);
    hud.updateText("timer", `${remaining}s`);
    hud.updateText("stability", `${stability}%`);
    hud.updateText("pointCount", points.length);

    hud.updateText(
        "areaDifference",
        points.length >= 3 ? `${difference} u²` : "—"
    );

    hud.updateText(
        "traceStatus",
        points.length >= 3 ? "TRACING" : "WAITING"
    );

    hud.updateProgress(
        "accuracyMeter",
        Math.max(
            0,
            100 - (difference / level.target) * 100
        )
    );

    hud.updateText(
        "levelNumber",
        String(levelIndex + 1).padStart(2, "0")
    );

    hud.updateText("levelName", level.name);
    hud.updateText("levelDescription", level.description);
    hud.updateText("missionTitle", `Map the ${level.name}`);
    hud.updateText("sideTarget", `${level.target} u²`);
    hud.updateText("sideTime", `${level.time} sec`);

    hud.updateProgress(
        "progressFill",
        ((levelIndex + 1) / levels.length) * 100
    );

    hud.updateText(
        "objectiveText",
        `Create a closed polygon with an exact area of ${level.target} square units.`
    );

    updateLevelList();
}

function updateLevelList() {
    const list = $("levelList");
    if (!list) return;

    list.innerHTML = "";

    levels.forEach((level, index) => {
        const item = document.createElement("div");

        item.className = "level-item";

        if (index === levelIndex) {
            item.classList.add("active");
        }

        if (index > levelIndex) {
            item.classList.add("locked");
        }

        item.innerHTML = `
            <span class="level-index">
                ${String(index + 1).padStart(2, "0")}
            </span>
            <span>${level.name}</span>
            ${index < levelIndex
                ? '<span class="level-check">✓</span>'
                : ""}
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

        hud.updateText("timer", `${remaining}s`);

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

// HANDLE CANVAS INPUT

function handleCanvasInput(mouseX, mouseY) {
    if (!running || paused) return;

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
}

// INPUT MODULE

const gameInput = new GameInput(canvas, {
    onPointSelect: (position) => {
        handleCanvasInput(position.x, position.y);
    }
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

    $("soundBtn").textContent =
        soundEnabled ? "♫" : "♪";

    showToast(
        soundEnabled ? "Sound enabled." : "Sound muted."
    );
});

// KEYBOARD CONTROLS - COMMIT 17

document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    const activeTag = document.activeElement?.tagName;

    if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT"
    ) {
        return;
    }

    if (key === "enter") {
        event.preventDefault();
        closeShape();
    }

    if (key === "backspace" || key === "z") {
        event.preventDefault();
        undoPoint();
    }

    if (key === "c") {
        clearTrace();
    }

    if (key === "p") {
        togglePause();
    }
});

// ANIMATION - COMMIT 19

function animate() {
    const now = performance.now();

    const deltaTime = Math.min(now - lastFrameTime, 50);
    lastFrameTime = now;

    if (running && !paused) {
        collisionCooldown = Math.max(
            0,
            collisionCooldown - deltaTime
        );

        for (const arm of orbitalArms) {
            arm.update(deltaTime);
        }

        drawGrid();

        const angle = Math.floor((now / 20) % 360);

        if (
            rotationValue &&
            angle !== lastDisplayedAngle
        ) {
            rotationValue.textContent = `${angle}°`;
            lastDisplayedAngle = angle;
        }
    }

    requestAnimationFrame(animate);
}

// INITIALISE

function initialiseGame() {
    resizeCanvas();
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
