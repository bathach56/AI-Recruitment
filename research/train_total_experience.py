"""Fine-tune a local multilingual encoder on exact total-experience evidence."""
import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path
from time import perf_counter

import numpy as np
import torch
from sentence_transformers import SentenceTransformer
from sklearn.metrics import classification_report, precision_recall_fscore_support
from torch import nn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'ai-service'))
from core.structured_matching import extract_experience

LABELS = ('total', 'skill', 'timeline', 'other')
SEED = 42

# Keep wording families in one split. Code examples are authored synthetic data.
# A total example includes its exact unit for the numeric extraction check.
TRAIN = {
    'total': [
        ('Total experience: {n} years', 'years'),
        ('Total work experience\n{n} months', 'months'),
        ('I have {n} years of professional experience overall.', 'years'),
        ('My total job tenure is {n} years.', 'years'),
        ('Professional background of {n} months in employment.', 'months'),
        ('Work experience in total: {n} yrs', 'years'),
        ('Tổng kinh nghiệm: {n} năm', 'years'),
        ('Tổng thời gian đi làm của tôi là {n} tháng.', 'months'),
        ('Tôi đã đi làm {n} năm.', 'years'),
        ('Kinh nghiệm làm việc tổng cộng {n} tháng.', 'months'),
        ('Số năm kinh nghiệm làm việc: {n} năm.', 'years'),
        ('Tổng số năm đi làm là {n} năm.', 'years'),
    ],
    'skill': [
        'I have {n} years of experience with {skill}.',
        'Hands-on experience using {skill}: {n} months.',
        'Used {skill} in production for {n} years.',
        'For {n} years I have worked specifically with {skill}.',
        '{n} months of professional experience in {skill}.',
        'Relevant experience with {skill} totals {n} years.',
        'Có {n} năm kinh nghiệm sử dụng {skill}.',
        'Tổng thời gian dùng {skill}: {n} tháng.',
        'Đã làm việc với {skill} được {n} năm.',
        'Kinh nghiệm chuyên về {skill}: {n} năm.',
        'Kinh nghiệm liên quan: {n} năm.',
    ],
    'timeline': [
        'Example Co | 01/2020 – 10/2022',
        '{skill} developer (Mar 2019 to Jun 2023)',
        'Employed from February 2021 until now.',
        'First job 2017–2019; next job 2019–2020.',
        'Công ty A, 03/2020 đến 08/2021',
        'Lập trình viên {skill} | 2021 đến nay',
        'Nhân viên chính thức từ tháng 3/2019 đến tháng 1/2021.',
        'Thời gian công tác: 2020 - 2022.',
        'Work history: 04/2018 to 07/2021.',
    ],
    'other': [
        'The job requires {n} years of experience.',
        'Minimum experience: {n} months in {skill}.',
        'Studied {skill} for {n} years.',
        '{n} years of internship experience in {skill}.',
        'Career goal: become a {skill} developer.',
        'I have over {n} years of experience.',
        'Total experience: 1–3 years.',
        'My university project lasted {n} months.',
        'JD yêu cầu {n} năm kinh nghiệm.',
        'Thực tập {skill} trong {n} tháng.',
        'Đã học {skill} trong {n} năm.',
        'Có khoảng {n} năm kinh nghiệm.',
        'Ngày tốt nghiệp: 05/2021.',
    ],
}

VALIDATION = {
    'total': [
        ('Cumulative working time: {n} months.', 'months'),
        ('I have spent {n} years in the workforce.', 'years'),
        ('Total number of years worked: {n} years.', 'years'),
        ('Thời gian làm việc cộng lại: {n} tháng.', 'months'),
        ('Đã đi làm chính thức được {n} năm.', 'years'),
    ],
    'skill': [
        'Experience in {skill} alone: {n} years.',
        'I spent {n} months maintaining {skill}.',
        'Số năm làm riêng với {skill} là {n} năm.',
        'Có {n} tháng triển khai hệ thống bằng {skill}.',
    ],
    'timeline': [
        'Jan 2016 through Feb 2019 — engineer.',
        'My current job began in September 2022.',
        '2022 – hiện tại: kỹ sư phần mềm.',
        'Giai đoạn làm việc: từ 10/2016 tới 12/2018.',
    ],
    'other': [
        'You should have at least {n} years of experience.',
        'My {skill} course took {n} months.',
        'Nearly {n} years of experience in total.',
        'Cần tuyển người có {n} năm làm việc.',
        'Đồ án {skill} kéo dài {n} tháng.',
    ],
}

