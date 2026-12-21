
export class OrbitalArm {
    constructor(centerX, centerY, length, angle, speed = 0.001) {
        this.centerX = centerX;
        this.centerY = centerY;
        this.length = length;
        this.angle = angle;
        this.speed = speed;
        this.width = 5;
    }

    update(deltaTime) {
        this.angle += this.speed * deltaTime;
    }

    getEndPoint() {
        return {
            x: this.centerX + Math.cos(this.angle) * this.length,
            y: this.centerY + Math.sin(this.angle) * this.length
        };
    }

    draw(ctx) {
        const end = this.getEndPoint();

        ctx.save();

        ctx.shadowColor = "#d7ad65";
        ctx.shadowBlur = 12;
        ctx.strokeStyle = "#d7ad65";
        ctx.lineWidth = this.width;
        ctx.lineCap = "round";

        ctx.beginPath();
        ctx.moveTo(this.centerX, this.centerY);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "#74d5d0";
        ctx.beginPath();
        ctx.arc(end.x, end.y, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    collidesWith(point, radius = 10) {
        const end = this.getEndPoint();

        const dx = end.x - this.centerX;
        const dy = end.y - this.centerY;

        const lengthSquared = dx * dx + dy * dy;

        let t = 0;

        if (lengthSquared > 0) {
            t = (
                (point.x - this.centerX) * dx +
                (point.y - this.centerY) * dy
            ) / lengthSquared;
        }

        t = Math.max(0, Math.min(1, t));

        const nearestX = this.centerX + t * dx;
        const nearestY = this.centerY + t * dy;

        const distance = Math.hypot(
            point.x - nearestX,
            point.y - nearestY
        );

        return distance <= radius + this.width / 2;
    }
}
