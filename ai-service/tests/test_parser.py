import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf
from docx import Document

LAB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LAB))
from core.document_parser import MAX_BYTES, OCR_DATA, ParseError, parse_bytes, parse_file
from core.experience_review import find_experience_passages
from core.structured_matching import extract_experience


class ParserTests(unittest.TestCase):
    def scanned_pdf(self):
        with pymupdf.open() as original:
            original.new_page().insert_text((60, 90), 'Backend Engineer Python SQL', fontsize=22)
            image = original[0].get_pixmap(dpi=200).tobytes('png')
        with pymupdf.open() as scan:
            page = scan.new_page()
            page.insert_image(page.rect, stream=image)
            return scan.tobytes(deflate=True)

    @unittest.skipUnless((OCR_DATA / 'eng.traineddata').is_file() and (OCR_DATA / 'vie.traineddata').is_file(), 'Run tools/Setup-Ocr.py for real OCR check')
    def test_real_scan_ocr_preserves_source_and_marks_evidence(self):
        import hashlib
        data = self.scanned_pdf()
        with patch.dict('os.environ', {'TESSDATA_PREFIX': str(OCR_DATA)}):
            result = parse_bytes(data, 'scan.pdf')
        self.assertIn('Python', result['raw_text'])
        self.assertIn('SQL', result['raw_text'])
        self.assertEqual(result['segments'][0]['extraction'], 'ocr')
        self.assertEqual(result['parser']['ocr']['pages'], [1])
        self.assertEqual(result['sha256'], hashlib.sha256(data).hexdigest())

    def test_scan_missing_configuration_is_not_reported_as_corrupt(self):
        with patch.dict('os.environ', {'TESSDATA_PREFIX': str(LAB / 'missing-ocr-data')}):
            self.assert_code('ocr_unavailable', self.scanned_pdf(), 'scan.pdf')

    def test_digital_pdf_never_uses_ocr(self):
        with pymupdf.open() as doc:
            doc.new_page().insert_text((72, 72), 'Digital C# CV')
            with patch('core.document_parser.ocr_page', side_effect=AssertionError('Unexpected OCR')):
                result = parse_bytes(doc.tobytes(), 'digital.pdf')
        self.assertEqual(result['parser']['ocr']['pages'], [])

    def test_two_column_pdf_extracts_a_standalone_field_at_the_same_height(self):
        with pymupdf.open() as doc:
            page = doc.new_page()
            page.insert_text((45, 80), 'Backend developer')
            page.insert_text((340, 80), 'Total Experience: 6.2 years')
            result = parse_bytes(doc.tobytes(), 'two-columns.pdf')
        segments = result['segments']
        experience = extract_experience(segments)
        self.assertEqual(experience['scopes']['total'], {'status': 'explicit', 'years': 6.2})
        item, = experience['evidence']
        self.assertEqual(item['location'], 'page:1')
        self.assertEqual(segments[0]['text'][item['start']:item['end']], item['matched_text'])
        self.assertIn('Backend developer', result['raw_text'])
        self.assertEqual(find_experience_passages(segments), [{
            'kind': 'explicit', 'text': 'Total Experience: 6.2 years',
            'location': 'page:1', 'extraction': 'native',
        }])

    def test_two_column_pdf_reports_conflicting_standalone_values(self):
        with pymupdf.open() as doc:
            page = doc.new_page()
            page.insert_text((45, 80), 'Total Experience: 3 years')
            page.insert_text((340, 80), 'Total Experience: 5 years')
            result = parse_bytes(doc.tobytes(), 'conflicting-columns.pdf')
        experience = extract_experience(result['segments'])
        self.assertEqual(experience['scopes']['total'], {'status': 'conflicting', 'years': None})

    def test_two_column_pdf_does_not_promote_inexact_or_inline_experience(self):
        with pymupdf.open() as doc:
            page = doc.new_page()
            page.insert_text((45, 80), 'Backend developer')
            page.insert_text((340, 80), 'Total Experience: 6+ years')
            page.insert_text((45, 100), 'Minimum Total Experience: 4 years')
            result = parse_bytes(doc.tobytes(), 'two-columns-inexact.pdf')
        self.assertEqual(extract_experience(result['segments'])['scopes']['total'],
                         {'status': 'unknown', 'years': None})

    def test_ocr_failure_does_not_return_partial_digital_cv(self):
        with pymupdf.open(stream=self.scanned_pdf(), filetype='pdf') as doc:
            doc.new_page().insert_text((72, 72), 'Digital page')
            with patch('core.document_parser.ocr_page', side_effect=ParseError('ocr_failed', 'OCR failed')):
                self.assert_code('ocr_failed', doc.tobytes(deflate=True), 'mixed.pdf')

    def test_large_scan_rejected_before_rendering(self):
        with pymupdf.open() as doc:
            doc.new_page(width=5000, height=5000).draw_rect(pymupdf.Rect(1, 1, 10, 10))
            with patch.dict('os.environ', {'TESSDATA_PREFIX': str(OCR_DATA)}):
                with patch('pathlib.Path.is_file', return_value=True):
                    self.assert_code('ocr_limit', doc.tobytes(), 'large.pdf')

    def assert_code(self, code, data, name):
        with self.assertRaises(ParseError) as raised:
            parse_bytes(data, name)
        self.assertEqual(raised.exception.code, code)

    def test_docx_order_unicode_and_nested_table(self):
        doc = Document()
        doc.add_paragraph('Nguyễn Văn An — C#, C++, .NET')
        cell = doc.add_table(rows=1, cols=1).cell(0, 0)
        cell.text = 'SQL Server'
        cell.add_table(rows=1, cols=1).cell(0, 0).text = 'Docker'
        doc.add_paragraph('5.5 năm kinh nghiệm')
        buffer = io.BytesIO()
        doc.save(buffer)
        result = parse_bytes(buffer.getvalue(), '../../cv.docx')
        self.assertEqual(result['source_name'], 'cv.docx')
        self.assertEqual(result['raw_text'].splitlines(),
                         ['Nguyễn Văn An — C#, C++, .NET', 'SQL Server', 'Docker', '5.5 năm kinh nghiệm'])
        self.assertIn('/cell:1', result['segments'][1]['location'])

    def test_all_sample_docx(self):
        paths = [p for p in (LAB.parent / 'data/sample_cvs').glob('*.docx') if not p.name.startswith('~$')]
        self.assertEqual(len(paths), 20)
        for path in paths:
            with self.subTest(path=path.name):
                result = parse_file(path)
                self.assertGreater(len(result['raw_text']), 100)
                self.assertEqual(result['raw_text'], '\n'.join(s['text'] for s in result['segments']))

    def test_pdf_pages_and_blank_warning(self):
        with pymupdf.open() as doc:
            doc.new_page().insert_text((72, 72), 'C# ASP.NET Core - 5 years')
            doc.new_page()
            doc.new_page().insert_text((72, 72), 'Docker SQL Server')
            result = parse_bytes(doc.tobytes(), 'cv.pdf')
        self.assertEqual([s['location'] for s in result['segments']], ['page:1', 'page:3'])
        self.assertIn('C# ASP.NET', result['raw_text'])
        self.assertTrue(any('Trang 2' in w for w in result['warnings']))

    def test_empty_pdf_and_docx(self):
        with pymupdf.open() as doc:
            doc.new_page()
            self.assert_code('no_text', doc.tobytes(), 'empty.pdf')
        buffer = io.BytesIO()
        Document().save(buffer)
        self.assert_code('no_text', buffer.getvalue(), 'empty.docx')

    def test_pdf_exporter_leading_whitespace_preserves_original_hash(self):
        import hashlib
        with pymupdf.open() as doc:
            doc.new_page().insert_text((72, 72), 'Backend C# SQL Server')
            pdf = doc.tobytes()
        for prefix in (b'\n', b' \t\r\n\f'):
            content = prefix + pdf
            parsed = parse_bytes(content, 'exported.pdf')
            self.assertIn('Backend C# SQL Server', parsed['raw_text'])
            self.assertEqual(parsed['sha256'], hashlib.sha256(content).hexdigest())
            self.assertEqual(parsed['size_bytes'], len(content))
        for prefix in (b'MZ', b'<html>', b'\x00', b' ' * 1024):
            self.assert_code('invalid_file', prefix + pdf, 'disguised.pdf')

    def test_encrypted_pdf(self):
        with pymupdf.open() as doc:
            doc.new_page().insert_text((72, 72), 'Private')
            data = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256,
                              owner_pw='owner', user_pw='test-password')
        self.assert_code('encrypted_pdf', data, 'locked.pdf')

    def test_bad_inputs(self):
        self.assert_code('unsupported_type', b'data', 'cv.doc')
        self.assert_code('empty_file', b'', 'cv.pdf')
        self.assert_code('file_too_large', b'x' * (MAX_BYTES + 1), 'cv.pdf')
        self.assert_code('invalid_file', b'not a PDF', 'cv.pdf')
        self.assert_code('invalid_file', b'broken ZIP', 'cv.docx')

    def test_missing_dependency_no_fallback(self):
        with patch.dict(sys.modules, {'pymupdf': None}):
            self.assert_code('missing_dependency', b'%PDF-1.7\n', 'cv.pdf')

    def test_archive_limit(self):
        doc = Document()
        doc.add_paragraph('example')
        buffer = io.BytesIO()
        doc.save(buffer)
        with patch('core.document_parser.MAX_UNPACKED', 1):
            self.assert_code('archive_too_large', buffer.getvalue(), 'cv.docx')


if __name__ == '__main__':
    unittest.main()
