
export function calculateArea(points) {
    if (points.length < 3) return 0;

    let sum = 0;

    for (let i = 0; i < points.length; i++) {
        const next = points[(i + 1) % points.length];

        sum +=
            points[i].x * next.y -
            next.x * points[i].y;
    }

    return Math.abs(sum) / 2;
}
