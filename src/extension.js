const vscode = require('vscode');
const { LanguageClient } = require('vscode-languageclient/node');
const { TokenProvider, legend } = require('./tokensProvider');
const { FoldingProvider } = require("./foldingProvider");
const { DecorationManager } = require("./decorationsProvider");
const { LanguageServer } = require('./languageServer');

/** @type {LanguageClient | undefined} */

function activate(context) {
    const selector = { language: 'tq', scheme: 'file' };

    const tokenProvider = new TokenProvider();
    const foldingProvider = new FoldingProvider();
    const decorationManager = new DecorationManager();
    const languageServer = new LanguageServer();

    const updateDecorations = () => {
        var editor = vscode.window.activeTextEditor;

        decorationManager.updateDecorations(editor);
    };

    context.subscriptions.push(
        vscode.languages.registerDocumentSemanticTokensProvider(selector, tokenProvider, legend),
        vscode.languages.registerFoldingRangeProvider(selector, foldingProvider),
        vscode.window.onDidChangeTextEditorVisibleRanges(updateDecorations),
        vscode.window.onDidChangeActiveTextEditor(updateDecorations),

        vscode.workspace.onDidChangeConfiguration(async event => {
            if (!event.affectsConfiguration('tq.server')) return;
            await languageServer.restart(context);
        })
    );
}

async function deactivate() {
    if (languageServer) await languageServer.stop();
}

module.exports = { activate, deactivate };
