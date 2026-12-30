"""Gera toda a identidade "Chamados para Reedificar" a partir das imagens originais em marca/fontes/.

Uso: python3 tools/gerar-marca-chamados.py
Saídas: marca/ (kit), web/icons/ (ícones do app) e site/img/ (logo, assinatura, fundo, kits, favicons).
"""
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = lambda *p: os.path.join(RAIZ, *p)
NAVY = (8, 6, 83)


def recorta_dourado(src, lo=8, hi=70):
    """Separa o dourado do fundo azul: o ouro tem vermelho bem maior que azul; o fundo, não."""
    a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    alpha = np.clip(((a[..., 0] - a[..., 2]) - lo) / (hi - lo), 0, 1)
    img = Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8), 'RGBA')
    bb = img.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    return img.crop((max(bb[0] - 6, 0), max(bb[1] - 6, 0), min(bb[2] + 6, img.width), min(bb[3] + 6, img.height)))


def larg(im, w):
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def fundo_marinho(w, h, faixas=True):
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None, :]
    t = np.clip(0.55 * y + 0.45 * (1 - x) * y, 0, 1)
    top, bot = np.array([18, 30, 112]), np.array([4, 8, 38])
    arr = (top * (1 - t[..., None]) + bot * t[..., None]).astype(np.uint8)
    img = Image.fromarray(arr, 'RGB').convert('RGBA')
    from PIL import ImageFilter
    glow = Image.new('L', (w, h), 0)
    ImageDraw.Draw(glow).ellipse((w * .15, -h * .5, w * .85, h * .45), fill=60)
    glow = glow.filter(ImageFilter.GaussianBlur(max(w, h) / 8))
    img = Image.composite(Image.new('RGBA', (w, h), (120, 150, 255, 255)), img, glow)
    if faixas:
        S = 3
        lay = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        for (a0, a1, larg_, op) in [((-.1, .9), (.55, 1.12), 7, 230), ((-.1, .95), (.6, 1.15), 3, 140)]:
            pts = [((a0[0] + (a1[0] - a0[0]) * k / 40) * w * S, (a0[1] + (a1[1] - a0[1]) * (k / 40) ** 1.6) * h * S) for k in range(41)]
            d.line(pts, fill=(217, 184, 101, op), width=larg_ * S, joint='curve')
            pts2 = [(w * S - x_, h * S - y_) for x_, y_ in pts]
            d.line(pts2, fill=(217, 184, 101, op), width=larg_ * S, joint='curve')
        img.alpha_composite(lay.resize((w, h), Image.LANCZOS))
    return img


