export class GridNode {
    constructor(x, y, radius = 2) {
        this.x = x;
        this.y = y;
        this.radius = radius;
    }

    draw(ctx, color = "#536b7d") {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(
            this.x,
            this.y,
            this.radius,
            0,
            Math.PI * 2
        );
        ctx.fill();
    }
}