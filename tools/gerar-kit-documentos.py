"""Gera o kit de identidade visual para documentos (PNG/JPG prontos para inserir)."""
import os, sys, shutil
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = sys.argv[1]
M = lambda *p: os.path.join(RAIZ, 'marca', *p)

CORES = [
    ('Azul-marinho', '#080653', 'Cor principal: fundos, títulos em fundo claro'),
    ('Azul profundo', '#03022C', 'Fundos escuros, rodapés, degradês'),
    ('Azul royal', '#1A17A0', 'Destaques, botões, fim do degradê azul'),
    ('Dourado', '#C9A24B', 'Cor da marca: linhas, ícones, detalhes'),
    ('Dourado médio', '#D9B865', 'Brilho do dourado, bordas, degradê'),
    ('Dourado claro', '#F3E3B0', 'Textos dourados em fundo azul'),
    ('Dourado escuro', '#A8832F', 'Sombra do dourado, degradê'),
    ('Dourado para texto', '#8A6A1C', 'Texto dourado sobre fundo branco'),
    ('Cinza texto', '#5B6283', 'Textos secundários'),
    ('Branco', '#FFFFFF', 'Fundo claro, texto sobre azul'),
]

def rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def cmyk(h):
    r, g, b = [x / 255 for x in rgb(h)]
    k = 1 - max(r, g, b)
    if k >= 1: return (0, 0, 0, 100)
    return tuple(round(v * 100) for v in ((1-r-k)/(1-k), (1-g-k)/(1-k), (1-b-k)/(1-k), k))

