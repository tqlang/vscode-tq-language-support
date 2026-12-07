# Change Log

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

- Initial release
- Adding string interpolation and missing types highlight
- Better line colapse range and cutom colapse decorator
- Syncing the grammar with the compiler: `delete`, `match`, `default`, `new`, `protocol`, `is`, `iptr`/`uptr`/`f80`/`opaque`/`label`, shift, wrap and saturating operators, `..`, `=>`, `⋏ ⋎ ⊕`; removed `destroy` and `catch`
- Language client: the extension starts `tqc lsp` (settings `tq.server.command`, `tq.server.args`, `tq.server.buildFile`) and shows its diagnostics
- `for`/`in`, and the property accessors `get`/`set`; the server colors names by what the compiler resolved (semantic tokens)
- Setting `tq.trace.server` (off, messages, verbose) traces the messages between the editor and the language server
- Status bar item for the language server (analysed, warning or error with what is wrong; click to open the log), and a message when the server cannot start or the project is not found
- Build and run: F5 builds the project with the compiler and debugs its root module with the debugger of .NET (breakpoints in the .tq files, needs the C# extension); Ctrl+F5 runs it in a terminal. Debug type `tq`, breakpoints in `.tq` files
- Status bar item to choose the build file among the `build.toml` and `build.*.toml` of the folder (kept for the workspace); the language server and the build before debugging use it
- Grammar: character literals (`'a'`, `'\n'`, `'\u{1F600}'`, `'''`), `catch`, `throw`, `defer`, `errdefer`, `not` (after `is`), the ternary `?` and `:`, and the types `char16` and `error`
- Settings `tq.run.args` and `tq.run.env`: the arguments and the environment variables of the program when it is run (Ctrl+F5) or debugged (F5), also with no launch.json. In a launch configuration, `args` replaces the setting and `env` is added to it
- Fix: `${workspaceFolder}` (and `${workspaceFolderBasename}`, `${userHome}`, `${env:NAME}`) in `buildFile` of a launch configuration and in `tq.server.buildFile` was used as written, and the build file was not found
