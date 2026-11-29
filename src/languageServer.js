const vscode = require('vscode');
const { LanguageClient, TransportKind } = require('vscode-languageclient/node');

/** Starts `tqc lsp`: the language server of the compiler, that reports the errors of the project. */
class LanguageServer {

    output = undefined;
    trace = undefined;
    /** @type {LanguageClient | undefined} */
    client;

    constructor() {
        this.output = vscode.window.createOutputChannel("tq - language server", { log: true });
        this.trace = vscode.window.createOutputChannel("tq - language server (trace)");
    }

    async startLanguageServer(context) {
        this.output.debug("Initializing language server...");

        const config = vscode.workspace.getConfiguration('tq.server');
        const buildFile = config.get('buildFile');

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
                // The messages in both directions, as the setting 'tq.trace.server' asks.
                traceOutputChannel: this.trace
            }
        );

        try {
            await this.client.start();
            this.output.info("Language server initialized");
        }
        catch (err) {
            this.client = undefined;
            this.output.error(
                `Could not start the tq language server ('${executable.command} ${args.join(' ')}'): ${err.message}. ` +
                `Set 'tq.server.command' (and 'tq.server.args') to the compiler.`
            );
        }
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