TEST = {
    'total': [
        ('Overall time employed — {n} years.', 'years'),
        ('My paid career adds up to {n} months.', 'months'),
        ('Total professional experience (years): {n}', 'years'),
        ('TOTAL EXPERIENCE\n{n} months', 'months'),
        ('Total time on the job market is {n} years.', 'years'),
        ('Tôi có tổng cộng {n} năm đi làm.', 'years'),
        ('Cộng dồn thời gian đã đi làm là {n} tháng.', 'months'),
        ('Tính tất cả nơi đã làm, kinh nghiệm làm việc của tôi là {n} năm.', 'years'),
    ],
    'skill': [
        'My experience specifically in {skill} spans {n} years.',
        '{skill} was my primary tool for {n} months.',
        'Hands-on with {skill} for the past {n} years.',
        'Kinh nghiệm dùng {skill} cộng lại được {n} tháng.',
        'Tính riêng {skill}, tôi làm được {n} năm.',
    ],
    'timeline': [
        'Developer | Apr 2018 through Jul 2021.',
        'Employment period: 06/2019 — present.',
        'Công ty minh họa B (2017 – 2020).',
        'Từ 07/2018 tới 02/2020: nhân viên kỹ thuật.',
    ],
    'other': [
        'Total internship experience: {n} months.',
        'Target seniority is {n} years of work experience.',
        'More than {n} years in the workforce.',
        'I expect to finish my degree in {n} months.',
        'Tổng thời gian làm đồ án là {n} tháng.',
        'Vị trí này cần tối thiểu {n} năm đi làm.',
        'Tôi có hơn {n} năm kinh nghiệm.',
        'Total Experience: 2-4 years.',
    ],
}

AMOUNT = re.compile(r'(?<![\d.,-])(\d+(?:[.,]\d+)?)\s*(years?|yrs?\.?|months?|năm|tháng)\b', re.I)
HEADER_AMOUNT = re.compile(r'\((years?|months?)\)\s*[:–—-]?\s*(\d+(?:[.,]\d+)?)\s*\.?$', re.I)
INEXACT = re.compile(
    r'\d+\s*\+|\d+\s*[-–—]\s*\d+|'
    r'\bover\s+\d+(?:[.,]\d+)?\s*(?:years?|yrs?\.?|months?|năm|tháng)\b|'
    r'\b(?:around|approximately|more than|at least|nearly|hơn|khoảng|ít nhất)\b',
    re.I,
)


def examples(templates, variants):
    rows = []
    for label, patterns in templates.items():
        for pattern in patterns:
            template, unit = pattern if label == 'total' else (pattern, None)
            applicable = variants if '{n}' in template or '{skill}' in template else variants[:1]
            for amount, skill in applicable:
                years = float(amount) / (12 if unit == 'months' else 1) if unit else None
                rows.append({'text': template.format(n=amount, skill=skill), 'label': label, 'years': years})
    return rows


def read_amount(text):
    if INEXACT.search(text):
        return None
    values = AMOUNT.findall(text)
    if not values and (header := HEADER_AMOUNT.search(text)):
        values = [(header[2], header[1])]
    if len(values) != 1:
        return None
    value, unit = values[0]
    years = float(value.replace(',', '.')) / (12 if unit.lower().startswith(('month', 'tháng')) else 1)
    return years if 0 <= years <= 100 else None


def batches(rows, size):
    for i in range(0, len(rows), size):
        yield rows[i:i + size]


def probabilities(encoder, head, rows):
    encoder.eval()
    head.eval()
    results = []
    with torch.no_grad():
        for batch in batches(rows, 16):
            features = encoder.tokenize([r['text'] for r in batch])
            results.extend(head(encoder(features)['sentence_embedding']).softmax(dim=1).tolist())
    return np.array(results)


def classify(probs, threshold):
    best = probs.argmax(axis=1)
    return (best == 0) & (probs[:, 0] >= threshold)


def binary(expected, predicted):
    p, r, f1, _ = precision_recall_fscore_support(expected, predicted, average='binary', zero_division=0)
    return {'precision': p, 'recall': r, 'f1': f1,
            'false_positives': sum(bool(yhat) and not y for y, yhat in zip(expected, predicted))}


