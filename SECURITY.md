# Security

**womm reads files and prints a report.** The command line makes no network requests and runs no code from the project it checks. It starts one other program, `git`, to list files and, with `--fix`, to set executable bits. `--fix` refuses to write outside the project folder.

**The web page** is one file. It loads nothing from other sites and contacts only `api.github.com` and `raw.githubusercontent.com`, and only when you ask it to check a repo. Its security policy blocks every other address. File names, code and messages from a checked project are placed on the page as text, never as markup.

**If you find a file or a repo that makes womm hang, crash, write where it should not, or show markup on the page**, email aijacob@oldport.ae instead of opening an issue.

**A wrong finding or a missed one is not a security problem.** Open an issue for those.
