"""Find CV passages for recruiter review without inferring years or scores."""
import re
import unicodedata
from collections import deque

from core.structured_matching import has_scoped_duration, match_experience_field

WORK_HEADERS = {
    'kinh nghiem', 'kinh nghiem lam viec', 'kinh nghiem nghe nghiep',
    'kinh nghiem chuyen mon', 'kinh nghiem cong viec', 'kinh nghiem cong tac', 'qua trinh cong tac',
    'qua trinh lam viec', 'lich su lam viec', 'employment history',
    'professional experience', 'work experience', 'working experience',
    'work history', 'career history', 'experience', 'professional background',
}
OTHER_HEADERS = {
    'hoc van', 'trinh do hoc van', 'qua trinh hoc tap', 'giao duc', 'education',
    'academic background', 'qualifications', 'hoc van ky nang', 'du an', 'du an ca nhan', 'project', 'projects',
    'personal projects', 'project experience', 'projects and publications', 'publications',
    'do an', 'do an tot nghiep', 'du an va cong bo', 'ky nang', 'technical skills', 'skills',
    'chung chi', 'chung chi va giai thuong', 'certifications', 'awards', 'giai thuong',
    'so thich', 'interests', 'nguoi tham chieu', 'references', 'activities', 'hoat dong',
}
YEAR = r'(?:19|20)\d{2}'
MONTH = r'(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
DATE = rf'(?:{MONTH}\.?\s+{YEAR}|(?:0?[1-9]|1[0-2])\s*[/.-]\s*{YEAR}|{YEAR}(?:\s*[/.-]\s*(?:0?[1-9]|1[0-2]))?)'
WORK_PERIOD = re.compile(rf'\b{DATE}\s*(?:[-–—−]|\bto\b|\bden\b|\btoi\b)\s*(?:{DATE}|present|current|now|hien tai|den nay|nay)\b')
DURATION = re.compile(r'(?<!\d)\d+(?:[.,]\d+)?\s*\+?\s*(?:nam|thang|years?|yrs?|months?)\b')
WORK_WORDS = re.compile(r'\b(?:kinh nghiem|lam viec|lam|su dung|experience|worked|working|using)\b')
EXCLUDED_WORDS = re.compile(r'\b(?:internship|thuc tap|university|dai hoc|school|truong|personal project|du an ca nhan)\b')
INLINE_CONTEXT = re.compile(r'\b(?:cong ty|tap doan|employed|worked|inc|ltd|corporation)\b')
LIMIT = 12


def fold(text):
    text = unicodedata.normalize('NFKD', text.casefold()).replace('đ', 'd')
    return ' '.join(''.join(c for c in text if not unicodedata.combining(c)).split())


def find_experience_passages(segments):
    passages, seen = [], set()
    fallback, scoped = [], []
    section = None
    for segment in segments:
        previous = deque(maxlen=2)
        lines = [line.strip() for line in segment['text'].splitlines() if line.strip()]
        consumed_line = -1
        for idx, line in enumerate(lines):
            if idx == consumed_line:
                continue
            normalized = fold(line).strip(' •●▪#:-|.()[]')
            if normalized in WORK_HEADERS or normalized in OTHER_HEADERS:
                section = 'work' if normalized in WORK_HEADERS else 'other'
                previous.clear()
                if section == 'work' and len(fallback) < LIMIT:
                    excerpt = [line]
                    for following in lines[idx + 1:idx + 3]:
                        if fold(following).strip(' •●▪#:-|.()[]') in WORK_HEADERS | OTHER_HEADERS:
                            break
                        excerpt.append(following)
                    if len(excerpt) > 1:
                        fallback.append({
                            'kind': 'work_section', 'text': '\n'.join(excerpt)[:500],
                            'location': segment['location'], 'extraction': segment.get('extraction'),
                        })
                continue
            snippet, kind = line, None
            explicit = match_experience_field(line, lines[idx + 1] if idx + 1 < len(lines) else '')
            if explicit:
                kind = 'explicit'
                snippet = explicit[0].strip()
                if len(snippet) > len(line):
                    consumed_line = idx + 1
            elif has_scoped_duration(line):
                kind = 'scoped_duration'
            elif section != 'other' and DURATION.search(normalized) and (section == 'work' or WORK_WORDS.search(normalized)) and not EXCLUDED_WORDS.search(normalized):
                kind = 'duration'
            elif section != 'other':
                period_kind = 'work_period' if section == 'work' or INLINE_CONTEXT.search(normalized) else 'date_needs_review'
                if WORK_PERIOD.search(normalized):
                    kind = period_kind
                elif idx + 1 < len(lines) and re.search(r'(?:[-–—−]|\bto|\bden|\btoi)\s*$', normalized):
                    if WORK_PERIOD.search(fold(line + ' ' + lines[idx + 1])):
                        snippet += '\n' + lines[idx + 1]
                        kind = period_kind
                if kind == 'work_period' and previous:
                    snippet = '\n'.join(('\n'.join(previous)[-200:], snippet))
            previous.append(line)
            if kind is None:
                continue
            snippet = snippet[:500] + '…' if len(snippet) > 500 else snippet
            key = (segment['location'], fold(snippet))
            if key in seen:
                continue
            if kind == 'scoped_duration':
                destination = scoped
            else:
                destination = fallback if kind == 'date_needs_review' else passages
            if len(destination) >= LIMIT:
                continue
            seen.add(key)
            destination.append({
                'kind': kind, 'text': snippet, 'location': segment['location'],
                'extraction': segment.get('extraction'),
            })
            if len(passages) >= LIMIT:
                return passages
    return ((passages or fallback) + scoped)[:LIMIT]
