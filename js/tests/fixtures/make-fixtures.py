# 시험용 파일 만들기: python3 make-fixtures.py  (python-docx python-pptx openpyxl reportlab olefile 필요)
# docx · pptx · xlsx · pdf 는 라이브러리로, odt · hwpx 는 zip 으로, hwp(OLE)는 아래 작은 작성기로 만들고 olefile 로 구조를 따로 확인해요.
import zipfile, struct, zlib
from docx import Document
d = Document(); d.add_paragraph('1. 다음을 계산하시오. 3 + 4 × 2'); d.add_paragraph('① 10  ② 11  ③ 14'); t = d.add_table(rows=1, cols=2); t.rows[0].cells[0].text = '표 왼쪽'; t.rows[0].cells[1].text = '표 오른쪽'; d.save('sample.docx')
from pptx import Presentation
p = Presentation(); s = p.slides.add_slide(p.slide_layouts[1]); s.shapes.title.text = '슬라이드 제목'; s.placeholders[1].text = '본문 한 줄\n둘째 줄'; p.save('sample.pptx')
import openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = '문제'; ws.append(['번호', '문제', '정답']); ws.append([1, '2+3은?', 5]); ws.append([2, 'x+1=3 일 때 x는?', '2']); wb.save('sample.xlsx')
from reportlab.pdfgen import canvas
c = canvas.Canvas('sample.pdf'); c.drawString(72, 760, '1. What is 3 + 4?'); c.drawString(72, 740, '(1) 6  (2) 7  (3) 8'); c.save()
def zipw(name, files):
    with zipfile.ZipFile(name, 'w', zipfile.ZIP_DEFLATED) as z:
        for k, v in files.items(): z.writestr(k, v)
zipw('sample.odt', {'mimetype': 'application/vnd.oasis.opendocument.text', 'content.xml': '<?xml version="1.0"?><office:document-content xmlns:office="o" xmlns:text="t"><office:body><office:text><text:h>제목 줄</text:h><text:p>본문 <text:s text:c="2"/>끝</text:p><text:p>둘째 &amp; 줄</text:p></office:text></office:body></office:document-content>'})
zipw('sample.hwpx', {'mimetype': 'application/hwp+zip', 'Contents/section0.xml': '<?xml version="1.0"?><hs:sec xmlns:hs="s" xmlns:hp="p"><hp:p><hp:run><hp:t>한글 문서 첫 문단</hp:t></hp:run></hp:p><hp:p><hp:run><hp:t>둘째 문단 &lt;ok&gt;</hp:t></hp:run></hp:p><hp:p><hp:run><hp:equation><hp:script>x over 2</hp:script></hp:equation></hp:run></hp:p></hs:sec>'})
def rec(tag, level, data):
    size = len(data); h = (tag & 0x3ff) | ((level & 0x3ff) << 10) | ((min(size, 0xfff)) << 20)
    return struct.pack('<I', h) + (struct.pack('<I', size) if size >= 0xfff else b'') + data
