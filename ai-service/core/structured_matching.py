"""Auditable requirement coverage and conservative explicit experience fields."""
import math
import re

from core.text_features import SkillEvidence

VERSION = 'structured-matching-v1.5'
# Only explicit fields or standalone durations. Narrative years and date ranges
# cannot establish total/relevant experience reliably without additional review.
EXPERIENCE = re.compile(
    r'\s*(?P<label>Số\s+năm\s+kinh\s+nghiệm|Tổng\s+kinh\s+nghiệm|Kinh\s+nghiệm\s+liên\s+quan|'
    r'Total\s+(?:(?:work|professional)\s+)?experience|Relevant\s+experience)'
    r'(?:\s*(?P<label_unit>\(years?\)|\(months?\)))?(?:\s*[:–—]\s*|\s+-\s+|\s+)'
    r'(?P<years>\d+(?:[.,]\d+)?)(?:\s*(?P<unit>năm|years?|yrs?\.?|tháng|months?))?\s*[.]?\s*', re.I)
TOTAL_EXPERIENCE_HEADER = re.compile(
    r'\s*Total\s+(?:(?:work|professional)\s+)?experience(?:\s*\((?:years?|months?)\))?\s*:?\s*', re.I)
PLAIN_EXPERIENCE = re.compile(
    r'\s*(?P<years>\d+(?:[.,]\d+)?)\s*(?P<unit>năm|years?|tháng|months?)'
    r'\s+(?:kinh\s+nghiệm(?:\s+làm\s+việc)?|(?:of\s+)?(?:work\s+)?experience)\s*[.]?\s*', re.I)
EXPERIENCE_DURATION = r'\d+(?:[.,]\d+)?[ \t]*\+?[ \t]*(?:years?|yrs?|months?|năm|tháng)\b'
CONTEXT_DURATION = re.compile(r'(?<![\w.,])' + EXPERIENCE_DURATION, re.I)
LABELLED_DURATION = re.compile(
    r'^[ \t]*(?:[-*•●▪][ \t]*)?(?P<label>\S[^\r\n]{0,100}?)'
    r'(?:[ \t]*[:：|–—-][ \t]*|[ \t]{2,}|\t)' + EXPERIENCE_DURATION,
    re.I,
)
CAREER_DURATION_LABEL = re.compile(
    r'(?:length of (?:my )?)?(?:total|overall|aggregate|cumulative|entire|complete) '
    r'(?:(?:professional|working|work|employment) )?(?:employment|work|career|tenure|experience)'
    r'(?:[ \t]*\((?:years?|months?)\))?'
    r'|(?:tổng|toàn bộ) (?:thời (?:gian|lượng) )?'
    r'(?:kinh nghiệm(?: làm việc)?|làm việc|công tác|đi làm|nghề nghiệp)'
    r'(?: tính theo thời gian làm thực tế)?',
    re.I,
)
DURATION_SCOPE_TAIL = re.compile(
    r'[ \t]+(?:(?:(?:of[ \t]+)?(?:professional[ \t]+|work[ \t]+)?experience|kinh nghiệm)[ \t]+)?'
    r'(?:working[ \t]+)?'
    r'(?:in\b(?![ \t]+(?:total|all|aggregate)\b)|with\b|using\b|với\b|dùng\b|sử dụng\b)',
    re.I,
)

VI_TOTAL_SENTENCE = re.compile(
    r'^[ \t]*(?:Tổng kinh nghiệm|Số năm kinh nghiệm)[ \t]*:[ \t]*'
    r'\d+(?:[.,]\d+)?[ \t]*(?:năm|tháng)\.(?=[ \t]+\S)', re.I)


def match_experience_field(line, following=''):
    field = line
    # Keep the exact span, even if a second sentence follows on the same line.
    sentence = VI_TOTAL_SENTENCE.match(line)
    if sentence:
        if re.search(r'(?:Tổng kinh nghiệm|Số năm kinh nghiệm|Kinh nghiệm liên quan|'
                     r'Total experience|Relevant experience)\s*:', line[sentence.end():], re.I):
            return None
        field = sentence[0]
    elif TOTAL_EXPERIENCE_HEADER.fullmatch(line) and following:
        field = line + '\n' + following if not line.endswith(('\r', '\n')) else line + following
    match = EXPERIENCE.fullmatch(field) or PLAIN_EXPERIENCE.fullmatch(field)
    if match and (match.groupdict().get('unit') or match.groupdict().get('label_unit')):
        return match
    return None


def has_scoped_duration(text):
    """Find labelled durations attached to a skill or another limited scope."""
    for line in text.splitlines():
        row = LABELLED_DURATION.match(line)
        if row and not match_experience_field(line) and not CAREER_DURATION_LABEL.fullmatch(row['label'].strip()):
            return True
        if any(DURATION_SCOPE_TAIL.match(line, amount.end()) for amount in CONTEXT_DURATION.finditer(line)):
            return True
    return False