def icone(R, n, raio=0.22, pad=0.17, borda=True, cheio=False):
    S = 4; N = n * S
    base = fundo_marinho(N, N, faixas=False)
    if not cheio:
        m = Image.new('L', (N, N), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, N - 1, N - 1), radius=int(N * raio), fill=255)
        base.putalpha(m)
    if borda:
        ImageDraw.Draw(base).rounded_rectangle((N * .03, N * .03, N * .97, N * .97), radius=int(N * raio * .9) if not cheio else 0,
                                               outline=(217, 184, 101, 255), width=max(2, int(N * .012)))
    r = larg(R, int(N * (1 - 2 * pad)))
    base.alpha_composite(r, ((N - r.width) // 2, (N - r.height) // 2))
    return base.resize((n, n), Image.LANCZOS)


def limpa_trecho(m, x0, y0, x1, y1, zonas):
    c = m[y0:y1, x0:x1].copy()
    b, _, r = [c[..., i].astype(int) for i in range(3)]
    gold = ((r - b) > 30) & (r > 100)
    mask = np.zeros(gold.shape, np.uint8)
    for zx0, zy0, zx1, zy1 in zonas:
        mask[zy0:zy1, zx0:zx1] = gold[zy0:zy1, zx0:zx1].astype(np.uint8) * 255
    return cv2.inpaint(c, cv2.dilate(mask, np.ones((7, 7), np.uint8)), 9, cv2.INPAINT_TELEA)


def main():
    os.makedirs(F('marca'), exist_ok=True)
    logo = recorta_dourado(F('marca', 'fontes', 'logo-original.png'))
    ass = recorta_dourado(F('marca', 'fontes', 'assinatura-original.png'))
    R = logo.crop((190, 58, 470, 322))  # o "R" da logo, para ícones

    # ---- kit da marca
    larg(logo, 2000).save(F('marca', 'logo-chamados-transparente.png'))
    larg(ass, 2000).save(F('marca', 'assinatura-dourada.png'))
    W, H = 1600, 900
    p = fundo_marinho(W, H); lg = larg(logo, 1300); p.alpha_composite(lg, ((W - lg.width) // 2, (H - lg.height) // 2 - 40))
    p.convert('RGB').save(F('marca', 'logo-fundo-azul-1600x900.png'))
    claro = Image.new('RGBA', (1600, 600), (251, 248, 241, 255)); lg = larg(logo, 1400)
    claro.alpha_composite(lg, ((1600 - lg.width) // 2, (600 - lg.height) // 2)); claro.convert('RGB').save(F('marca', 'logo-fundo-claro-1600x600.png'))
    for nome, redondo in (('perfil-quadrado-1080.png', False), ('perfil-redondo-1080.png', True)):
        p = fundo_marinho(1080, 1080); lg = larg(logo, 940 if not redondo else 860)
        p.alpha_composite(lg, ((1080 - lg.width) // 2, (1080 - lg.height) // 2))
        if redondo:
            m = Image.new('L', (1080, 1080), 0); ImageDraw.Draw(m).ellipse((0, 0, 1079, 1079), fill=255); p.putalpha(m)
        p.save(F('marca', nome))
    icone(R, 1024).save(F('marca', 'icone-app-1024.png'))

    # ---- ícones do app (PWA)
    os.makedirs(F('web', 'icons'), exist_ok=True)
    icone(R, 192).save(F('web', 'icons', 'icon-192.png'))
    icone(R, 512).save(F('web', 'icons', 'icon-512.png'))
    icone(R, 512, pad=.26, borda=False, cheio=True).save(F('web', 'icons', 'maskable-512.png'))
    icone(R, 180, pad=.16, cheio=True, borda=False).convert('RGB').save(F('web', 'icons', 'apple-touch-icon.png'))
    icone(R, 64, pad=.12).save(F('web', 'icons', 'favicon-64.png'))

    # ---- site
    si = F('site', 'img')
    larg(logo, 1400).save(os.path.join(si, 'logo-chamados.webp'), 'WEBP', quality=88, method=6)
    larg(logo, 1400).save(os.path.join(si, 'logo-chamados.png'), optimize=True)
    larg(logo, 520).save(os.path.join(si, 'logo-chamados-topo.webp'), 'WEBP', quality=90, method=6)
    larg(ass, 1100).save(os.path.join(si, 'assinatura.webp'), 'WEBP', quality=88, method=6)
    larg(ass, 1100).save(os.path.join(si, 'assinatura.png'), optimize=True)
    larg(R, 200).save(os.path.join(si, 'r-dourado.png'), optimize=True)
    rm = larg(R, 200); marinho = Image.new('RGBA', rm.size, NAVY + (255,)); marinho.putalpha(rm.getchannel('A'))
    marinho.save(os.path.join(si, 'r-marinho.png'), optimize=True)
    icone(R, 64, pad=.12).save(os.path.join(si, 'favicon-64.png'))
    icone(R, 32, pad=.1, borda=False).save(os.path.join(si, 'favicon-32.png'))
    icone(R, 180, pad=.16, cheio=True, borda=False).convert('RGB').save(os.path.join(si, 'apple-touch-icon.png'))
    og = fundo_marinho(1200, 630); lg = larg(logo, 1000); og.alpha_composite(lg, ((1200 - lg.width) // 2, (630 - lg.height) // 2))
    og.convert('RGB').save(os.path.join(si, 'compartilhar-1200x630.jpg'), quality=88)
    # fundo e kits recortados do modelo do site
    m = cv2.imread(F('marca', 'fontes', 'modelo-site.png'))
    cv2.imwrite(os.path.join(si, 'bg-biblia.jpg'), limpa_trecho(m, 0, 165, 560, 440, [(390, 0, 560, 200), (0, 0, 300, 20)]), [cv2.IMWRITE_JPEG_QUALITY, 90])
    cv2.imwrite(os.path.join(si, 'bg-muralha.jpg'), limpa_trecho(m, 1060, 86, 1536, 440, [(0, 0, 120, 220)]), [cv2.IMWRITE_JPEG_QUALITY, 90])
    for nome, (x0, x1) in zip(('kit-essencial', 'kit-completo', 'kit-especial'), ((34, 491), (540, 996), (1045, 1504))):
        cv2.imwrite(os.path.join(si, nome + '.jpg'), m[494:805, x0:x1], [cv2.IMWRITE_JPEG_QUALITY, 90])
    print('marca gerada')


if __name__ == '__main__':
    main()
