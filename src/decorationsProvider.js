const vscode = require('vscode');

class DecorationManager {
    constructor() {
        this.decorationType = vscode.window.createTextEditorDecorationType({
            after: {
                contentText: '...}',
                color: '#888',
                margin: '0 10px 0 0'
            },
            textDecoration: 'none; display none;'
        });
    }

    updateDecorations(editor) {
        if (!editor) return;

        if (editor.document.languageId === 'tq') {
            this.applyDecorations(editor);
            return;
        }

        
        this.clearDecorations(editor);
    }

    applyDecorations(editor) {
        const decorations = [];
        const document = editor.document;

        for (const visibleRange of editor.visibleRanges) {
            const start = visibleRange.start.line;
            const end = Math.min(visibleRange.end.line, document.lineCount - 1);

            for (let i = start; i <= end; i++) {
                const lineText = document.lineAt(i).text.trimEnd();

                if (
                    lineText.endsWith('{') &&
                    this.isLineCollapsed(i, editor.visibleRanges)
                ) {
                    decorations.push(new vscode.Range(i, lineText.length, i, lineText.length + 4));
                }
            }
        }

        editor.setDecorations(this.decorationType, decorations);
    }
    clearDecorations(editor) {
        editor.setDecorations(this.decorationType, []);
    }

    isLineCollapsed(lineNumber, visibleRanges) {
        return !visibleRanges.some(range =>
            lineNumber + 1 >= range.start.line &&
            lineNumber + 1 <= range.end.line
        );
    }
}

module.exports = { DecorationManager };
