"""Makes public/puzzles/openings from the Lichess puzzle file (CC0), for the "By opening" tab of the Puzzles page.

    python3 get-opening-puzzles.py lichess_db_puzzles.csv

One file per opening, one puzzle per line: id|fen|moves|rating|themes|variation numbers. index.json names the openings and variations.
Every variation gets a share from each difficulty band, so no choice on the page runs dry after a few puzzles.
"""
import collections, json, os, random, re, sys

BANDS = [(0, 999), (1000, 1499), (1500, 1999), (2000, 9999)]
MIN_FAMILY, MIN_VAR, PER_FAMILY, PER_VAR = 80, 60, 45, 12   # the last two are per band
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'public', 'puzzles', 'openings')

def nice(tag):
    t = tag.replace('_', ' ')
    t = re.sub(r"\b(Queen|King|Petrov|Bishop|Philidor|Anderssen|Alapin|Larsen|Staunton|Morphy|Steinitz)s\b", r"\1's", t)
    return t.replace('Vant Kruijs', "Van't Kruijs").replace('St George', 'St. George').replace('OKelly', "O'Kelly").replace('Lowenthal', 'Löwenthal').replace('Grunfeld', 'Grünfeld').replace('Reti ', 'Réti ')

random.seed(1)
fam = collections.defaultdict(list)
with open(sys.argv[1], encoding='utf-8') as f:
    next(f)
    for line in f:
        c = line.rstrip('\r\n').split(',')
        if len(c) < 10 or not c[9] or int(c[4]) > 100 or int(c[5]) < 80 or int(c[6]) < 50: continue
        tags = c[9].split()
        fam[tags[0]].append((c[0], c[1], c[2], int(c[3]), c[7], tags[1:]))

os.makedirs(OUT, exist_ok=True)
for old in os.listdir(OUT): os.remove(os.path.join(OUT, old))
index, total = [], 0
for name, rows in sorted(fam.items(), key=lambda x: -len(x[1])):
    if len(rows) < MIN_FAMILY: continue
    random.shuffle(rows)
    count = collections.Counter(t for r in rows for t in r[5])
    vars_ = [t for t, n in count.most_common() if n >= MIN_VAR and t.startswith(name + '_') and not t.endswith('_Other_variations')]
    keep = {}
    def take(pool, each):
        for lo, hi in BANDS:
            for r in [r for r in pool if lo <= r[3] <= hi][:each]: keep[r[0]] = r
    take(rows, PER_FAMILY)
    for v in vars_: take([r for r in rows if v in r[5]], PER_VAR)
    num = {v: i for i, v in enumerate(vars_)}
    with open(os.path.join(OUT, name + '.txt'), 'w', encoding='utf-8', newline='\n') as f:
        for r in keep.values():
            f.write('|'.join([r[0], r[1], r[2], str(r[3]), r[4], ' '.join(str(num[t]) for t in r[5] if t in num)]) + '\n')
    index.append({'id': name, 'name': nice(name), 'n': len(keep), 'vars': [nice(v[len(name) + 1:]) for v in vars_]})
    total += len(keep)
with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8', newline='\n') as f: json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
print(len(index), 'openings,', total, 'puzzles')
