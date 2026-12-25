import os
import subprocess

os.system("clear")
status = subprocess.run("git status --short", capture_output=True, text=True)

with open("report.md", "w") as f:
    f.write("# Status\n")
    f.write(status.stdout)

print("saved to", os.environ["HOME"])
