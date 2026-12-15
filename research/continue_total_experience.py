"""Continue the experience checkpoint; select an epoch and gate on validation."""
import argparse
from collections import Counter
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
from importlib.metadata import version
import json
from pathlib import Path
import re
from time import perf_counter

import numpy as np
import torch
from torch import nn

from core.structured_matching import has_scoped_duration
from total_experience_corpus_v2 import FINAL, TRAINING, VALIDATION
from train_total_experience import (
    LABELS, ROOT, SEED, SentenceTransformer, batches, binary, examples,
    extract_experience, numeric_metrics, probabilities, read_amount,
)

NUMBER = re.compile(r'\d+(?:[.,]\d+)?')
NON_EXACT = re.compile(
    r'\b(?:a little over|nearly|roughly|between|up to|less than|at most|about|khoảng|tầm|xấp xỉ|dưới|trên|từ\s+\d+\s+(?:đến|tới))\b',
    re.I,
)
NON_CANDIDATE = re.compile(
    r'\b(?:target seniority|requirements?|requires?|requisite|qualifications? required|candidates? (?:must|should)|'
    r'applicants?|hiring|vacancy|opening|preferred|preference|sought|expected|minimum|'
    r'internship|interns?|apprenticeship|placement|course|training program|certificates?|university|degree|'
    r'academic|graduation|projects?|study|studied|practice|'
    r'vị trí|ứng viên|tuyển|cần tuyển|yêu cầu|điều kiện|ưu tiên|kỳ vọng|'
    r'thực tập|học việc|khóa học|chứng chỉ|đại học|luận văn|khóa luận|đồ án|học phần|dự án)\b',
    re.I,
)
NON_CANDIDATE_V3 = re.compile(
    NON_CANDIDATE.pattern.replace('vị trí|', 'vị trí (?:này|đang tuyển|cần)|')
    + r'|\b(?:required|mandatory|prerequisites?|criterion|criteria|demands?|applying|apply|employer wants|'
      r'candidates? needs?|qualifying|assessing candidates|school|capstone|'
      r'bắt buộc|đòi hỏi|tiêu chuẩn tuyển|đề án tốt nghiệp|bài tập|số năm học)\b',
    re.I,
)
NON_EXACT_V3 = re.compile(NON_EXACT.pattern + r'|\b(?:just under|almost|estimated|gần)\b', re.I)
SKILL_SCOPE = re.compile(
    r'\b(?:specifically|specializing|solely|only|related|relevant|hands-on|with the tool|'
    r'using|used|working with|dùng|sử dụng|riêng|liên quan|với công nghệ)\b', re.I,
)
SKILL_SCOPE_V3 = re.compile(
    SKILL_SCOPE.pattern + r'|\b(?:career with|in particular|scope limited|applied|specialty|expertise|'
                         r'vận hành|đối với|làm việc với|mảng riêng|thực hành|kỹ năng)\b',
    re.I,
)
TARGETS = [
    {'text': 'Total Experience - 2 years', 'label': 'total', 'years': 2},
    {'text': 'Total Experience (Years): 2.5', 'label': 'total', 'years': 2.5},
    {'text': 'Total Work Experience:\n18 months', 'label': 'total', 'years': 1.5},
    {'text': '2 years of experience using Python', 'label': 'skill', 'years': None},
    {'text': 'Target seniority is 2.5 years of work experience.', 'label': 'other', 'years': None},
]


def normalized(rows):
    return [dict(row, text=NUMBER.sub('7', row['text'])) for row in rows]


def current_rules(text):
    return extract_experience([{'text': text, 'location': 'snippet'}])['scopes']['total']['years']


def eligible_amount(text, round_number=2):
    guards = (NON_EXACT_V3, NON_CANDIDATE_V3, SKILL_SCOPE_V3) if round_number == 3 else (
        NON_EXACT, NON_CANDIDATE, SKILL_SCOPE)
    if has_scoped_duration(text) or any(guard.search(text) for guard in guards):
        return None
    return read_amount(text)


