
export class GameInput {
    constructor(canvas, options = {}) {
        this.canvas = canvas;

        this.onPointSelect = options.onPointSelect || (() => {});
        this.onUndo = options.onUndo || (() => {});
        this.onClear = options.onClear || (() => {});

        this.handleCanvasClick = this.handleCanvasClick.bind(this);

        this.canvas.addEventListener(
            "click",
            this.handleCanvasClick
        );
    }

    handleCanvasClick(event) {
        const rect = this.canvas.getBoundingClientRect();

        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;

        const point = {
            x: (event.clientX - rect.left) * scaleX,
            y: (event.clientY - rect.top) * scaleY
        };

        this.onPointSelect(point);
    }

    undo() {
        this.onUndo();
    }

    clear() {
        this.onClear();
    }

    destroy() {
        this.canvas.removeEventListener(
            "click",
            this.handleCanvasClick
        );
    }
}
