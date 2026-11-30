const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const STATE_KEY = 'tq.buildFiles';
const BUILD_FILE = /^build(\..+)?\.toml$/;

/**
 * The build file the user chose for the project of a folder, among the `build.toml` and `build.*.toml` in it. It is kept for the
 * workspace (not in a file of the project), and the status bar shows it and lets it be changed. It is used by the language
 * server and by the build before debugging, in place of the setting 'tq.server.buildFile'.
 */
class BuildFileSelection {

    /** @param {vscode.ExtensionContext} context */
    constructor(context) {
        this.state = context.workspaceState;

        this.changed = new vscode.EventEmitter();
        /** Fires with the folder whose build file was chosen. */
        this.onDidChange = this.changed.event;

        this.status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 99);
        this.status.command = 'tq.selectBuildFile';
    }

    /** @param {vscode.ExtensionContext} context */
    register(context) {
        context.subscriptions.push(
            this.status,
            this.changed,
            vscode.commands.registerCommand('tq.selectBuildFile', () => this.select()),
            vscode.window.onDidChangeActiveTextEditor(() => this.update()),
            vscode.workspace.onDidChangeWorkspaceFolders(() => this.update()),
        );
        this.update();
    }

    /** The folder the project is in: the first one of the workspace. */
    folder() {
        return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    }

    /** The `build.toml` and `build.*.toml` in a folder (full paths), by name. */
    list(folder) {
        if (!folder) return [];
        try {
            return fs.readdirSync(folder, { withFileTypes: true })
                .filter(entry => entry.isFile() && BUILD_FILE.test(entry.name))
                .map(entry => path.join(folder, entry.name))
                .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
        }
        catch { return []; }
    }

    /**
     * The build file chosen for a folder; undefined when none was, or when the one chosen is gone.
     * @returns {string | undefined}
     */
    current(folder = this.folder()) {
        const chosen = folder ? this.state.get(STATE_KEY, {})[folder] : undefined;
        return chosen && fs.existsSync(chosen) ? chosen : undefined;
    }

    async choose(folder, file) {
        const all = { ...this.state.get(STATE_KEY, {}) };
        if (file) all[folder] = file; else delete all[folder];
        await this.state.update(STATE_KEY, all);

        this.update();
        this.changed.fire(folder);
    }

    async select() {
        const folder = this.folder();
        if (!folder) {
            vscode.window.showInformationMessage('Open a folder to choose its build file.');
            return;
        }

        const files = this.list(folder);
        const current = this.current(folder);
        const automatic = {
            label: '$(sync) Automatic',
            description: 'the setting \'tq.server.buildFile\', or the nearest build.toml',
        };
        const picked = await vscode.window.showQuickPick([
            automatic,
            ...files.map(file => ({ label: path.basename(file), description: file === current ? 'in use' : '', file })),
        ], { title: 'tq: build file', placeHolder: 'The build file of the project' });

        if (picked) await this.choose(folder, picked.file);
    }

    /** Shows the build file in the status bar of a tq file, when there is a choice to make or one was made. */
    update() {
        const folder = this.folder();
        const editor = vscode.window.activeTextEditor;
        const files = this.list(folder);
        const current = this.current(folder);

        if (editor?.document.languageId !== 'tq' || (files.length < 2 && !current)) {
            this.status.hide();
            return;
        }

        this.status.text = `$(file-code) ${current ? path.basename(current) : 'build: auto'}`;
        this.status.tooltip = current
            ? `tq build file: ${current}\nClick to choose another.`
            : 'tq build file: chosen automatically. Click to choose one.';
        this.status.show();
    }
}

module.exports = { BuildFileSelection };