def values(scores, rows, threshold, round_number=2):
    return [eligible_amount(r['text'], round_number) if score[0] >= threshold and score.argmax() == 0 else None
            for score, r in zip(scores, rows)]


def combine(auto, confirmed):
    return [a if a is not None else b for a, b in zip(confirmed, auto)]


def load_model(base, start):
    encoder = SentenceTransformer(str(base.resolve()), device='cpu', local_files_only=True,
                                  trust_remote_code=False)
    encoder.max_seq_length = 96
    encoder.requires_grad_(False)
    layer = encoder[0].auto_model.encoder.layer[-1]
    head = nn.Linear(encoder.get_embedding_dimension(), len(LABELS))
    checkpoint = torch.load(start, map_location='cpu', weights_only=True)
    assert tuple(checkpoint['labels']) == LABELS
    assert checkpoint['base'] == json.loads((base / 'provenance.json').read_text(encoding='utf-8'))
    layer.load_state_dict(checkpoint['encoder_last_layer'], strict=True)
    head.load_state_dict(checkpoint['classifier'], strict=True)
    layer.requires_grad_(True)
    return encoder, layer, head


def calibrate(scores, validation, round_number):
    expected = [r['years'] for r in validation]
    rule_values = [current_rules(r['text']) for r in validation]
    candidates = []
    for t in [i / 40 for i in range(12, 40)] + [1.0]:
        learned = values(scores, validation, t, round_number)
        combined = numeric_metrics(expected, combine(learned, rule_values))
        learned_metrics = numeric_metrics(expected, learned)
        key = (not (combined['false_extractions'] or combined['wrong_amounts']),
               combined['exact_values'], -combined['false_extractions'], -combined['wrong_amounts'],
               learned_metrics['exact_values'], t)
        candidates.append((key, t, combined, learned_metrics))
    return max(candidates, key=lambda candidate: candidate[0])


