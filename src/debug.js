const vscode = require('vscode');
const path = require('path');
const { findBuildFile, readManifest, runCompiler } = require('./build');

/** The extensions that have the debugger of .NET (`coreclr`), which runs the assemblies the compiler makes. */
const DOTNET_DEBUGGER_EXTENSIONS = ['ms-dotnettools.csharp', 'ms-dotnettools.csdevkit'];

/**
 * F5 and Ctrl+F5 on a tq project: builds it with the compiler and then runs its root module, with the debugger of .NET (which
 * stops at the lines of the .tq files, with the .pdb the compiler writes) or in a terminal.
 */
class TqDebugConfigurationProvider {

    /** @param {import('./buildFileSelection').BuildFileSelection} buildFiles */
    constructor(buildFiles) {
        this.buildFiles = buildFiles;
        this.output = vscode.window.createOutputChannel('tq - build');
    }

    provideDebugConfigurations() {
        return [{
            type: 'tq',
            request: 'launch',
            name: 'Debug the tq program',
            buildFile: '${workspaceFolder}/build.toml',
        }];
    }

    /**
     * @param {vscode.WorkspaceFolder | undefined} folder
     * @param {vscode.DebugConfiguration} config
     */
    async resolveDebugConfiguration(folder, config) {
        // F5 with no launch.json, or with no configuration chosen: a .tq file is open, so it is its project.
        if (!config.type && !config.request && !config.name) {
            if (vscode.window.activeTextEditor?.document.languageId !== 'tq') return undefined;
            config = { type: 'tq', request: 'launch', name: 'Debug the tq program' };
        }

        const folderPath = folder?.uri.fsPath
            ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
            ?? (vscode.window.activeTextEditor ? path.dirname(vscode.window.activeTextEditor.document.uri.fsPath) : undefined);

        const buildFile = findBuildFile(folderPath, this.buildFiles.current(folderPath) || config.buildFile || vscode.workspace.getConfiguration('tq.server').get('buildFile'));
        if (!buildFile) {
            vscode.window.showErrorMessage(
                `No build.toml in '${folderPath ?? 'the workspace'}'. Set 'buildFile' in the launch configuration or 'tq.server.buildFile'.`);
            return undefined;
        }

        const noDebug = !!config.noDebug;
        if (!noDebug && !this.hasDotnetDebugger()) {
            this.offerCSharpExtension();
            return undefined;
        }

        const assembly = await this.build(buildFile, !noDebug);
        if (!assembly) return undefined;

        const cwd = config.cwd ?? path.dirname(assembly);
        // The settings are for F5 with no launch.json; a launch configuration replaces the arguments and adds to the variables.
        const run = vscode.workspace.getConfiguration('tq.run', folder?.uri);
        const args = (config.args ?? run.get('args', [])).map(String);
        const env = { ...run.get('env', {}), ...config.env };

        if (noDebug) {
            // Run without the debugger: a terminal the user can read from and close.
            const terminal = vscode.window.createTerminal({ name: 'tq', cwd, env });
            terminal.show();
            terminal.sendText(`dotnet ${quote(assembly)} ${args.map(quote).join(' ')}`.trimEnd());
            return undefined;
        }

        return {
            type: 'coreclr',
            request: 'launch',
            name: config.name,
            program: assembly,
            args,
            cwd,
            env,
            console: config.console ?? 'internalConsole',
            stopAtEntry: !!config.stopAtEntry,
            // The debug console is for the output of the program: not for the modules and threads the runtime loads and ends.
            // `logging` in the launch configuration changes it.
            logging: { moduleLoad: false, threadExit: false, processExit: false, ...config.logging },
        };
    }

    /**
     * Builds the project, showing the compiler's output; the assembly of the root module if it worked. With `debug`, the assemblies
     * are marked for debugging (`--debug`), which is what makes the debugger stop in them.
     * @returns {Promise<string | undefined>}
     */
    async build(buildFile, debug) {
        const config = vscode.workspace.getConfiguration('tq.server');
        const command = config.get('command', 'tqc');
        const args = config.get('args', []);

        let manifest;
        try { manifest = readManifest(buildFile); }
        catch (err) {
            vscode.window.showErrorMessage(`Could not read '${buildFile}': ${err.message}`);
            return undefined;
        }

        this.output.clear();
        const extraArgs = debug ? ['--debug'] : [];
        this.output.appendLine(`> ${command} ${[...args, 'build_toml', buildFile, ...extraArgs].join(' ')}`);

        const code = await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: `Building ${path.basename(buildFile)}` },
            async () => {
                try { return await runCompiler(command, args, buildFile, text => this.output.append(text), extraArgs); }
                catch (err) {
                    this.output.appendLine(`Could not run '${command}': ${err.message}`);
                    return undefined;
                }
            });

        if (code !== 0) {
            this.output.show(true);
            vscode.window.showErrorMessage(
                code === undefined
                    ? `Could not run the compiler ('${command}'). Check the setting 'tq.server.command'.`
                    : `The build failed (exit code ${code}). See the output 'tq - build'.`);
            return undefined;
        }

        // The compiler only writes the assemblies of the modules that have no errors.
        const fs = require('fs');
        if (!fs.existsSync(manifest.assembly)) {
            this.output.show(true);
            vscode.window.showErrorMessage(`The build did not make '${manifest.assembly}'. See the output 'tq - build'.`);
            return undefined;
        }
        return manifest.assembly;
    }

    hasDotnetDebugger() {
        return DOTNET_DEBUGGER_EXTENSIONS.some(id => vscode.extensions.getExtension(id));
    }

    async offerCSharpExtension() {
        const choice = await vscode.window.showErrorMessage(
            "Debugging tq uses the debugger of .NET, which comes with the C# extension (ms-dotnettools.csharp). Install it to debug; 'Run Without Debugging' (Ctrl+F5) does not need it.",
            'Install the C# extension');
        if (choice) await vscode.commands.executeCommand('workbench.extensions.installExtension', 'ms-dotnettools.csharp');
    }
}

function quote(text) {
    return /[\s"'$`\\]/.test(text) ? `"${text.replace(/(["\\$`])/g, '\\$1')}"` : text;
}

/** Registers the `tq` debug type. */
function registerDebugging(context, buildFiles) {
    const provider = new TqDebugConfigurationProvider(buildFiles);
    context.subscriptions.push(
        vscode.debug.registerDebugConfigurationProvider('tq', provider),
        provider.output
    );
}

module.exports = { registerDebugging };
