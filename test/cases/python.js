const py = (body) => ({ 'tool.py': body });
const HEAD = 'import os\nimport sys\nimport subprocess\n';

export default [
  {
    rule: 'py/open-encoding',
    bad: [
      { name: 'open(path)', files: py('with open("notes.txt") as f:\n    text = f.read()\n'), line: 1 },
      { name: 'write mode', files: py('f = open(path, "w")\nf.write(text)\n') },
      { name: 'Path.read_text()', files: py('from pathlib import Path\ntext = Path("a.md").read_text()\n'), line: 2 },
      { name: 'several in one file are counted once', files: py('a = open("a.txt").read()\nb = open("b.txt").read()\n'), n: 1, match: /2 text files/ },
      { name: 'a whole project is one finding', files: { 'a.py': 'open("a.txt").read()\n', 'pkg/b.py': 'open("b.txt").read()\nopen("c.txt").read()\n', 'pkg/c.py': 'x = 1\n' }, n: 1, match: /3 text files are opened without encoding= across 2 Python files/ },
    ],
    good: [
      { name: 'encoding given', files: py('with open("notes.txt", encoding="utf-8") as f:\n    pass\nfrom pathlib import Path\nPath("a").read_text(encoding="utf-8")\nPath("b").read_text("utf-8")\n') },
      { name: 'binary mode', files: py('data = open("img.png", "rb").read()\nopen("o.bin", mode="wb").write(data)\n') },
      { name: 'a file descriptor, and a method named open', files: py('f = open(0)\nimg = Image.open("a.png")\nwebbrowser.open(url)\nzf.open("x")\n') },
      { name: 'project requires Python 3.15', files: { 'pyproject.toml': '[project]\nrequires-python = ">=3.15"\n', 'tool.py': 'open("a.txt").read()\n' } },
    ],
  },
  {
    rule: 'py/csv-newline',
    bad: [{ name: 'csv.writer on a plain text handle', files: py('import csv\nwith open("out.csv", "w") as f:\n    w = csv.writer(f)\n    w.writerow([1, 2])\n'), line: 2 }],
    good: [
      { name: 'newline=""', files: py('import csv\nwith open("out.csv", "w", newline="", encoding="utf-8") as f:\n    csv.writer(f).writerow([1])\n') },
      { name: 'reading', files: py('import csv\nwith open("in.csv") as f:\n    rows = list(csv.reader(f))\n') },
    ],
  },
  {
    rule: 'py/platform-import',
    bad: [
      { name: 'fcntl', files: py('import os\nimport fcntl\n'), breaks: ['windows'], line: 2 },
      { name: 'from pwd import', files: py('from pwd import getpwnam\n'), breaks: ['windows'] },
      { name: 'winreg', files: py('import winreg\n'), breaks: ['linux', 'macos'] },
      { name: 'win32api from pywin32', files: py('import json, win32api\n') },
    ],
    good: [
      { name: 'inside a platform check', files: py('import sys\nif sys.platform != "win32":\n    import fcntl\n') },
      { name: 'inside try/except', files: py('try:\n    import termios\nexcept ImportError:\n    termios = None\n') },
      { name: 'in a file named for the platform', files: { 'locks/posix.py': 'import fcntl\n', 'backends/_win32.py': 'import winreg\n' } },
      { name: 'after a guard that stops the other OS', files: py('import sys\nif sys.platform == "win32":\n    raise ImportError("POSIX only")\nimport fcntl\n') },
    ],
  },
  {
    rule: 'py/posix-only-api',
    bad: [
      { name: 'os.getuid()', files: py('import os\nif os.getuid() == 0:\n    raise SystemExit("no root")\n'), line: 2 },
      { name: 'signal.SIGKILL', files: py('import os, signal\nos.kill(pid, signal.SIGKILL)\n') },
      { name: 'add_signal_handler', files: py('import asyncio, signal\nloop = asyncio.get_event_loop()\nloop.add_signal_handler(signal.SIGTERM, stop)\n') },
      { name: 'fork start method', files: py('import multiprocessing\nmultiprocessing.set_start_method("fork")\n'), match: /fork/ },
      { name: 'os.startfile', files: py('import os\nos.startfile(report)\n'), breaks: ['linux', 'macos'] },
    ],
    good: [
      { name: 'hasattr', files: py('import os\nif hasattr(os, "getuid") and os.getuid() == 0:\n    stop()\n') },
      { name: 'platform check', files: py('import os, sys\nif sys.platform != "win32":\n    uid = os.getuid()\n') },
      { name: 'try/except', files: py('import os\ntry:\n    uid = os.getuid()\nexcept AttributeError:\n    uid = None\n') },
      { name: 'portable calls', files: py('import os\npid = os.getpid()\nos.kill(pid, 15)\n') },
    ],
  },
  {
    rule: 'py/strftime-flag',
    bad: [
      { name: '%-d', files: py('label = when.strftime("%-d %B %Y")\n'), breaks: ['windows'] },
      { name: '%#d', files: py('label = when.strftime("%#d %B")\n'), breaks: ['linux', 'macos'] },
    ],
    good: [{ name: 'standard codes', files: py('label = when.strftime("%d %B %Y, %H:%M")\n') }],
  },
  {
    rule: 'py/interpreter-name',
    bad: [
      { name: 'python3 in a list', files: py(HEAD + 'subprocess.run(["python3", "worker.py"])\n'), breaks: ['windows'], line: 4 },
      { name: 'pip', files: py(HEAD + 'subprocess.check_call(["pip", "install", "requests"])\n'), breaks: ['linux', 'macos'] },
      { name: 'os.system', files: py(HEAD + 'os.system("python setup.py build")\n') },
    ],
    good: [{ name: 'sys.executable', files: py(HEAD + 'subprocess.run([sys.executable, "-m", "pip", "install", "requests"])\n') }],
  },
  {
    rule: 'py/shell-command',
    bad: [
      { name: 'clear', files: py(HEAD + 'os.system("clear")\n'), breaks: ['windows'] },
      { name: 'cls', files: py(HEAD + 'os.system("cls")\n'), breaks: ['linux', 'macos'] },
      { name: 'rm in a list', files: py(HEAD + 'subprocess.run(["rm", "-rf", "build"])\n') },
      { name: 'open, built by concatenation', files: py(HEAD + 'subprocess.call("open " + path, shell=True)\n'), breaks: ['linux', 'windows'] },
    ],
    good: [
      { name: 'one line that picks by OS', files: py(HEAD + 'os.system("cls" if os.name == "nt" else "clear")\n') },
      { name: 'standard library', files: py('import shutil\nshutil.rmtree("build", ignore_errors=True)\n') },
      { name: 'programs that exist everywhere', files: py(HEAD + 'subprocess.run(["git", "status"])\nsubprocess.run(["docker", "ps"])\n') },
      { name: 'system tools of one OS are deliberate', files: py(HEAD + 'subprocess.run(["reg", "query", key])\nsubprocess.check_output(["security", "find-identity"])\nsubprocess.run(["systemctl", "restart", "demo"])\n') },
      { name: 'a platform check far above', files: py(HEAD + 'def clear():\n    if os.name == "nt":\n        a = 1\n        b = 2\n        c = 3\n        d = 4\n        e = 5\n        f = 6\n        g = 7\n        os.system("cls")\n') },
      { name: 'a skipif decorator', files: { 'tests/test_win.py': HEAD + 'import pytest\n\n@pytest.mark.skipif(sys.platform != "win32", reason="junctions")\ndef test_junction(tmp_path):\n    target = tmp_path / "t"\n    target.mkdir()\n    os.system(f"del {target}")\n' } },
      { name: 'inside try/except', files: py(HEAD + 'def has_ls():\n    try:\n        subprocess.run(["ls"], check=True)\n        return True\n    except OSError:\n        return False\n') },
    ],
  },
  {
    rule: 'py/subprocess-string',
    bad: [
      { name: 'run("git status")', files: py(HEAD + 'subprocess.run("git status")\n'), line: 4, match: /\["git", "status"\]|git status/ },
      { name: 'f-string', files: py(HEAD + 'out = subprocess.check_output(f"git log -1 {ref}")\n') },
    ],
    good: [
      { name: 'shell=True', files: py(HEAD + 'subprocess.run("git status", shell=True)\n') },
      { name: 'a list', files: py(HEAD + 'subprocess.run(["git", "status"])\n') },
      { name: 'one word', files: py(HEAD + 'subprocess.run("git")\n') },
    ],
  },
  {
    rule: 'py/exec-shell-syntax',
    bad: [
      { name: 'single quotes with a space', files: py(HEAD + 'os.system("git commit -m \'update data\'")\n'), severity: 'error' },
      { name: '$HOME with shell=True', files: py(HEAD + 'subprocess.run("ls $HOME/data", shell=True)\n') },
    ],
    good: [
      { name: 'plain command', files: py(HEAD + 'os.system("git status")\n') },
      { name: 'argument list', files: py(HEAD + 'subprocess.run(["git", "commit", "-m", "update data"])\n') },
    ],
  },
  {
    rule: 'py/env-var',
    bad: [
      { name: 'os.environ["HOME"]', files: py('import os\nhome = os.environ["HOME"]\n'), severity: 'error', breaks: ['windows'], line: 2 },
      { name: 'os.getenv("USER")', files: py('import os\nuser = os.getenv("USER")\n'), severity: 'warn' },
      { name: 'os.environ["APPDATA"]', files: py('import os\ncfg = os.path.join(os.environ["APPDATA"], "demo")\n'), breaks: ['linux', 'macos'] },
    ],
    good: [
      { name: 'with a default', files: py('import os\nhome = os.environ.get("HOME", "")\nuser = os.getenv("USER", "nobody")\n') },
      { name: 'asking whether a Windows variable is set', files: py('import os\nuser = os.environ.get("USERNAME")\nappdata = os.getenv("APPDATA")\n') },
      { name: 'with the other OS as fallback', files: py('import os\nhome = os.environ.get("HOME") or os.environ.get("USERPROFILE")\n') },
      { name: 'setting it, and try/except', files: py('import os\nos.environ["HOME"] = "/srv"\ntry:\n    u = os.environ["USER"]\nexcept KeyError:\n    u = "x"\n') },
      { name: 'Path.home()', files: py('from pathlib import Path\nhome = Path.home()\n') },
    ],
  },
  {
    rule: 'py/hardcoded-path',
    bad: [
      { name: '/tmp', files: py('CACHE = "/tmp/model-cache"\n'), breaks: ['windows'] },
      { name: '/dev/null', files: py('log = open("/dev/null", "w")\n') },
    ],
    good: [
      { name: 'tempfile and os.devnull', files: py('import os, tempfile\nCACHE = os.path.join(tempfile.gettempdir(), "model-cache")\nlog = open(os.devnull, "w")\n') },
      { name: 'behind a platform check', files: py('import sys\nif sys.platform != "win32":\n    CACHE = "/tmp/model-cache"\n') },
      { name: 'Linux kernel files are Linux code', files: py('from pathlib import Path\ncpu = Path("/proc/cpuinfo")\nshm = Path("/dev/shm")\n') },
      { name: 'an existence check', files: py('import os, tempfile\nd = "/tmp" if os.path.isdir("/tmp") else tempfile.gettempdir()\n') },
      { name: 'dummy strings in tests', files: { 'tests/test_paths.py': 'def test_join():\n    assert join("/tmp/x", "a") == "/tmp/x/a"\n' } },
    ],
  },
  {
    rule: 'py/path-separator',
    bad: [
      { name: '__file__.split("/")', files: py('name = __file__.split("/")[-1]\n') },
      { name: 'os.getcwd().split("/")', files: py('import os\nproject = os.getcwd().split("/")[-1]\n') },
      { name: 'nested os.path call', files: py('import os\nparts = os.path.dirname(os.path.abspath(__file__)).split("/")\n') },
    ],
    good: [
      { name: 'os.path and pathlib', files: py('import os\nfrom pathlib import Path\nname = os.path.basename(__file__)\nparts = Path(__file__).parts\n') },
      { name: 'URLs', files: py('seg = url.split("/")[-1]\n') },
    ],
  },
  {
    rule: 'py/backslash-path',
    bad: [
      { name: 'open with escaped backslashes', files: py('f = open("data\\\\raw\\\\train.csv", encoding="utf-8")\n') },
      { name: 'raw string in pandas', files: py('import pandas as pd\ndf = pd.read_csv(r"data\\raw\\train.csv")\n'), line: 2 },
    ],
    good: [
      { name: 'forward slashes', files: py('import pandas as pd\ndf = pd.read_csv("data/raw/train.csv")\n') },
      { name: 'escapes that are not paths', files: py('print("a\\\\b")\ns = text.replace("\\\\n", " ")\n') },
    ],
  },
  {
    rule: 'py/multiprocessing-guard',
    bad: [
      { name: 'Pool at module level', files: py('import multiprocessing\n\ndef work(x):\n    return x * 2\n\npool = multiprocessing.Pool(4)\nprint(pool.map(work, range(8)))\n'), line: 6 },
      { name: 'ProcessPoolExecutor at module level', files: py('from concurrent.futures import ProcessPoolExecutor\n\nwith ProcessPoolExecutor() as ex:\n    list(ex.map(str, range(3)))\n') },
    ],
    good: [
      { name: 'under the main guard', files: py('import multiprocessing\n\ndef work(x):\n    return x * 2\n\nif __name__ == "__main__":\n    with multiprocessing.Pool(4) as pool:\n        print(pool.map(work, range(8)))\n') },
      { name: 'inside a function', files: py('from concurrent.futures import ProcessPoolExecutor\n\ndef run():\n    with ProcessPoolExecutor() as ex:\n        return list(ex.map(str, range(3)))\n') },
    ],
  },
  {
    rule: 'py/timestamp-filename',
    bad: [
      { name: 'isoformat in an f-string', files: py('from datetime import datetime\nfname = f"run_{datetime.now().isoformat()}.log"\n'), line: 2 },
      { name: 'datetime.now() in open()', files: py('from datetime import datetime\nout = open(f"backup-{datetime.now()}.json", "w", encoding="utf-8")\n') },
      { name: 'strftime with colons', files: py('import time\nlog_path = "logs/" + time.strftime("%H:%M:%S") + ".txt"\n') },
    ],
    good: [
      { name: 'safe format', files: py('from datetime import datetime\nfname = f"run_{datetime.now().strftime(\'%Y-%m-%d_%H-%M-%S\')}.log"\n') },
      { name: 'colons replaced', files: py('from datetime import datetime\nfname = "run_" + datetime.now().isoformat().replace(":", "-") + ".log"\n') },
      { name: 'not a file name', files: py('from datetime import datetime\nprint(f"finished at {datetime.now().isoformat()}")\n') },
    ],
  },
  {
    rule: 'py/locale-name',
    bad: [{ name: 'en_US.UTF-8', files: py('import locale\nlocale.setlocale(locale.LC_ALL, "en_US.UTF-8")\n'), line: 2 }],
    good: [
      { name: 'the default locale', files: py('import locale\nlocale.setlocale(locale.LC_ALL, "")\n') },
      { name: 'with a fallback', files: py('import locale\ntry:\n    locale.setlocale(locale.LC_ALL, "en_US.UTF-8")\nexcept locale.Error:\n    pass\n') },
    ],
  },
];