def split_summary(splits):
    return {name: {'count':len(rows), 'labels':dict(Counter(r['label'] for r in rows))}
            for name, rows in splits.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--start', required=True, type=Path)
    parser.add_argument('--base', type=Path, default=ROOT / 'ai-service/.cache/sbert')
    parser.add_argument('--round', type=int, choices=[2, 3], default=2)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    training_templates, validation_templates, test_templates = TRAINING, VALIDATION, FINAL
    if args.round == 3:
        from total_experience_corpus_v3 import FINAL as test_templates
        from total_experience_corpus_v3 import TRAINING as training_templates
        from total_experience_corpus_v3 import VALIDATION as validation_templates
    splits = {
        'train': examples(training_templates, [(0, 'Java'), (2, 'Python'), (5, 'SQL'), (12, 'Angular'), (24, 'Redis')]),
        'validation': examples(validation_templates, [(1.5,'Go'), (7,'Kubernetes'), (9,'Ruby')]),
        'test': examples(test_templates, [(2.75,'Kotlin'), (18,'Rust'), (3.25,'Swift')]),
    }
    final = {r['text'].casefold() for r in normalized(splits['test'])}
    assert all(not final & {r['text'].casefold() for r in normalized(splits[split])} for split in ('train', 'validation'))
    dataset = (json.dumps(splits, ensure_ascii=False, indent=2)+'\n').encode('utf-8')
    (args.output / 'dataset.json').write_bytes(dataset)
    torch.set_num_threads(4)
    torch.manual_seed(SEED)
    encoder, layer, head = load_model(args.base, args.start)
    optimizer = torch.optim.AdamW([{'params':layer.parameters(), 'lr':4e-5},
                                  {'params':head.parameters(), 'lr':1.5e-3}])
    rng = torch.Generator().manual_seed(SEED)
    training = normalized(splits['train'])
    history = []
    selected = None
    started = perf_counter()
    for epoch in range(1, 17):
        encoder.eval()
        layer.train()
        head.train()
        loss_sum = 0
        for indices in torch.randperm(len(training), generator=rng).split(24):
            batch = [training[i] for i in indices]
            features = encoder.tokenize([r['text'] for r in batch])
            truth = torch.tensor([LABELS.index(r['label']) for r in batch])
            optimizer.zero_grad()
            loss = nn.functional.cross_entropy(head(encoder(features)['sentence_embedding']), truth)
            loss.backward()
            optimizer.step()
            loss_sum += loss.item()*len(batch)
        probs = probabilities(encoder, head, normalized(splits['validation']))
        key, threshold, metrics, learned = calibrate(probs, splits['validation'], args.round)
        entry = {'epoch':epoch, 'loss':loss_sum/len(training), 'threshold':threshold,
                 'validation_combined':metrics, 'validation_learned':learned}
        history.append(entry)
        print(json.dumps(entry), flush=True)
        if selected is None or key > selected[0]:
            selected = (key, entry, deepcopy(layer.state_dict()), deepcopy(head.state_dict()))
        if epoch >= 6 and key[0] and metrics['exact_recall'] >= 0.95 and learned['exact_recall'] >= 0.85:
            break

    _, chosen, layer_state, head_state = selected
    layer.load_state_dict(layer_state)
    head.load_state_dict(head_state)
    threshold = chosen['threshold']
    checkpoint = {'encoder_last_layer':layer_state,'classifier':head_state,'labels':LABELS,
                  'threshold':threshold,'base':json.loads((args.base/'provenance.json').read_text(encoding='utf-8')),
                  'round':args.round,
                  'normalization':'replace numeric tokens with 7 before classification'}
    torch.save(checkpoint, args.output/'checkpoint.pt')
    # Only the selected checkpoint sees the held-out examples.
    test = splits['test']
    scores = probabilities(encoder, head, normalized(test))
    only = values(scores, test, threshold, args.round)
    rule_values = [current_rules(r['text']) for r in test]
    combined = combine(only, rule_values)
    expected = [r['years'] for r in test]
    target_probs = probabilities(encoder, head, normalized(TARGETS))
    target_amounts = values(target_probs, TARGETS, threshold, args.round)
    target_combined = combine(target_amounts, [current_rules(r['text']) for r in TARGETS])
    probes = [dict(r, learned=y, combined=z, probability=float(s[0]))
              for r, y, z, s in zip(TARGETS, target_amounts, target_combined, target_probs)]
    tests = {name:numeric_metrics(expected, numbers) for name,numbers in
             [('current_rules',rule_values),('learned',only),('combined',combined)]}
    checks = {
        'three_exact_user_formats_combined':all(p['combined']==p['years'] for p in probes[:3]),
        'target_hard_negatives_rejected':all(p['combined'] is None for p in probes[3:]),
        'held_out_combined_80_percent_exact':tests['combined']['exact_recall']>=0.8,
        'held_out_no_false_or_wrong_amounts':tests['combined']['false_extractions']==0 and tests['combined']['wrong_amounts']==0,
        'held_out_improves_rules':tests['combined']['exact_values']>tests['current_rules']['exact_values'],
    }
    report = {
        'recorded_at':datetime.now(timezone.utc).isoformat(), 'round':args.round,
        'base':checkpoint['base'], 'source_checkpoint_sha256':hashlib.sha256(args.start.read_bytes()).hexdigest(),
        'dataset_sha256':hashlib.sha256(dataset).hexdigest(),
        'versions':{name:version(name) for name in ('sentence-transformers', 'torch', 'scikit-learn')},
        'splits':split_summary(splits), 'epochs_run':len(history), 'seed':SEED,
        'selected':chosen, 'history':history, 'total_elapsed_seconds':perf_counter()-started,
        'test_numeric':tests, 'probes':probes, 'acceptance_checks':checks,
        'total_class_before_numeric_guards':binary(
            [r['label']=='total' for r in test], (scores.argmax(axis=1)==0)&(scores[:,0]>=threshold)),
        'test_cases':[dict(r, probability=float(s[0]), learned=a, rules=b, combined=c)
                     for r,s,a,b,c in zip(test,scores,only,rule_values,combined)],
    }
    (args.output/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({k:report[k] for k in ('splits','epochs_run','selected','test_numeric','probes','acceptance_checks')},
                     ensure_ascii=False,indent=2),flush=True)


if __name__ == '__main__':
    main()
