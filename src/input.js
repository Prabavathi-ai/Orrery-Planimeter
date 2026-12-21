
export class GameInput {
    constructor(canvas, options = {}) {
        this.canvas = canvas;

        this.onPointSelect = options.onPointSelect || (() => {});
        this.onUndo = options.onUndo || (() => {});
        this.onClear = options.onClear || (() => {});

        this.handlePointerInput =
            this.handlePointerInput.bind(this);

        this.canvas.addEventListener(
            "pointerdown",
            this.handlePointerInput
        );
    }

    handlePointerInput(event) {
        if (event.pointerType === "touch") {
            event.preventDefault();
        }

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
            "pointerdown",
            this.handlePointerInput
        );
    }
}
