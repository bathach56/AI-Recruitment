"""Extract source text with bounded local OCR; never generate CV content."""
import hashlib
import io
import logging
import os
import re
import time
import zipfile
from importlib.metadata import version
from pathlib import Path

from core.structured_matching import match_experience_field

MAX_BYTES = 10 * 1024 * 1024
MAX_UNPACKED = 50 * 1024 * 1024
OCR_DATA = Path(__file__).resolve().parents[2] / '.cache/ocr/tessdata'
LOG = logging.getLogger(__name__)


def read_native_pdf_text(page, flags):
    textpage = page.get_textpage(flags=flags)
    text = page.get_text('text', textpage=textpage, sort=True)
    # In sorted text PyMuPDF pads text from different columns onto the same row.
    # Restore a field boundary only when the source line is already a complete,
    # labelled duration. Keep the normal reading order for the rest of the page.
    physical_lines = page.get_text('text', textpage=textpage, sort=False).splitlines()
    fields = set()
    for line in physical_lines:
        field = match_experience_field(line)
        if field and field['label']:
            fields.add(r'[ \t]+'.join(re.escape(word) for word in line.split()))
    if fields:
        alternatives = '|'.join(sorted(fields, key=lambda field: (-len(field), field)))
        padded_field = re.compile(rf'(^| {{4,}})({alternatives})(?= {{4,}}|$)')
        text = '\n'.join(
            line if match_experience_field(line)
            else padded_field.sub(lambda match: f'{match[1]}\n{match[2]}\n', line)
            for line in text.split('\n')
        )
    return text.strip()


def ocr_page(page):
    directory = Path(os.environ.get('TESSDATA_PREFIX') or OCR_DATA)
    if not all((directory / f'{lang}.traineddata').is_file() for lang in ('eng', 'vie')):
        raise ParseError('ocr_unavailable', 'PDF cần OCR nhưng thiếu dữ liệu Việt/Anh. Chạy tools/Setup-Ocr.py rồi khởi động lại Python.')
    # Bound rendered image allocation before calling the native OCR engine.
    if page.rect.width * page.rect.height * (200 / 72) ** 2 > 24_000_000:
        raise ParseError('ocr_limit', 'Trang PDF quá lớn để OCR; giảm kích thước trang rồi thử lại.')
    tessdata = str(directory)
    if os.name == 'nt' and not tessdata.isascii():
        try:
            relative = os.path.relpath(directory)
            if relative.isascii():
                tessdata = relative
        except ValueError:
            # Windows cannot compute relative paths across drives.
            pass
    try:
        textpage = page.get_textpage_ocr(language='eng+vie', dpi=200, full=True, tessdata=tessdata)
        return page.get_text('text', textpage=textpage, sort=True).strip()
    except Exception as exc:
        LOG.exception('Local OCR failed on page %s', page.number + 1)
        raise ParseError('ocr_failed', 'Không thể OCR trang PDF. Kiểm tra dữ liệu ngôn ngữ và log Python.') from exc


class ParseError(ValueError):
    def __init__(self, code, message):
        self.code = code
        super().__init__(message)


