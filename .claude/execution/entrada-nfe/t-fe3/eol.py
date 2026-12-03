# Restaura o fim de linha original (o de HEAD) nas linhas que nao mudaram; as linhas editadas ficam com CRLF.
# Uso: python eol.py <caminho relativo a raiz do repo> ...   (o Python no Windows grava CRLF e bagunca o diff)
import subprocess, sys, difflib
R = 'C:/rerd/foodsystem/foodsystem/'
for rel in sys.argv[1:]:
    base = subprocess.run(['git', 'show', 'HEAD:' + rel], capture_output=True, cwd=R).stdout.decode('utf-8')
    cur = open(R + rel, 'rb').read().decode('utf-8')
    bl = base.splitlines(keepends=True)
    cl = cur.replace('\r\n', '\n').splitlines(keepends=True)
    strip = lambda l: l.rstrip('\r\n')
    sm = difflib.SequenceMatcher(None, [strip(l) for l in bl], [strip(l) for l in cl], autojunk=False)
    out = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == 'equal':
            out += [bl[i1 + k] for k in range(i2 - i1)]
        else:
            out += [strip(l) + '\r\n' for l in cl[j1:j2]]
    open(R + rel, 'wb').write(''.join(out).encode('utf-8'))
    print(rel)
