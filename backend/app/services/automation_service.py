import platform
import subprocess
import logging

logger = logging.getLogger("localmind")

ALLOWED_COMMANDS = {"open_calculator", "open_notepad", "open_file_explorer"}


class AutomationError(Exception):
    pass


def _run(args: list):
    try:
        subprocess.Popen(args)
    except Exception as exc:
        raise AutomationError(f"Failed to execute command: {exc}")


def execute_command(command: str) -> dict:
    if command not in ALLOWED_COMMANDS:
        raise AutomationError(f"Command '{command}' is not allowed")

    system = platform.system()

    if command == "open_calculator":
        if system == "Windows":
            _run(["calc.exe"])
        elif system == "Darwin":
            _run(["open", "-a", "Calculator"])
        else:
            _run(["gnome-calculator"])
        return {"executed": "open_calculator"}

    if command == "open_notepad":
        if system == "Windows":
            _run(["notepad.exe"])
        elif system == "Darwin":
            _run(["open", "-a", "TextEdit"])
        else:
            _run(["gedit"])
        return {"executed": "open_notepad"}

    if command == "open_file_explorer":
        if system == "Windows":
            _run(["explorer.exe"])
        elif system == "Darwin":
            _run(["open", "."])
        else:
            _run(["xdg-open", "."])
        return {"executed": "open_file_explorer"}

    raise AutomationError("Unhandled command")
