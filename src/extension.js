const vscode = require('vscode');
const { LanguageClient, TransportKind } = require('vscode-languageclient/node');
const { TokenProvider, legend } = require('./tokensProvider');
const { FoldingProvider } = require("./foldingProvider");
const { DecorationManager } = require("./decorationsProvider");

/** @type {LanguageClient | undefined} */
let client;

/** Starts `tqc lsp`: the language server of the compiler, that reports the errors of the project. */
async function startLanguageServer(context) {
    const config = vscode.workspace.getConfiguration('tq.server');
    const buildFile = config.get('buildFile');

    const args = [...config.get('args', []), 'lsp'];
    if (buildFile) args.push(`--build-file=${buildFile}`);

    const executable = { command: config.get('command', 'tqc'), args, transport: TransportKind.stdio };

    client = new LanguageClient(
        'tq',
        'tq Language Server',
        { run: executable, debug: executable },
        { documentSelector: [{ scheme: 'file', language: 'tq' }] }
    );

    try {
        await client.start();
    } catch (err) {
        client = undefined;
        vscode.window.showWarningMessage(
            `Could not start the tq language server ('${executable.command} ${args.join(' ')}'): ${err.message}. ` +
            `Set 'tq.server.command' (and 'tq.server.args') to the compiler.`
        );
    }
}

function activate(context) {
    const selector = { language: 'tq', scheme: 'file' };

    const tokenProvider = new TokenProvider();
    const foldingProvider = new FoldingProvider();
    const decorationManager = new DecorationManager();

    const updateDecorations = () => {
        var editor = vscode.window.activeTextEditor;

        decorationManager.updateDecorations(editor);
    };

    context.subscriptions.push(
        vscode.languages.registerDocumentSemanticTokensProvider(selector, tokenProvider, legend));

    context.subscriptions.push(
        vscode.languages.registerFoldingRangeProvider(selector, foldingProvider));
    
    context.subscriptions.push(vscode.window.onDidChangeTextEditorVisibleRanges(updateDecorations));
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(updateDecorations));

    startLanguageServer(context);

    // A new server command or build file only takes effect on a new server.
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(async event => {
        if (!event.affectsConfiguration('tq.server')) return;
        if (client) { await client.stop(); client = undefined; }
        startLanguageServer(context);
    }));
}

async function deactivate() {
    if (client) await client.stop();
}

module.exports = { activate, deactivate };
