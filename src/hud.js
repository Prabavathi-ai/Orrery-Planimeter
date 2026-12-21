
export class GameHUD {
    constructor(elements = {}) {
        this.elements = elements;
    }

    updateText(elementName, value) {
        const element = this.elements[elementName];

        if (element) {
            element.textContent = value;
        }
    }

    updateHTML(elementName, value) {
        const element = this.elements[elementName];

        if (element) {
            element.innerHTML = value;
        }
    }

    updateStyle(elementName, property, value) {
        const element = this.elements[elementName];

        if (element) {
            element.style[property] = value;
        }
    }

    updateProgress(elementName, percentage) {
        const element = this.elements[elementName];

        if (element) {
            const safeValue = Math.max(
                0,
                Math.min(100, percentage)
            );

            if (element) {
                element.style.width = `${safeValue}%`;
            }
        }
    }

    show(elementName) {
        const element = this.elements[elementName];

        if (element) {
            element.style.display = "";
        }
    }

    hide(elementName) {
        const element = this.elements[elementName];

        if (element) {
            element.style.display = "none";
        }
    }
}
