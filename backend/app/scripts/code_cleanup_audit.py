import os
import ast
import sys

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def check_file_unused_imports(filepath):
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            content = f.read()
        tree = ast.parse(content, filename=filepath)
    except Exception as e:
        return f"Parse error in {filepath}: {e}"

    imported_names = {}
    used_names = set()

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                name = alias.asname or alias.name
                imported_names[name] = (node.lineno, alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.module == "__future__":
                continue
            for alias in node.names:
                if alias.name == "*":
                    continue
                name = alias.asname or alias.name
                imported_names[name] = (node.lineno, f"{node.module}.{alias.name}")
        elif isinstance(node, ast.Name):
            if not isinstance(node.ctx, ast.Store):
                used_names.add(node.id)
        elif isinstance(node, ast.Attribute):
            pass

    unused = []
    # Ignore __init__.py files where imports might be re-exported
    if os.path.basename(filepath) == "__init__.py":
        return []

    for name, (lineno, full_name) in imported_names.items():
        # Some special cases: pytest fixtures or type annotations in comments or logger
        if name not in used_names:
            # Check if name is in docstrings or comments or __all__
            unused.append((lineno, name, full_name))
    return unused

def scan_all():
    results = {}
    for root, dirs, files in os.walk(BACKEND_DIR):
        if any(d in root for d in [".venv", "__pycache__", ".git", "backups", "sample_docs"]):
            continue
        for file in files:
            if file.endswith(".py"):
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, BACKEND_DIR)
                unused = check_file_unused_imports(full_path)
                if unused:
                    results[rel_path] = unused

    print(f"Scanned {len(results)} files with unused imports:")
    for rel_path, unused in sorted(results.items()):
        print(f"\n--- {rel_path} ---")
        for lineno, name, full_name in unused:
            print(f"  Line {lineno}: '{name}' ({full_name})")

if __name__ == "__main__":
    scan_all()
