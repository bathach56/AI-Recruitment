"""Train a development-only classifier on synthetic CV evidence sentences."""

import argparse
import json
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.pipeline import make_pipeline


TRAIN = {
    'skill_duration': [
        '{years} năm kinh nghiệm với {skill}',
        'Có {years} tháng làm việc với {skill}',
        'Worked with {skill} for {years} years',
        '{years} months of experience using {skill}',
    ],
    'total_duration': [
        'Tổng kinh nghiệm: {years} năm',
        'Tôi có {years} tháng kinh nghiệm làm việc',
        'Total experience: {years} years',
        '{years} months of professional experience',
    ],
    'employment_period': [
        'Công ty A (01/2020 - 10/2022)',
        'Nhân viên kỹ thuật | 2021 đến nay',
        'Software Engineer at Company B | Mar 2019 – Jun 2023',
        'Employment dates: 03/2020 to present',
    ],
    'other': [
        'Kỹ năng: {skill}',
        'Hoàn thành khóa học {skill}',
        'Skills include {skill}',
        'University project using {skill}',
        'Graduated in Jun 2023',
        'Yêu cầu {years} năm kinh nghiệm với {skill}',
        'Role requires {years} years of experience with {skill}',
    ],
}

TEST = {
    'skill_duration': [
        'Đã dùng {skill} trong {years} năm',
        'Kinh nghiệm {skill}: {years} năm',
        'Used {skill} over a period of {years} years',
        '{skill}: {years} months of hands-on work',
    ],
    'total_duration': [
        'Số năm đi làm: {years} năm',
        'Đã đi làm {years} năm',
        'Total time in the workforce: {years} years',
        'My career spans {years} years',
    ],
    'employment_period': [
        'Công ty C | 04/2018 đến 07/2021',
        'Kỹ sư phần mềm tại Công ty D (2022 – hiện tại)',
        'Acme, developer (Sep 2017 — Dec 2020)',
        'Analyst | from 08/2019 through 05/2022',
    ],
    'other': [
        'Chứng chỉ {skill}',
        'Tốt nghiệp đại học vào 07/2021',
        'Seeking a position using {skill}',
        'The vacancy calls for {years} years working with {skill}',
    ],
}


def examples(templates, variants):
    sentences, labels = [], []
    for label, patterns in templates.items():
        for pattern in patterns:
            cases = variants if '{years}' in pattern or '{skill}' in pattern else variants[:1]
            for years, skill in cases:
                sentences.append(pattern.format(years=years, skill=skill))
                labels.append(label)
    return sentences, labels


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()

    train_text, train_labels = examples(TRAIN, [(2, 'Java'), (5, 'Python'), (8, 'SQL')])
    test_text, test_labels = examples(TEST, [(3, 'Kotlin'), (7, 'Rust')])
    model = make_pipeline(
        TfidfVectorizer(analyzer='char', ngram_range=(2, 5), sublinear_tf=True),
        LogisticRegression(max_iter=1000, random_state=42),
    )
    model.fit(train_text, train_labels)
    predictions = model.predict(test_text)
    report = {
        'dataset': 'synthetic bilingual CV sentences v1',
        'split': 'distinct sentence templates; disjoint skills and durations',
        'training_samples': len(train_text),
        'test_samples': len(test_text),
        'metrics': classification_report(test_labels, predictions, output_dict=True, zero_division=0),
        'errors': [
            {'text': text, 'expected': expected, 'predicted': predicted}
            for text, expected, predicted in zip(test_text, test_labels, predictions)
            if expected != predicted
        ],
        'scope': 'Sentence classification pilot. No year extraction, JD relevance or production use.',
    }
    args.output.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, args.output / 'experience_evidence.joblib')
    (args.output / 'report.json').write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8'
    )
    print(classification_report(test_labels, predictions, zero_division=0))


if __name__ == '__main__':
    main()
