const vscode = require('vscode');

class FoldingProvider {

    provideFoldingRanges(document, context, token) {

        let ranges = [];
        let openingBraces = [];
        let openingBrakets = [];

        for (let i = 0; i < document.lineCount; i++) {
            const line = document.lineAt(i).text.trim();

            if (line.endsWith('{')) {
                openingBraces.push(i);
            }
            else if (line === '}') {
                if (openingBraces.length > 0) {
                    const startLine = openingBraces.pop();
                    ranges.push(new vscode.FoldingRange(startLine, i, vscode.FoldingRangeKind.Region));
                }
            }
        }

        return ranges;
    }

}

module.exports = { FoldingProvider };
