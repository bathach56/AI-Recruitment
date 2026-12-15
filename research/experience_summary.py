"""Experimental extraction of self-reported, profession-scoped CV summaries."""
import re

from train_total_experience import read_amount

SUMMARY_HEADING = re.compile(
    r'(?:professional |career |profile )?summary|professional profile|'
    r'(?:work|professional) experience', re.I
)
AMOUNT = r'\d+(?:[.,]\d+)?\s*(?:years?|months?)'
EXPERIENCE_CLAIM = re.compile(
    rf'^I (?:currently )?have {AMOUNT} of (?:professional |work )?experience '
    r'(?:working |practising |practicing )?in (?:the )?'
    r'[\w &/-]{2,48}?\s+(?:sector|industry|profession)\b',
    re.I,
)
CAREER_ACTIVITY = re.compile(
    rf"^For {AMOUNT},? I(?: have|['’]ve) "
    r'(?:worked|built|developed|designed|delivered|led|created|managed|provided|turned)\b',
    re.I,
)
WORK_OUTPUT = re.compile(
    r'\b(?:production systems|software (?:products|systems|applications)|'
    r'professional services|business operations|client engagements)\b',
    re.I,
)
LIMITED_SCOPE = re.compile(
    r'\b(?:internship|volunteer(?:ing)?|coursework|student|training|'
    r'personal projects?|side projects?|hobby|part-time|with (?:the )?tool|'
    r'using|practising with|practicing with|only|specifically|'
    r'looking for|seeking|required|need|since|'
    r'within (?:a|the|one) (?:company|team|role))\b',
    re.I,
)
END_OF_SENTENCE = re.compile(r'(?<=[.!?])\s+(?=[A-Z])')


def extract_career_summary(segments):
    """Return scoped evidence only from the opening claim of a recognised section."""
    evidence = []
    for segment in segments:
        lines = [line.strip() for line in segment['text'].splitlines() if line.strip()]
        for index, line in enumerate(lines[:-1]):
            if not SUMMARY_HEADING.fullmatch(line.rstrip(':')):
                continue
            # Cover wrapping in the PDF text layer while excluding following sentences.
            statement = END_OF_SENTENCE.split(' '.join(lines[index + 1:index + 4]), maxsplit=1)[0]
            if LIMITED_SCOPE.search(statement):
                continue
            if not (EXPERIENCE_CLAIM.match(statement)
                    or (CAREER_ACTIVITY.match(statement) and WORK_OUTPUT.search(statement))):
                continue
            years = read_amount(statement)
            if years is not None:
                evidence.append({'location': segment['location'], 'years': years,
                                 'scope': 'career_summary', 'section': line.rstrip(':')})
    distinct = {item['years'] for item in evidence}
    return {'years': next(iter(distinct)) if len(distinct) == 1 else None,
            'status': 'explicit' if len(distinct) == 1 else 'conflicting' if distinct else 'unknown',
            'evidence': evidence}
