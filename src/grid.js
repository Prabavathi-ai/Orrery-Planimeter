
import { GridNode } from "./node.js";

export class GameGrid {
    constructor(canvas, options = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");

        this.margin = options.margin || { x: 75, y: 65 };
        this.cellSize = 48;
    }

    calculateSize(level) {
        const availableWidth =
            this.canvas.width - this.margin.x * 2;

        const availableHeight =
            this.canvas.height - this.margin.y * 2;

        this.cellSize = Math.max(
            1,
            Math.min(
                48,
                availableWidth / level.cols,
                availableHeight / level.rows
            )
        );
    }

    getPosition(point) {
        return {
            x: this.margin.x + point.x * this.cellSize,
            y: this.margin.y + point.y * this.cellSize
        };
    }

    draw(level, orbitalArms = [], drawTrace = () => {}) {
        const ctx = this.ctx;

        ctx.clearRect(
            0, 0,
            this.canvas.width,
            this.canvas.height
        );

        const gradient = ctx.createLinearGradient(
            0, 0,
            this.canvas.width,
            this.canvas.height
        );

        gradient.addColorStop(0, "#0b1622");
        gradient.addColorStop(1, "#080f19");

        ctx.fillStyle = gradient;
        ctx.fillRect(
            0, 0,
            this.canvas.width,
            this.canvas.height
        );

        ctx.strokeStyle = "rgba(115, 151, 177, 0.17)";
        ctx.lineWidth = 1;

        // Vertical grid lines
        for (let x = 0; x <= level.cols; x++) {
            const px = this.margin.x + x * this.cellSize;

            ctx.beginPath();
            ctx.moveTo(px, this.margin.y);
            ctx.lineTo(
                px,
                this.margin.y + level.rows * this.cellSize
            );
            ctx.stroke();
        }

        // Horizontal grid lines
        for (let y = 0; y <= level.rows; y++) {
            const py = this.margin.y + y * this.cellSize;

            ctx.beginPath();
            ctx.moveTo(this.margin.x, py);
            ctx.lineTo(
                this.margin.x + level.cols * this.cellSize,
                py
            );
            ctx.stroke();
        }

        // Draw grid points using GridNode module
        for (let x = 0; x <= level.cols; x++) {
            for (let y = 0; y <= level.rows; y++) {
                const point = this.getPosition({ x, y });
                const node = new GridNode(point.x, point.y);

                node.draw(ctx);
            }
        }

        // Draw orbital arms
        orbitalArms.forEach(arm => arm.draw(ctx));

        // Draw player's trace
        drawTrace();
    }
}