def extract_experience(segments):
    evidence = []
    for index, segment in enumerate(segments):
        offset = 0
        covered_until = 0
        # PDF segments contain whole pages, DOCX segments contain paragraphs.
        # Accept the same standalone labelled field on either source; never
        # infer years from narrative sentences or date intervals.
        lines = segment['text'].splitlines(keepends=True)
        for line_index, line in enumerate(lines):
            start = offset
            offset += len(line)
            if start < covered_until:
                continue
            match = match_experience_field(line, lines[line_index + 1] if line_index + 1 < len(lines) else '')
            if match is None:
                continue
            groups = match.groupdict()
            unit = groups.get('unit') or groups.get('label_unit')
            label = ' '.join((groups.get('label') or '').casefold().split())
            scope = 'relevant' if label in {'kinh nghiệm liên quan', 'relevant experience'} else 'total'
            amount = float(match['years'].replace(',', '.'))
            years = amount / 12 if unit.casefold().strip('()') in ('tháng', 'month', 'months') else amount
            if not math.isfinite(years):
                continue
            covered_until = start + match.end()
            evidence.append({'scope': scope, 'years': years,
                             'segment_index': index, 'location': segment['location'],
                             'start': start + match.start(), 'end': covered_until,
                             'matched_text': match[0]})
    scopes = {}
    for scope in ('total', 'relevant'):
        values = {e['years'] for e in evidence if e['scope'] == scope}
        status = 'unknown' if not values else 'explicit' if len(values) == 1 else 'conflicting'
        scopes[scope] = {'status': status, 'years': next(iter(values)) if len(values) == 1 else None}
    total, relevant = scopes['total']['years'], scopes['relevant']['years']
    if total is not None and relevant is not None and relevant > total:
        for value in scopes.values():
            value.update(status='conflicting', years=None)
    return {'scopes': scopes, 'evidence': evidence,
            'warnings': ['Self-reported fields, not verified employment history.',
                         'Narratives, date intervals and overlapping jobs are not inferred.',
                         'Relevant experience has not been verified against this JD.']}


def experience_match(extracted, required_years, scope='total'):
    if scope not in extracted['scopes']:
        raise ValueError('Unsupported experience scope')
    if required_years is not None and (isinstance(required_years, bool) or
            not isinstance(required_years, (int, float)) or
            not math.isfinite(required_years) or required_years < 0):
        raise ValueError('Required years must be a finite nonnegative number or None')
    candidate = extracted['scopes'][scope]
    years = candidate['years']
    score = None
    status = 'no_requirement' if required_years in (None, 0) else candidate['status']
    if required_years and years is not None:
        score = 100 * min(years / required_years, 1)
    return {'scope': scope, 'required_years': required_years, 'candidate_years': years,
            'status': status, 'score': score, 'formula': '100 * min(candidate_years / required_years, 1)',
            'assumption': 'Years coverage only; total years do not establish job relevance.'}


def match_skills(extractor: SkillEvidence, segments, required, optional, required_weight=1.5, optional_weight=1.0):
    for weight in (required_weight, optional_weight):
        if isinstance(weight, bool) or not isinstance(weight, (int, float)) or not math.isfinite(weight) or weight <= 0:
            raise ValueError('Weights must be finite and positive')
    features = extractor.extract(segments)
    canonical = {}
    aliases = {}
    for _, skill, _, alias in extractor.rules:
        for name in (skill['name'], skill['normalized']):
            canonical[name.casefold()] = skill['normalized']
        aliases.setdefault(alias.casefold(), set()).add(skill['normalized'])
    for alias, keys in aliases.items():
        if alias not in canonical and len(keys) == 1:
            canonical[alias] = next(iter(keys))
    rows, seen = [], set()
    for names, group, weight in ((required, 'required', required_weight), (optional, 'optional', optional_weight)):
        if not isinstance(names, list):
            raise ValueError('Requirements must be lists of nonempty strings')
        for name in names:
            if not isinstance(name, str) or not name.strip():
                raise ValueError('Requirements must be nonempty strings')
            key = canonical.get(name.strip().casefold())
            identity = key or 'unknown:' + name.strip().casefold()
            if identity in seen:
                continue
            seen.add(identity)
            evidence = [e for e in features['evidence'] if e['normalized'] == key]
            positive = any(e['status'] == 'mentioned' for e in evidence)
            uncertain = any(e['status'] == 'needs_review' for e in evidence)
            # Conflicting/ambiguous evidence stays reviewable, never auto-approved.
            status = 'needs_review' if key is None or uncertain else 'matched' if positive else 'not_found'
            rows.append({'requirement': name, 'normalized': key, 'group': group,
                         'weight': weight, 'status': status, 'evidence': evidence,
                         'earned_weight': weight if status == 'matched' else 0})
    denominator = sum(row['weight'] for row in rows)
    numerator = sum(row['earned_weight'] for row in rows)
    return {'version': VERSION, 'requirements': rows, 'earned_weight': numerator,
            'total_weight': denominator, 'score': 100 * numerator / denominator if denominator else None,
            'weights': {'required': required_weight, 'optional': optional_weight},
            'taxonomy_sha256': features['taxonomy_sha256'],
            'formula': '100 * earned_weight / total_weight',
            'warnings': ['Weights are initial assumptions, not experimentally optimized.',
                         'Score measures explicit mention coverage, not proficiency.',
                         'Unknown requirements remain in denominator and require review.',
                         'Not found does not mean the candidate lacks that skill.']}
