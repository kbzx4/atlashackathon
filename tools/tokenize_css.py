# One-time pass that turned the dark-only colours in index.html's main <style> into theme tokens,
# so the paper and night themes are just two sets of variables. Kept for the record.
import re, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p).read()
a = s.index('<style>') + 7; b = s.index('</style>', a); css = s[a:b]
RGB = {'34,211,238': '--acc-rgb', '103,232,249': '--acc-rgb', '167,139,250': '--storm-rgb', '124,58,237': '--storm-rgb', '91,33,182': '--storm-rgb',
       '251,191,36': '--sun-rgb', '250,204,21': '--sun-rgb', '52,211,153': '--ok-rgb', '251,113,133': '--bad-rgb', '96,165,250': '--rain-rgb',
       '37,99,235': '--rain-rgb', '30,64,175': '--rain-rgb', '148,163,184': '--fg-rgb'}
HEX_TEXT = {'#6ee7b7': 'var(--t-ok)', '#c4b5fd': 'var(--t-storm)', '#ddd6fe': 'var(--t-storm)', '#fde68a': 'var(--t-sun)', '#fcd34d': 'var(--t-sun)',
            '#fda4af': 'var(--t-bad)', '#fecdd3': 'var(--t-bad)', '#67e8f9': 'var(--acc2)', '#93c5fd': 'var(--t-rain)', '#eef2ff': 'var(--ink)',
            '#e0e7ff': 'var(--ink)', '#f8fafc': 'var(--ink)', '#f3f4f6': 'var(--ink)'}
HEX = {'#a78bfa': 'var(--storm)', '#7c3aed': 'var(--storm)', '#34d399': 'var(--ok)', '#fb7185': 'var(--bad)', '#e11d48': 'var(--bad)',
       '#fbbf24': 'var(--sun)', '#f59e0b': 'var(--sun)', '#facc15': 'var(--bolt)', '#22d3ee': 'var(--acc)', '#06b6d4': 'var(--acc)', '#0891b2': 'var(--acc)',
       '#04121a': 'var(--on-acc)', '#06101f': 'var(--on-acc)', '#60a5fa': 'var(--rain)'}
def fix_decl(prop, val):
    shadow = 'shadow' in prop
    def white(m):
        A = m.group(1)
        return f'rgb(var(--hl-rgb) / calc({A} * var(--hl-a)))' if shadow else f'rgb(var(--fg-rgb) / calc({A} * var(--fg-a)))'
    def black(m):
        A = m.group(1)
        return f'rgb(var(--sh-rgb) / calc({A} * var(--sh-a)))' if shadow else f'rgb(var(--bk-rgb) / calc({A} * var(--bk-a)))'
    v = re.sub(r'rgba\(255,\s*255,\s*255,\s*([.\d]+)\)', white, val)
    v = re.sub(r'rgba\(0,\s*0,\s*0,\s*([.\d]+)\)', black, v)
    def acc(m):
        k = re.sub(r'\s', '', m.group(1))
        return f'rgb(var({RGB[k]}) / {m.group(2)})' if k in RGB else m.group(0)
    v = re.sub(r'rgba\((\d+,\s*\d+,\s*\d+),\s*([.\d]+)\)', acc, v)
    table = {**HEX, **HEX_TEXT}
    v = re.sub(r'#[0-9a-fA-F]{6}\b', lambda m: table.get(m.group(0).lower(), m.group(0)), v)
    return v
def walk(block):
    out, i = [], 0
    while i < len(block):
        j = block.find('{', i)
        if j < 0: out.append(block[i:]); break
        sel = block[i:j]
        if sel.strip().startswith('@media') or sel.strip().startswith('@supports'):
            depth, k = 1, j + 1
            while depth: depth += {'{': 1, '}': -1}.get(block[k], 0); k += 1
            out.append(sel + '{' + walk(block[j + 1:k - 1]) + '}'); i = k; continue
        if sel.strip().startswith('@keyframes'):
            depth, k = 1, j + 1
            while depth: depth += {'{': 1, '}': -1}.get(block[k], 0); k += 1
            out.append(sel + '{' + walk(block[j + 1:k - 1]) + '}'); i = k; continue
        k = block.index('}', j)
        body = block[j + 1:k]
        if sel.strip().startswith(':root'): out.append(sel + '{' + body + '}'); i = k + 1; continue
        decls = []
        for d in re.split(r';(?![^(]*\))', body):
            if ':' in d and not d.strip().startswith('--'):
                pr, va = d.split(':', 1); decls.append(pr + ':' + fix_decl(pr.strip(), va))
            else: decls.append(d)
        out.append(sel + '{' + ';'.join(decls) + '}'); i = k + 1
    return ''.join(out)
new = walk(css)
s = s[:a] + new + s[b:]
open(p, 'w').write(s)
print('done', len(css), len(new))