section = lambda lines: b''.join(rec(66, 0, b'\0' * 22) + rec(67, 1, l.encode('utf-16le') + struct.pack('<H', 13)) for l in lines)
def cfb(streams):
    SS, MS, NO = 512, 64, 0xFFFFFFFF
    data = {1: streams['FileHeader'], 3: streams['Section0'], 4: streams['Section1']}
    big = {k: v for k, v in data.items() if len(v) >= 4096}; small = {k: v for k, v in data.items() if len(v) < 4096}
    mini = bytearray(); minifat = []; mstart = {}
    for k, v in small.items():
        n = (len(v) + MS - 1) // MS; mstart[k] = len(mini) // MS
        for i in range(n): minifat.append(mstart[k] + i + 1 if i < n - 1 else 0xFFFFFFFE)
        mini += v + b'\0' * (n * MS - len(v))
    sectors = [b'', b'', b'']   # 0 FAT · 1~2 디렉터리(항목 5개 = 640바이트라 섹터 2개)
    mf = b''.join(struct.pack('<I', x) for x in minifat); sectors.append(mf.ljust(SS, b'\xff')); mf_start = 3
    def add(b):
        n = max(1, (len(b) + SS - 1) // SS); st = len(sectors)
        for i in range(n): sectors.append(b[i * SS:(i + 1) * SS].ljust(SS, b'\0'))
        return st, n
    ms_start, ms_n = add(bytes(mini)) if mini else (0xFFFFFFFE, 0)
    chains = {}
    for k, v in big.items(): chains[k] = add(v)
    FAT = [NO] * 128; FAT[0] = 0xFFFFFFFD; FAT[1] = 2; FAT[2] = 0xFFFFFFFE; FAT[3] = 0xFFFFFFFE
    for st, n in list(chains.values()) + ([(ms_start, ms_n)] if ms_n else []):
        for i in range(n): FAT[st + i] = st + i + 1 if i < n - 1 else 0xFFFFFFFE
    assert len(sectors) <= 128
    sectors[0] = b''.join(struct.pack('<I', x) for x in FAT)
    def ent(name, typ, left, right, child, start, size):
        nb = name.encode('utf-16le') + b'\0\0'
        e = nb.ljust(64, b'\0') + struct.pack('<HBB', len(nb), typ, 1) + struct.pack('<III', left, right, child) + b'\0' * 36 + struct.pack('<II', start, size) + b'\0' * 4
        assert len(e) == 128, len(e); return e
    info = lambda k: (chains[k][0], len(data[k])) if k in big else (mstart[k], len(data[k]))
    dirb = (ent('Root Entry', 5, NO, NO, 1, ms_start if ms_n else 0xFFFFFFFE, len(mini)) + ent('FileHeader', 2, NO, 2, NO, *info(1)) + ent('BodyText', 1, NO, NO, 3, 0, 0)
                  + ent('Section0', 2, NO, 4, NO, *info(3)) + ent('Section1', 2, NO, NO, NO, *info(4))).ljust(2 * SS, b'\0'); sectors[1] = dirb[:SS]; sectors[2] = dirb[SS:]
    hdr = bytearray(512); hdr[0:8] = bytes([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1])
    struct.pack_into('<HHHHH', hdr, 24, 0x3E, 3, 0xFFFE, 9, 6); struct.pack_into('<I', hdr, 44, 1); struct.pack_into('<I', hdr, 48, 1)
    struct.pack_into('<I', hdr, 56, 4096); struct.pack_into('<I', hdr, 60, mf_start); struct.pack_into('<I', hdr, 64, 1); struct.pack_into('<I', hdr, 68, 0xFFFFFFFE); struct.pack_into('<I', hdr, 72, 0)
    for i in range(109): struct.pack_into('<I', hdr, 76 + i * 4, 0 if i == 0 else NO)
    return bytes(hdr) + b''.join(sectors)
hdrs = lambda flags: b'HWP Document File'.ljust(32, b'\0') + struct.pack('<II', 0x05000000, flags) + b'\0' * (256 - 40)
open('sample.hwp', 'wb').write(cfb({'FileHeader': hdrs(0), 'Section0': section(['한글 첫 문단 입니다', '둘째 문단: 3 + 4 = 7']), 'Section1': section(['큰 섹션 문단 %d' % i for i in range(400)])}))
def z(b): c = zlib.compressobj(wbits=-15); return c.compress(b) + c.flush()
open('sample-compressed.hwp', 'wb').write(cfb({'FileHeader': hdrs(1), 'Section0': z(section(['압축된 첫 문단'])), 'Section1': z(section(['압축 큰 섹션 %d' % i for i in range(600)]))}))
open('sample-cp949.txt', 'wb').write('1. 다음 중 알맞은 것은?\n① 가 ② 나'.encode('cp949'))
import olefile
for f in ('sample.hwp', 'sample-compressed.hwp'):
    o = olefile.OleFileIO(f); assert ['BodyText', 'Section0'] in o.listdir() and ['FileHeader'] in o.listdir(), o.listdir()
    assert o.openstream(['BodyText', 'Section0']).read(); print(f, '구조 확인(olefile):', o.listdir())