def sobre(img, fundo, tam=None, larg_rel=0.8):
    W, H = tam or (int(img.width / larg_rel), int(img.height / larg_rel * 1.4))
    base = Image.new('RGBA', (W, H), fundo)
    w = int(W * larg_rel); h = int(img.height * w / img.width)
    if h > H * 0.8: h = int(H * 0.8); w = int(img.width * h / img.height)
    base.alpha_composite(img.resize((w, h), Image.LANCZOS), ((W - w) // 2, (H - h) // 2))
    return base

def salvar(img, nome, jpg=False):
    p = os.path.join(SAIDA, nome); os.makedirs(os.path.dirname(p), exist_ok=True)
    if jpg: img.convert('RGB').save(p, quality=92)
    else: img.save(p, optimize=True)

def recorta(img):
    return img.crop(img.getbbox())

logo = recorta(Image.open(M('logo-chamados-transparente.png')).convert('RGBA'))
ass = recorta(Image.open(M('assinatura-dourada.png')).convert('RGBA'))
MAR = rgb('#080653') + (255,); BR = (255, 255, 255, 255)

salvar(logo, '01 Logo/logo-dourado-transparente.png')
salvar(logo.resize((1000, int(logo.height * 1000 / logo.width)), Image.LANCZOS), '01 Logo/logo-dourado-transparente-pequeno.png')
salvar(sobre(logo, MAR, (1600, 900)), '01 Logo/logo-fundo-azul.png')
salvar(sobre(logo, MAR, (1600, 900)), '01 Logo/logo-fundo-azul.jpg', True)
salvar(sobre(logo, BR, (1600, 700)), '01 Logo/logo-fundo-branco.png')
salvar(sobre(logo, BR, (1600, 700)), '01 Logo/logo-fundo-branco.jpg', True)

salvar(ass, '02 Assinatura/assinatura-dourada-transparente.png')
salvar(ass.resize((800, int(ass.height * 800 / ass.width)), Image.LANCZOS), '02 Assinatura/assinatura-dourada-transparente-pequena.png')
salvar(sobre(ass, MAR, (1600, 600)), '02 Assinatura/assinatura-fundo-azul.jpg', True)
salvar(sobre(ass, BR, (1600, 600)), '02 Assinatura/assinatura-fundo-branco.jpg', True)

for a, b in [('icone-app-1024.png', 'icone-R-1024.png'), ('perfil-redondo-1080.png', 'perfil-redondo-1080.png'),
             ('perfil-quadrado-1080.png', 'perfil-quadrado-1080.png')]:
    salvar(Image.open(M(a)).convert('RGBA'), '03 Icone e perfil/' + b)

# Paleta
DM = '/usr/share/fonts/truetype/google-fonts/ofl/dmsans/DMSans[opsz,wght].ttf'
def dm(s, w=400):
    f = ImageFont.truetype(DM, s)
    try: f.set_variation_by_axes([14, w])
    except Exception: pass
    return f
cin = lambda s: ImageFont.truetype('/tmp/cinzel-700.ttf', s)
W, cw, ch, gap, pad = 2000, 348, 420, 30, 70
linhas = (len(CORES) + 4) // 5
H = 330 + linhas * (ch + gap) + 140
pal = Image.new('RGBA', (W, H), BR); d = ImageDraw.Draw(pal)
mini = logo.resize((520, int(logo.height * 520 / logo.width)), Image.LANCZOS)
topo = Image.new('RGBA', (W, 260), MAR); topo.alpha_composite(mini, (pad, (260 - mini.height) // 2)); pal.alpha_composite(topo)
d.text((W - pad, 105), 'PALETA DE CORES', font=cin(52), fill=rgb('#F3E3B0'), anchor='ra')
d.text((W - pad, 175), 'Identidade visual oficial', font=dm(30), fill=(232, 230, 247), anchor='ra')
for i, (nome, hx, _) in enumerate(CORES):
    x = pad + (i % 5) * (cw + gap); y = 330 + (i // 5) * (ch + gap)
    d.rounded_rectangle((x, y, x + cw, y + 220), 18, fill=rgb(hx), outline=(220, 220, 228) if hx == '#FFFFFF' else None, width=2)
    d.text((x + 4, y + 240), nome, font=dm(30, 700), fill=rgb('#080653'))
    r, g, b = rgb(hx); c, m, yy, k = cmyk(hx)
    d.text((x + 4, y + 284), hx, font=dm(27, 600), fill=rgb('#8A6A1C'))
    d.text((x + 4, y + 322), f'RGB {r} · {g} · {b}', font=dm(24), fill=rgb('#5B6283'))
    d.text((x + 4, y + 356), f'CMYK {c} · {m} · {yy} · {k}', font=dm(24), fill=rgb('#5B6283'))
yb = H - 120
for j, (lab, cs) in enumerate([('Degradê dourado', ['#F6E7B8', '#D9B865', '#B8913A']), ('Degradê azul', ['#03022C', '#080653', '#1A17A0'])]):
    x0 = pad + j * 935; x1 = x0 + 560
    cs = [rgb(c) for c in cs]
    for x in range(x0, x1):
        t = (x - x0) / (x1 - x0) * 2; a, b = (cs[0], cs[1]) if t < 1 else (cs[1], cs[2]); t = t if t < 1 else t - 1
        d.line([(x, yb), (x, yb + 70)], fill=tuple(int(a[q] + (b[q] - a[q]) * t) for q in range(3)))
    d.text((x1 + 24, yb + 8), lab, font=dm(28, 700), fill=rgb('#080653'))
    d.text((x1 + 24, yb + 44), ' → '.join('#%02X%02X%02X' % c for c in cs), font=dm(20), fill=rgb('#5B6283'))
salvar(pal, '04 Cores/paleta-de-cores.png')

with open(os.path.join(SAIDA, '04 Cores/codigos-das-cores.txt'), 'w', encoding='utf-8') as f:
    f.write('CHAMADOS PARA REEDIFICAR · CÓDIGOS DAS CORES\n\n')
    for nome, hx, uso in CORES:
        r, g, b = rgb(hx); c, m, yy, k = cmyk(hx)
        f.write(f'{nome}\n  HEX {hx}   RGB {r}, {g}, {b}   CMYK {c}, {m}, {yy}, {k}\n  Uso: {uso}\n\n')
    f.write('Degradê dourado: #F6E7B8 → #D9B865 → #B8913A (135°)\nDegradê azul: #03022C → #080653 → #1A17A0 (150°)\n\n')
    f.write('CMYK aproximado (convertido do RGB). Para gráfica, peça prova de cor.\n')

with open(os.path.join(SAIDA, '05 Fontes/fontes.txt'), 'w', encoding='utf-8') if os.makedirs(os.path.join(SAIDA, '05 Fontes'), exist_ok=True) is None else None as f:
    f.write('''CHAMADOS PARA REEDIFICAR · FONTES

Todas são gratuitas (Google Fonts) e já existem no Google Docs (menu de fontes > Mais fontes).

1. Cinzel: títulos e chamadas em maiúsculas
   Peso: SemiBold (600) ou Bold (700)
   Documentos: título 24 a 28 pt · subtítulo 14 a 16 pt
   https://fonts.google.com/specimen/Cinzel

2. Cormorant Garamond: versículos, citações e frases de destaque
   Peso: Bold (700) ou Itálico
   Documentos: 14 a 18 pt
   https://fonts.google.com/specimen/Cormorant+Garamond

3. DM Sans: texto corrido, tabelas e legendas
   Peso: Regular (400) e Bold (700)
   Documentos: texto 10,5 a 11 pt · etiquetas em maiúsculas 8 a 9 pt
   https://fonts.google.com/specimen/DM+Sans

A logo e a assinatura são artes em imagem, não fontes: use sempre os arquivos PNG.
''')
print('ok')
