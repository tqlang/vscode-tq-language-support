const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { parse } = require('smol-toml');

// Building a project and finding what it made. Nothing here depends on the editor.

/** What the compiler makes when the build file has no `out-dir`. */
const DEFAULT_OUT_DIR = '.tq-out';

/**
 * Replaces the variables of VS Code in a path of a setting or of a launch configuration: the editor does not do it for the settings,
 * nor for a launch configuration before `resolveDebugConfiguration`. `${workspaceFolder}`, `${workspaceFolderBasename}`,
 * `${userHome}` and `${env:NAME}`; any other is left as it is.
 */
function expandVariables(value, folder) {
    if (typeof value !== 'string') return value;

    return value.replace(/\$\{(workspaceFolderBasename|workspaceFolder|userHome|env:([^}]*))\}/g, (whole, name, variable) => {
        switch (name) {
            case 'workspaceFolder': return folder ?? whole;
            case 'workspaceFolderBasename': return folder ? path.basename(folder) : whole;
            case 'userHome': return require('os').homedir();
            default: return process.env[variable] ?? '';
        }
    });
}

/**
 * The build file to use: the one asked for (relative to `folder`), or the build.toml of the folder.
 * @returns {string | undefined}
 */
function findBuildFile(folder, configured) {
    if (configured) return path.resolve(folder ?? '.', expandVariables(configured, folder));

    const candidate = path.join(folder ?? '.', 'build.toml');
    return fs.existsSync(candidate) ? candidate : undefined;
}

/**
 * Where the build of a project puts the assembly of its root module, from the build file.
 * @returns {{ outDirectory: string, rootModule: string, assembly: string }}
 */
function readManifest(buildFile) {
    const manifest = parse(fs.readFileSync(buildFile, 'utf8'));

    const rootModule = manifest.project?.root;
    if (typeof rootModule !== 'string')
        throw new Error(`'${path.basename(buildFile)}' has no 'root' in its [project].`);

    const outDirectory = path.resolve(path.dirname(buildFile), manifest['out-dir'] ?? DEFAULT_OUT_DIR);
    return { outDirectory, rootModule, assembly: path.join(outDirectory, `${rootModule}.dll`) };
}

/**
 * Runs `<command> <args> build_toml <buildFile> <extraArgs>`; `onOutput` gets what it writes.
 * @returns {Promise<number>} the exit code of the compiler
 */
function runCompiler(command, args, buildFile, onOutput, extraArgs = []) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, [...args, 'build_toml', buildFile, ...extraArgs], { cwd: path.dirname(buildFile) });
        child.stdout.on('data', data => onOutput(data.toString()));
        child.stderr.on('data', data => onOutput(data.toString()));
        child.on('error', reject);
        child.on('close', code => resolve(code ?? 1));
    });
}

module.exports = { expandVariables, findBuildFile, readManifest, runCompiler, DEFAULT_OUT_DIR };
