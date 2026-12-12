#!/usr/bin/env python3
"""
Gera os comentários clássicos (domínio público) em JSON para o Pequeno Dom.

Fonte: módulos SWORD da CrossWire Bible Society (https://www.crosswire.org/sword/).
Saída: <saida>/<mestre>/<USFM>.json  →  {"obra": ..., "c": {"<capítulo>": {"<versículo>": "nota"}}}

O Apps Script lê esses arquivos pelo GitHub Pages; assim os comentários não dependem
de sites que bloqueiam o Google (sacred-texts, Bible Hub).

Uso: python3 tools/gerar-comentarios.py dist/dados/comentarios [pasta-de-cache]
Requer: pip install pysword
"""
import io
import json
import os
import re
import sys
import urllib.request
import zipfile

from pysword.bible import SwordBible
from pysword import canons

MODULOS = [
    # (pasta no app, nomes possíveis do módulo na CrossWire, obra)
    ('wesley', ['Wesley'], "John Wesley, Explanatory Notes upon the Whole Bible (1754-1765)"),
    ('spurgeon', ['TDavid', 'Spurgeon', 'TreasuryDavid'], "C. H. Spurgeon, The Treasury of David (1869-1885)"),
]
REPOS = [
    'https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/{}.zip',
    'https://ftp.crosswire.org/pub/sword/packages/rawzip/{}.zip',
    'https://www.crosswire.org/ftpmirror/pub/sword/atticpackages/rawzip/{}.zip',
]
USFM = ('GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN '
        'HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI '
        '2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV').split()


def baixar(nome, cache):
    destino = os.path.join(cache, nome + '.zip')
    if os.path.exists(destino) and os.path.getsize(destino) > 1000:
        return open(destino, 'rb').read()
    for modelo in REPOS:
        url = modelo.format(nome)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'PequenoDom/1.0 (+github.com/grasimorais09-crypto/pequeno-dom)'})
            dados = urllib.request.urlopen(req, timeout=60).read()
            if dados[:2] == b'PK':
                os.makedirs(cache, exist_ok=True)
                open(destino, 'wb').write(dados)
                print('  baixado', url, len(dados), 'bytes')
                return dados
        except Exception as e:  # tenta o próximo endereço
            print('  falhou', url, '-', e)
    return None


def ler_conf(texto):
    conf = {}
    for linha in texto.splitlines():
        m = re.match(r'^\s*([A-Za-z]+)\s*=\s*(.*?)\s*$', linha)
        if m and m.group(1) not in conf:
            conf[m.group(1)] = m.group(2)
    return conf


def limpar(t):
    t = re.sub(r'<[^>]+>', ' ', t or '')
    t = t.replace('&nbsp;', ' ').replace('&amp;', '&').replace('&quot;', '"').replace('&lt;', '<').replace('&gt;', '>')
    return re.sub(r'\s+', ' ', t).strip()


def gerar(pasta, nomes, obra, saida, cache):
    for nome in nomes:
        dados = baixar(nome, cache)
        if not dados:
            continue
        tmp = os.path.join(cache, 'mod_' + nome)
        zipfile.ZipFile(io.BytesIO(dados)).extractall(tmp)
        confs = [os.path.join(tmp, 'mods.d', f) for f in os.listdir(os.path.join(tmp, 'mods.d')) if f.endswith('.conf')]
        conf = ler_conf(open(confs[0], encoding='utf-8', errors='replace').read())
        print('  conf:', {k: conf.get(k) for k in ('ModDrv', 'DataPath', 'SourceType', 'Encoding', 'BlockType', 'CompressType', 'Versification')})
        drv = (conf.get('ModDrv') or '').lower()
        if drv not in ('zcom', 'zcom4', 'ztext', 'ztext4', 'rawcom', 'rawtext', 'rawcom4', 'rawtext4'):
            print('  formato não suportado:', drv)
            continue
        tipo = {'zcom': 'ztext', 'zcom4': 'ztext4', 'rawcom': 'rawtext', 'rawcom4': 'rawtext4'}.get(drv, drv)
        caminho = os.path.join(tmp, re.sub(r'^\./', '', conf['DataPath']).rstrip('/'))
        if not os.path.isdir(caminho):
            caminho = os.path.dirname(caminho)
        versif = (conf.get('Versification') or 'KJV').lower()
        kw = dict(module_type=tipo, versification=versif if versif in canons.canons else 'kjv',
                  encoding='utf-8' if (conf.get('Encoding') or '').upper() == 'UTF-8' else 'latin-1',
                  source_type=conf.get('SourceType') or 'ThML')
        if tipo.startswith('ztext'):
            kw['block_type'] = (conf.get('BlockType') or 'BOOK').upper()
            kw['compress_type'] = (conf.get('CompressType') or 'ZIP').upper()
        modulo = SwordBible(caminho, **kw)
        livros = canons.canons['kjv']['ot'] + canons.canons['kjv']['nt']
        os.makedirs(os.path.join(saida, pasta), exist_ok=True)
        total = 0
        for i, livro in enumerate(livros):
            osis, caps = livro[1], livro[3]
            out = {}
            for c, nv in enumerate(caps, start=1):
                anterior = None
                for v in range(1, nv + 1):
                    try:
                        t = limpar(modulo.get(books=[osis], chapters=[c], verses=[v], clean=True, join=' '))
                    except Exception:
                        t = ''
                    if not t or t == anterior:  # notas "ligadas" a vários versículos aparecem repetidas
                        continue
                    anterior = t
                    out.setdefault(str(c), {})[str(v)] = t
                    total += 1
            if out:
                with open(os.path.join(saida, pasta, USFM[i] + '.json'), 'w', encoding='utf-8') as f:
                    json.dump({'obra': obra, 'fonte': 'CrossWire SWORD: ' + nome, 'c': out}, f, ensure_ascii=False, separators=(',', ':'))
        amostra = os.path.join(saida, pasta, 'PSA.json')
        if os.path.exists(amostra):
            j = json.load(open(amostra, encoding='utf-8'))
            c23 = j['c'].get('23', {})
            print('  amostra Sl 23 -> versículos com nota:', list(c23.keys()))
            for k in list(c23.keys())[:2]:
                print('   [%s] %d chars: %s' % (k, len(c23[k]), c23[k][:1500]))
        print('  %s: %d notas' % (pasta, total))
        if total:
            return True
    print('  %s: módulo não encontrado' % pasta)
    return False


def main():
    saida = sys.argv[1] if len(sys.argv) > 1 else 'dist/dados/comentarios'
    cache = sys.argv[2] if len(sys.argv) > 2 else '.cache-sword'
    feitos = []
    for pasta, nomes, obra in MODULOS:
        print('Gerando', pasta)
        if gerar(pasta, nomes, obra, saida, cache):
            feitos.append(pasta)
    with open(os.path.join(saida, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump({'mestres': feitos}, f)
    print('Prontos:', feitos)
    if 'wesley' not in feitos:
        sys.exit('Wesley não foi gerado.')


if __name__ == '__main__':
    main()
