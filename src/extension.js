const vscode = require('vscode');
const { TokenProvider, legend } = require('./tokensProvider');
const { FoldingProvider } = require("./foldingProvider");
const { DecorationManager } = require("./decorationsProvider");
const { LanguageServer } = require('./languageServer');
const { registerDebugging } = require('./debug');
const { BuildFileSelection } = require('./buildFileSelection');

/** @type {LanguageServer | undefined} */
let languageServer;

function activate(context) {
    const selector = { language: 'tq', scheme: 'file' };

    const tokenProvider = new TokenProvider();
    const foldingProvider = new FoldingProvider();
    const decorationManager = new DecorationManager();
    const buildFiles = new BuildFileSelection(context);
    languageServer = new LanguageServer(buildFiles);

    const updateDecorations = () => {
        var editor = vscode.window.activeTextEditor;

        decorationManager.updateDecorations(editor);
    };

    buildFiles.register(context);
    registerDebugging(context, buildFiles);
    languageServer.register(context);
    languageServer.startLanguageServer(context);

    context.subscriptions.push(
        vscode.languages.registerDocumentSemanticTokensProvider(selector, tokenProvider, legend),
        vscode.languages.registerFoldingRangeProvider(selector, foldingProvider),
        vscode.window.onDidChangeTextEditorVisibleRanges(updateDecorations),
        vscode.window.onDidChangeActiveTextEditor(updateDecorations),

        buildFiles.onDidChange(() => languageServer.restart(context)),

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
