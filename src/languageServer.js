const vscode = require('vscode');
const {
    LanguageClient,
    TransportKind,
    ErrorAction,
    CloseAction,
    State
} = require('vscode-languageclient/node');
const { expandVariables } = require('./build');

/** Starts `tqc lsp`: the language server of the compiler, that reports the errors of the project. */
class LanguageServer {

    output = undefined;
    err = undefined;
    trace = undefined;
    client;

    statuses = new Map();
    serverError = undefined;

    /** @param {import('./buildFileSelection').BuildFileSelection} buildFiles */
    constructor(buildFiles) {
        this.buildFiles = buildFiles;
        this.output = vscode.window.createOutputChannel("tq - language server", { log: true });
        this.err = vscode.window.createOutputChannel("tq - language server - err", { log: true });
        this.trace = vscode.window.createOutputChannel("tq - language server (trace)");

        this.status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
        this.status.command = 'tq.showServerOutput';
    }

    /** The status bar item and the command that opens the log. */
    register(context) {
        context.subscriptions.push(
            this.status,
            vscode.commands.registerCommand('tq.showServerOutput', () => this.output.show(true)),
            vscode.window.onDidChangeActiveTextEditor(() => this.updateStatus())
        );
    }

    /** Shows how the project of the file in the editor is: analysed, something to look at, or the server not running. */
    updateStatus() {
        const editor = vscode.window.activeTextEditor;
        if (!editor || editor.document.languageId !== 'tq') {
            this.status.hide();
            return;
        }

        const state = this.serverError
            ? { level: 'error', message: this.serverError }
            : this.statuses.get(editor.document.uri.toString());

        switch (state?.level) {
            case 'ok':
                this.status.text = '$(check) tq';
                this.status.tooltip = 'tq language server: the project of this file is analysed';
                this.status.backgroundColor = undefined;
            break;
            case 'warning':
                this.status.text = '$(warning) tq';
                this.status.tooltip = state.message;
                this.status.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
            break;
            case 'error':
                this.status.text = '$(error) tq';
                this.status.tooltip = state.message;
                this.status.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
            break;
            default:
                this.status.text = '$(sync) tq';
                this.status.tooltip = 'tq language server: waiting for the analysis';
                this.status.backgroundColor = undefined;
        }
        this.status.show();
    }

    async startLanguageServer(context) {
        const config = vscode.workspace.getConfiguration('tq.server');
        // What the user chose in the status bar comes before the setting.
        const buildFile = this.buildFiles.current() ?? expandVariables(config.get('buildFile'), vscode.workspace.workspaceFolders?.[0]?.uri.fsPath);

        const args = [...config.get('args', []), 'lsp'];
        if (buildFile) args.push(`--build-file=${buildFile}`);

        const executable = {
            command: config.get('command', 'tqc'),
            args,
            transport: TransportKind.stdio
        };

        this.client = new LanguageClient(
            'tq',
            'tq Language Server',
            {
                run: executable,
                debug: executable
            },
            {
                documentSelector: [
                    { scheme: 'file', language: 'tq' }
                ],

                outputChannel: this.output,
                traceOutputChannel: this.trace,

                errorHandler: {
                    error: (error, message, count) => {
                        this.err.error('[LSP ERROR]');
                        this.err.error(error.stack ?? String(error));
                        this.err.error(JSON.stringify(message));
                        this.err.error(`Count: ${count}`);

                        return { action: ErrorAction.Continue };
                    },

                    closed: () => {
                        this.err.error('[LSP CLOSED]');
                        this.err.show();

                        return { action: CloseAction.DoNotRestart };
                    }
                }
            }
        );

        this.client.onDidChangeState(({ oldState, newState }) => {
            this.output.info(`[State] ${State[oldState]} -> ${State[newState]}`);

            if (newState === State.Stopped) {
                this.err.error('Language client stopped.');
                this.err.show();
            }
        });

        this.statuses.clear();
        this.serverError = undefined;
        this.client.onNotification('tq/status', status => {
            this.statuses.set(vscode.Uri.parse(status.uri).toString(), status);
            this.updateStatus();
        });

        try {
            await this.client.start();
            this.output.info("Language server initialized");
        }
        catch (err) {
            this.client = undefined;
            const message =
                `Could not start the tq language server ('${executable.command} ${args.join(' ')}'): ${err.message}. ` +
                `Set 'tq.server.command' (and 'tq.server.args') to the compiler.`;
            this.output.error(message);

            this.serverError = message;
            vscode.window.showErrorMessage(message, 'Open settings').then(choice => {
                if (choice) vscode.commands.executeCommand('workbench.action.openSettings', 'tq.server');
            });
        }
        this.updateStatus();
    }

    async stop() {
        if (!this.client) return;
        await this.client.stop();
        this.client = undefined;
    }

    async restart(context) {
        await this.stop();
        await this.startLanguageServer(context);
    }
}

module.exports = {
    LanguageServer,
};