def numeric_metrics(expected, predicted):
    count = sum(y is not None for y in expected)
    exact = sum(y is not None and yh is not None and abs(y - yh) < 1e-8 for y, yh in zip(expected, predicted))
    false = sum(y is None and yh is not None for y, yh in zip(expected, predicted))
    wrong = sum(y is not None and yh is not None and abs(y - yh) >= 1e-8 for y, yh in zip(expected, predicted))
    return {'expected_exact_values': count, 'exact_values': exact, 'exact_recall': exact / count,
            'wrong_amounts': wrong, 'false_extractions': false, 'abstained_on_positive': count - exact - wrong}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--base', type=Path, default=ROOT / 'ai-service/.cache/sbert')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    train = examples(TRAIN, [(2, 'Java'), (5, 'Python'), (12, 'SQL')])
    validation = examples(VALIDATION, [(1.5, 'Go'), (8, 'Docker')])
    test = examples(TEST, [(2.5, 'Kotlin'), (18, 'Rust')])
    texts = [{r['text'].casefold() for r in split} for split in (train, validation, test)]
    assert all(not texts[a] & texts[b] for a, b in ((0, 1), (0, 2), (1, 2)))
    data = {'train': train, 'validation': validation, 'test': test}
    dataset_content = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    (args.output / 'dataset.json').write_text(dataset_content, encoding='utf-8')
    torch.manual_seed(SEED)
    torch.set_num_threads(4)
    encoder = SentenceTransformer(str(args.base.resolve()), device='cpu', local_files_only=True,
                                  trust_remote_code=False)
    encoder.max_seq_length = 96
    encoder.requires_grad_(False)
    last_layer = encoder[0].auto_model.encoder.layer[-1]
    last_layer.requires_grad_(True)
    head = nn.Linear(encoder.get_sentence_embedding_dimension(), len(LABELS))
    optimizer = torch.optim.AdamW([{'params': last_layer.parameters(), 'lr': 3e-5},
                                   {'params': head.parameters(), 'lr': 8e-4}])
    rng = torch.Generator().manual_seed(SEED)
    losses = []
    started = perf_counter()
    for epoch in range(4):
        # Frozen layers stay in eval mode; the last encoder layer is updated.
        encoder.eval()
        last_layer.train()
        head.train()
        order = torch.randperm(len(train), generator=rng)
        epoch_loss = 0
        for indices in order.split(16):
            batch = [train[i] for i in indices]
            features = encoder.tokenize([r['text'] for r in batch])
            target = torch.tensor([LABELS.index(r['label']) for r in batch])
            optimizer.zero_grad()
            loss = nn.functional.cross_entropy(head(encoder(features)['sentence_embedding']), target)
            loss.backward()
            optimizer.step()
            epoch_loss += loss.item() * len(batch)
        losses.append(epoch_loss / len(train))
        print(f'Epoch {epoch + 1}/4 loss={losses[-1]:.4f}', flush=True)

    validation_probs = probabilities(encoder, head, validation)
    val_labels = [r['label'] == 'total' for r in validation]
    def threshold_key(value):
        metrics = binary(val_labels, classify(validation_probs, value))
        return metrics['f1'], -metrics['false_positives'], value
    threshold = max((i / 20 for i in range(5, 19)), key=threshold_key)
    test_probs = probabilities(encoder, head, test)
    predictions = classify(test_probs, threshold)
    amounts = [read_amount(r['text']) if prediction else None for r, prediction in zip(test, predictions)]
    rules = [extract_experience([{'text': r['text'], 'location': 'test'}])['scopes']['total']['years'] for r in test]
    gold = [r['years'] for r in test]
    report = {
        'dataset_sha256': hashlib.sha256(dataset_content.encode('utf-8')).hexdigest(),
        'base': json.loads((args.base / 'provenance.json').read_text(encoding='utf-8')),
        'splits': {key: dict(Counter(r['label'] for r in rows)) for key, rows in data.items()},
        'epochs': len(losses), 'seed': SEED, 'losses': losses, 'elapsed_seconds': perf_counter() - started,
        'threshold': threshold, 'threshold_selected_on': 'validation only',
        'multiclass_test': classification_report(
            [r['label'] for r in test], [LABELS[i] for i in test_probs.argmax(axis=1)],
            labels=list(LABELS), output_dict=True, zero_division=0),
        'total_class_test': binary([r['label'] == 'total' for r in test], predictions),
        'exact_years_test': {'fine_tuned': numeric_metrics(gold, amounts), 'current_rules': numeric_metrics(gold, rules)},
        'cases': [{**r, 'predicted_label': LABELS[int(test_probs[i].argmax())],
                   'total_probability': float(test_probs[i, 0]), 'predicted_years': amounts[i], 'rule_years': rules[i]}
                  for i, r in enumerate(test)],
        'scope': 'Synthetic bilingual snippets. No real CV or recruitment decisions evaluated.',
    }
    torch.save({'encoder_last_layer': last_layer.state_dict(), 'classifier': head.state_dict(),
                'labels': LABELS, 'threshold': threshold, 'base': report['base']}, args.output / 'checkpoint.pt')
    (args.output / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({key: report[key] for key in ('splits', 'threshold', 'total_class_test', 'exact_years_test',
                                                  'elapsed_seconds')}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