def parse_bytes(content: bytes, filename: str) -> dict:
    started = time.perf_counter()
    suffix = Path(filename).suffix.lower()
    if suffix not in ('.pdf', '.docx'):
        raise ParseError('unsupported_type', 'Chỉ hỗ trợ PDF và DOCX; không hỗ trợ DOC cũ.')
    if not content:
        raise ParseError('empty_file', 'Tệp rỗng.')
    if len(content) > MAX_BYTES:
        raise ParseError('file_too_large', 'Tệp vượt quá 10 MiB.')
    segments, warnings, ocr_pages = [], [], []
    try:
        if suffix == '.pdf':
            import pymupdf
            # Allow bounded leading whitespace from PDF exporters. Do not strip
            # the original bytes: cross-reference offsets refer to that stream.
            if not content[:1024].lstrip(b' \t\r\n\f').startswith(b'%PDF-'):
                raise ParseError('invalid_file', 'Nội dung không có chữ ký PDF hợp lệ.')
            with pymupdf.open(stream=content, filetype='pdf') as document:
                if document.needs_pass:
                    raise ParseError('encrypted_pdf', 'PDF yêu cầu mật khẩu.')
                if len(document) > 200:
                    raise ParseError('too_many_pages', 'PDF vượt quá 200 trang.')
                for number, page in enumerate(document, 1):
                    text = read_native_pdf_text(page, pymupdf.TEXTFLAGS_TEXT)
                    used_ocr = False
                    if not text and (page.get_images() or page.get_drawings()):
                        if len(ocr_pages) >= 10 or time.perf_counter() - started > 60:
                            raise ParseError('ocr_limit', 'OCR vượt giới hạn 10 trang hoặc thời gian xử lý; hãy chia nhỏ PDF.')
                        text = ocr_page(page)
                        ocr_pages.append(number)
                        used_ocr = True
                    if text:
                        segments.append({'location': f'page:{number}', 'text': text,
                                         'extraction': 'ocr' if used_ocr else 'native'})
                    else:
                        warnings.append(f'Trang {number} không có văn bản đọc được sau trích xuất.')
            engine = {'name': 'PyMuPDF', 'version': version('PyMuPDF')}
            engine['ocr'] = {'engine': 'Tesseract', 'languages': 'eng+vie', 'dpi': 200, 'pages': ocr_pages}
            if ocr_pages:
                warnings.append('Đã OCR trang ' + ', '.join(map(str, ocr_pages)) + '; chữ nhận diện có thể sai, cần đối chiếu PDF gốc.')
            warnings.append('Thứ tự đọc PDF nhiều cột cần đối chiếu bản gốc; trang có sẵn văn bản không chạy OCR.')
        else:
            from docx import Document
            from docx.text.paragraph import Paragraph
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                infos = archive.infolist()
                if len(infos) > 2000 or sum(i.file_size for i in infos) > MAX_UNPACKED:
                    raise ParseError('archive_too_large', 'DOCX giải nén vượt giới hạn cho phép.')
                if 'word/document.xml' not in archive.namelist():
                    raise ParseError('invalid_file', 'ZIP không phải tài liệu DOCX.')
            document = Document(io.BytesIO(content))

            def visit(container, location):
                for index, block in enumerate(container.iter_inner_content(), 1):
                    loc = f'{location}/block:{index}'
                    if isinstance(block, Paragraph):
                        if block.text.strip():
                            segments.append({'location': loc, 'text': block.text.strip()})
                    else:
                        seen = set()
                        for row_index, row in enumerate(block.rows, 1):
                            for col_index, cell in enumerate(row.cells, 1):
                                # Merged cells are exposed repeatedly by python-docx.
                                if cell._tc not in seen:
                                    seen.add(cell._tc)
                                    visit(cell, f'{loc}/row:{row_index}/cell:{col_index}')
            visit(document, 'body')
            engine = {'name': 'python-docx', 'version': version('python-docx')}
            warnings.append('Chỉ đọc thân tài liệu và bảng; chưa đọc header/footer, textbox, ảnh hoặc tracked changes.')
    except ParseError:
        raise
    except ImportError as exc:
        raise ParseError('missing_dependency', 'Thiếu thư viện parser; cài requirements.txt của ai-service.') from exc
    except Exception as exc:
        raise ParseError('invalid_file', 'Không thể đọc tài liệu; file có thể hỏng hoặc sai định dạng.') from exc
    text = '\n'.join(segment['text'] for segment in segments)
    if not text.strip():
        raise ParseError('no_text', 'Không có văn bản đọc được sau trích xuất/OCR. Kiểm tra chất lượng bản gốc.')
    return {'source_name': filename.replace('\\', '/').rsplit('/', 1)[-1],
            'sha256': hashlib.sha256(content).hexdigest(), 'size_bytes': len(content),
            'parser': engine, 'raw_text': text, 'segments': segments, 'warnings': warnings,
            'processing_time_ms': round((time.perf_counter() - started) * 1000, 3)}


def parse_file(path: Path) -> dict:
    # Local trusted path only; an eventual upload API should call parse_bytes.
    with Path(path).open('rb') as stream:
        content = stream.read(MAX_BYTES + 1)
    return parse_bytes(content, Path(path).name)
