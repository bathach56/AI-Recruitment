"""New wording families for the follow-up after analyzing round 2."""

from total_experience_corpus_v2 import FINAL as PREVIOUS_TEST, TRAINING as PREVIOUS_TRAINING

CONTRASTS = {
    'total': [
        ('Across all roles combined, I have {n} months of paid employment.', 'months'),
        ('From all previous roles I count {n} years of employment altogether.', 'years'),
        ('Tính mọi chức danh, tổng thời gian đã đi làm của tôi là {n} năm.', 'years'),
        ('Nếu tính tất cả vị trí tôi từng làm, tôi có {n} tháng kinh nghiệm.', 'months'),
        ('Tôi đã làm việc tổng cộng {n} năm tính trên các việc từng đảm nhận.', 'years'),
    ],
    'skill': [
        'Professional career using {skill} lasted {n} months.',
        'My {skill} career spans {n} years.',
        'Career with the technology {skill} lasted {n} months.',
        'Thời gian tôi đứng máy vận hành {skill}: {n} năm.',
        'Đối với kỹ năng {skill}, tôi có {n} tháng kinh nghiệm.',
        'Qua nhiều vị trí, tôi vận hành {skill} trong {n} tháng.',
    ],
    'timeline': [],
    'other': [
        'Required total employment duration: {n} months.',
        'Position prerequisite is {n} years of overall work.',
        'Expected total work history of {n} years for the job.',
        'A qualifying resume indicates {n} months of paid employment.',
        'Mandatory total working experience: {n} years.',
        'Vị trí này đòi hỏi có {n} năm làm việc nói chung.',
        'Thời gian đi làm phải đủ {n} tháng theo tiêu chuẩn tuyển.',
    ],
}

TRAINING = {label:[*PREVIOUS_TRAINING[label], *PREVIOUS_TEST[label], *CONTRASTS[label]]
            for label in PREVIOUS_TRAINING}

VALIDATION = {
    'total': [
        ('Overall I can document {n} years spent at work.', 'years'),
        ('My accumulated paid working time is {n} months.', 'months'),
        ('Count my entire career and I have worked {n} years.', 'years'),
        ('My time in paid roles adds up to {n} months.', 'months'),
        ('Gộp mọi công việc của tôi thì thâm niên là {n} năm.', 'years'),
        ('Tổng thời lượng từng đi làm được {n} tháng.', 'months'),
        ('Cộng tất cả vị trí tôi từng đảm nhận được {n} năm đi làm.', 'years'),
        ('Từ công việc đầu tiên tới nay tôi có {n} tháng làm việc cộng dồn.', 'months'),
    ],
    'skill': [
        'For {skill} in particular my tenure was {n} months.',
        'Scope limited to {skill}: {n} years on the job.',
        'Thời lượng ở riêng mảng {skill} là {n} tháng.',
        'Chuyên môn {skill} của tôi được tích lũy trong {n} năm.',
    ],
    'timeline': [
        'My employment commenced late in 2019 and concluded early in 2022.',
        'Tôi ký hợp đồng 06/2019, ít lâu sau chuyển việc 11/2020.',
    ],
    'other': [
        'The position demands {n} years in formal employment.',
        'Mandatory employment history duration is {n} months.',
        'When assessing candidates, look for {n} years previously employed.',
        'I have just under {n} years of experience.',
        'My university placement ran for {n} months.',
        'Vị trí đang tuyển đề nghị ứng viên có {n} năm đi làm.',
        'Thời gian đi làm bắt buộc theo tin là {n} tháng.',
        'Tôi có gần {n} năm kinh nghiệm.',
        'Tôi tham gia đồ án kỹ thuật trong {n} tháng.',
    ],
}

FINAL = {
    'total': [
        ('My aggregate employment time comes to {n} years.', 'years'),
        ('All employment spells amount to {n} months in total.', 'months'),
        ('I have been working professionally for {n} years across jobs.', 'years'),
        ('My documented period in the workforce is {n} months altogether.', 'months'),
        ('Length of my complete working career: {n} years.', 'years'),
        ('My cumulative work tenure is {n} months.', 'months'),
        ('Entire employment experience (years): {n} years.', 'years'),
        ('Combine the periods I was employed and it comes to {n} months.', 'months'),
        ('Gộp hết thời gian công tác của tôi được {n} năm.', 'years'),
        ('Tôi cộng thời gian ở các công việc cũ ra {n} tháng đi làm.', 'months'),
        ('Thâm niên chung tính cho mọi vị trí của tôi là {n} năm.', 'years'),
        ('Trước giờ tôi đã đi làm cộng lại được {n} tháng.', 'months'),
        ('Toàn bộ quá trình đi làm của tôi kéo dài {n} năm.', 'years'),
        ('Số tháng làm việc cộng dồn ở các nơi là {n} tháng.', 'months'),
        ('Tính tất cả công ty tôi đã làm việc tổng cộng {n} năm.', 'years'),
        ('Tổng nghề nghiệp tính theo thời gian làm thực tế: {n} tháng.', 'months'),
    ],
    'skill': [
        'My professional work specifically on {skill} lasted {n} months.',
        '{skill} expertise — time accumulated: {n} years.',
        'Out of my working career, time using {skill} is {n} months.',
        'Tenure in a {skill} specialty: {n} years.',
        'Trong tất cả công việc, tôi sử dụng {skill} được {n} năm.',
        'Đối với kỹ năng {skill} thì thời gian thực hành là {n} tháng.',
        'Kỹ năng {skill} được rèn luyện trong {n} tháng.',
    ],
    'timeline': [
        'Employment history spans May 2015 to January 2019 for the first position.',
        'I had overlapping contracts in 2019–2022 and 2021–2023.',
        'Mốc nhận công việc đầu tiên 09/2019, hoàn thành hợp đồng 05/2022.',
        '05/2018 tới 05/2021 — nhân sự kỹ thuật.',
    ],
    'other': [
        'Please apply if your full working career spans {n} months.',
        'Required length of all paid employment combined is {n} years.',
        'Selection criterion: {n} months previously employed.',
        'Candidates need a cumulative work history of {n} years.',
        'The employer wants a working career lasting {n} months.',
        'Spent {n} years in graduate school.',
        'I accumulated {n} months on an internship program.',
        'Career experience is estimated at approximately {n} years.',
        'Tin này yêu cầu thời gian đi làm cộng dồn {n} tháng.',
        'Ứng viên phù hợp cần thâm niên chung {n} năm.',
        'Tổng thời gian tham gia đề án tốt nghiệp là {n} tháng.',
        'Số năm học ngành {skill}: {n} năm.',
        'Tổng quá trình thực tập được {n} tháng.',
        'Tôi có tầm {n} năm làm việc trong nghề.',
        'Tôi làm bài tập nhóm kéo dài {n} tháng.',
    ],
}
